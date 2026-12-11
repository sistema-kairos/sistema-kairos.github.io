// Copia o Kairos do Supabase para o banco do Railway.
//
// Rode no Terminal, dentro da pasta do projeto:
//   ORIGEM='postgresql://postgres.xxxx:SENHA@aws-0-sa-east-1.pooler.supabase.com:5432/postgres' \
//   DESTINO='postgresql://postgres:SENHA@xxxx.proxy.rlwy.net:12345/railway' \
//   NOVO_ENDERECO='https://kairos.oriondelivery.com.br' \
//   node servidor/migrar-do-supabase.js            ← só confere e mostra o que vai copiar
//   node servidor/migrar-do-supabase.js --copiar   ← copia de verdade
//
// ORIGEM: Supabase → Connect → "Session pooler" (com a senha do banco)
// DESTINO: Railway → Postgres → Variables → DATABASE_PUBLIC_URL
// NOVO_ENDERECO: endereço do Kairos no Railway (o domínio próprio, se já estiver configurado)
//
// O que copia: todos os registros (clientes, CRM, CS, sprints, blog…), os ajustes do banco (Apps Script, segredo do teste),
// os logins da equipe COM AS SENHAS ATUAIS e as imagens do blog. Troca os endereços antigos (GitHub Pages e Supabase) pelo novo.
// Os dados do Railway são SUBSTITUÍDOS pelos do Supabase a cada cópia: pode rodar quantas vezes quiser até o dia da virada.
'use strict';
const { Pool } = require('./pg');
const banco = require('./banco');

const COPIAR = process.argv.includes('--copiar');
const { ORIGEM, DESTINO } = process.env;
const NOVO = (process.env.NOVO_ENDERECO || '').replace(/\/+$/, '');
const GITHUB = 'https://sistema-kairos.github.io';

function sair(msg) { console.error('\n' + msg + '\n'); process.exit(1); }
if (!ORIGEM || !DESTINO || !NOVO) sair('Faltam variáveis: ORIGEM, DESTINO e NOVO_ENDERECO (veja o começo deste arquivo).');
if (!/^https:\/\//.test(NOVO)) sair('NOVO_ENDERECO precisa começar com https://');

(async () => {
  const origem = new Pool(ORIGEM, 2), destino = new Pool(DESTINO, 2);
  console.log('Lendo o Supabase…');
  const regs = (await origem.query('select tabela, id, data, updated_at from public.registros')).rows;
  const ajustes = (await origem.query('select chave, valor from privado.ajustes')).rows;
  const usuarios = (await origem.query(`select lower(email) as email, encrypted_password as senha_hash, created_at
    from auth.users where email is not null and coalesce(encrypted_password, '') <> '' and deleted_at is null`)).rows;
  let imagens = [];
  try { imagens = (await origem.query(`select name, metadata->>'mimetype' as mimetype from storage.objects where bucket_id = 'blog'`)).rows; }
  catch (e) { console.log('  (sem imagens do blog: ' + e.message + ')'); }
  const supa = (process.env.SUPABASE_URL || ajustes.find(a => a.chave === 'supabase_url')?.valor || '').replace(/\/+$/, '');

  const porTabela = {};
  regs.forEach(r => { porTabela[r.tabela] = (porTabela[r.tabela] || 0) + 1; });
  console.log(`  ${regs.length} registros em ${Object.keys(porTabela).length} tabelas`);
  Object.entries(porTabela).sort((a, b) => b[1] - a[1]).forEach(([t, n]) => console.log(`    ${t.padEnd(24)} ${n}`));
  console.log(`  ${usuarios.length} logins: ${usuarios.map(u => u.email).join(', ')}`);
  console.log(`  ${imagens.length} imagens do blog`);
  console.log(`  ${ajustes.length} ajustes (${ajustes.map(a => a.chave).join(', ')})`);
  console.log(`  endereço antigo do Supabase: ${supa || '(não encontrado)'}`);

  if (!COPIAR) {
    console.log('\nNada foi copiado. Confira os números acima e rode de novo com --copiar.\n');
    origem.fechar(); destino.fechar(); return;
  }

  console.log('\nPreparando o banco do Railway…');
  await banco.montar(destino);

  console.log('Copiando registros, ajustes e logins…');
  await destino.transacao(async c => {
    await c.query('alter table public.registros disable trigger aviso_previo_email');   // a cópia não dispara e-mails
    await c.query('delete from public.registros');
    for (let i = 0; i < regs.length; i += 300) {
      await c.query(`insert into public.registros (tabela, id, data, updated_at)
        select x.tabela, x.id, x.data, x.updated_at from jsonb_to_recordset($1::jsonb) as x(tabela text, id text, data jsonb, updated_at timestamptz)`,
      [regs.slice(i, i + 300)]);
    }
    await c.query('alter table public.registros enable trigger aviso_previo_email');

    // endereços antigos → novos (imagens do blog, links dos e-mails, endereço do formulário…)
    const trocas = [[GITHUB + '/', NOVO + '/'], [GITHUB, NOVO]];
    if (supa) trocas.unshift([supa + '/storage/v1/object/public/', NOVO + '/storage/v1/object/public/']);
    for (const [de, para] of trocas) {
      const r = await c.query(`update public.registros set data = replace(data::text, $1, $2)::jsonb where strpos(data::text, $1) > 0`, [de, para]);
      if (r.rowCount) console.log(`  ${r.rowCount} registros com "${de}" → "${para}"`);
    }

    for (const a of ajustes) {
      if (['faturamento_codigo', 'jwt_segredo'].includes(a.chave)) continue;
      await c.query('insert into privado.ajustes values ($1, $2) on conflict (chave) do update set valor = excluded.valor', [a.chave, a.valor]);
    }
    await c.query(`insert into privado.ajustes values ('supabase_url', $1), ('site_url', $2), ('supabase_anon_key', 'publica')
      on conflict (chave) do update set valor = excluded.valor`, [NOVO, NOVO + '/']);

    for (const u of usuarios) {
      await c.query(`insert into auth.usuarios (email, senha_hash, criado_em) values ($1, $2, $3)
        on conflict (email) do update set senha_hash = excluded.senha_hash`, [u.email, u.senha_hash, u.created_at]);
    }
  });

  if (imagens.length) {
    if (!supa) console.log('  imagens não copiadas: endereço do Supabase não encontrado (defina SUPABASE_URL)');
    else {
      console.log('Copiando imagens do blog…');
      let ok = 0;
      for (const img of imagens) {
        try {
          const r = await fetch(`${supa}/storage/v1/object/public/blog/${img.name.split('/').map(encodeURIComponent).join('/')}`);
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const dados = Buffer.from(await r.arrayBuffer());
          await destino.query(`insert into storage.objects (bucket_id, name, mimetype, tamanho, dados) values ('blog', $1, $2, $3, $4)
            on conflict (bucket_id, name) do update set mimetype = excluded.mimetype, tamanho = excluded.tamanho, dados = excluded.dados, updated_at = now()`,
          [img.name, img.mimetype || r.headers.get('content-type'), dados.length, dados]);
          ok++;
        } catch (e) { console.log(`  falhou: ${img.name} (${e.message})`); }
      }
      console.log(`  ${ok} de ${imagens.length} imagens copiadas`);
    }
  }

  // conferência
  const depois = (await destino.query('select tabela, count(*)::int as n from public.registros group by tabela')).rows;
  const diferentes = Object.keys(porTabela).filter(t => (depois.find(d => d.tabela === t)?.n || 0) !== porTabela[t]);
  const nUsuarios = (await destino.query('select count(*)::int as n from auth.usuarios')).rows[0].n;
  console.log(`\nConferência: ${depois.reduce((s, d) => s + d.n, 0)} registros no Railway, ${nUsuarios} logins.`);
  console.log(diferentes.length ? `ATENÇÃO, tabelas com número diferente: ${diferentes.join(', ')}` : 'Tudo igual ao Supabase.');
  origem.fechar(); destino.fechar();
})().catch(e => { console.error('\nERRO:', e.message, e.detail || ''); process.exit(1); });

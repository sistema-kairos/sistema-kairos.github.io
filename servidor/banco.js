// Montagem do banco no Railway: compatibilidade + supabase-schema.sql + ajustes. Pode rodar a cada início (é idempotente).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const RAIZ = path.join(__dirname, '..');

// o supabase-schema.sql sem as extensões que só existem no Supabase (pg_net e pg_cron são imitadas pelo compat.sql)
function schemaSupabase() {
  return fs.readFileSync(path.join(RAIZ, 'supabase-schema.sql'), 'utf8')
    .replace(/^\s*create extension if not exists (pg_net|pg_cron)\b[^;]*;/gmi, '-- (extensão $1: imitada pelo servidor do Railway)');
}

async function montar(pool, log = console.log) {
  const c = await pool.pegar();
  try {
    await c.query('select pg_advisory_lock(747701)');   // dois serviços subindo juntos não montam ao mesmo tempo
    const inicio = Date.now();
    await c.script(fs.readFileSync(path.join(__dirname, 'sql', 'compat.sql'), 'utf8'));
    await c.script(schemaSupabase());
    await c.script(fs.readFileSync(path.join(__dirname, 'sql', 'depois.sql'), 'utf8'));
    log(`banco montado em ${Date.now() - inicio} ms`);
  } finally {
    try { await c.query('select pg_advisory_unlock(747701)'); } catch {}
    pool.devolver(c);
  }
}

// segredo das sessões de login: fica no banco, igual para os dois serviços
async function segredoJwt(pool) {
  await pool.query(`insert into privado.ajustes values ('jwt_segredo', $1) on conflict (chave) do nothing`, [crypto.randomBytes(48).toString('base64url')]);
  return (await pool.query(`select valor from privado.ajustes where chave = 'jwt_segredo'`)).rows[0].valor;
}

// primeiro acesso num banco vazio: cria o login de ADMIN_EMAIL com ADMIN_SENHA (só se ainda não houver nenhum login)
async function loginInicial(pool, log = console.log) {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase(), senha = process.env.ADMIN_SENHA || '';
  if (!email || !senha) return;
  const r = await pool.query(`insert into auth.usuarios (email, senha_hash)
    select $1, extensions.crypt($2, extensions.gen_salt('bf', 10)) where not exists (select 1 from auth.usuarios) returning email`, [email, senha]);
  if (r.rowCount) log(`login inicial criado: ${email}`);
}

// endereço público do Kairos, usado pelo banco (teste diário do formulário e retorno da planilha de faturamento)
async function guardarEndereco(pool, url, log = console.log) {
  if (!url) return;
  url = url.replace(/\/+$/, '');
  await pool.query(`insert into privado.ajustes values ('supabase_url', $1), ('site_url', $2), ('supabase_anon_key', 'publica')
    on conflict (chave) do update set valor = excluded.valor`, [url, url + '/']);
  log(`endereço do Kairos: ${url}`);
}

// primeiro início: se o banco estiver vazio e existir o arquivo dados-kairos.json (cópia dos dados do sistema antigo),
// carrega tudo, copia as imagens do blog do Supabase e troca os endereços antigos pelo endereço novo
async function importarDadosIniciais(pool, novo, log = console.log) {
  const arq = path.join(RAIZ, 'dados-kairos.json');
  if (!fs.existsSync(arq)) return;
  const n = (await pool.query('select count(*)::int as n from public.registros')).rows[0].n;
  if (n > 0) return;
  const regs = JSON.parse(fs.readFileSync(arq, 'utf8'));
  log(`banco vazio: carregando ${regs.length} registros de dados-kairos.json`);
  novo = (novo || '').replace(/\/+$/, '');
  await pool.transacao(async c => {
    await c.query('alter table public.registros disable trigger aviso_previo_email');
    for (let i = 0; i < regs.length; i += 300) {
      await c.query(`insert into public.registros (tabela, id, data, updated_at)
        select x.tabela, x.id, x.data, coalesce(x.updated_at, now()) from jsonb_to_recordset($1::jsonb) as x(tabela text, id text, data jsonb, updated_at timestamptz)
        on conflict (tabela, id) do nothing`, [regs.slice(i, i + 300)]);
    }
    await c.query('alter table public.registros enable trigger aviso_previo_email');
    if (novo) {
      await c.query(`update public.registros set data = replace(data::text, 'https://sistema-kairos.github.io', $1)::jsonb where strpos(data::text, 'https://sistema-kairos.github.io') > 0`, [novo]);
      await c.query(`update public.registros set data = regexp_replace(data::text, 'https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/', $1 || '/storage/v1/object/public/', 'g')::jsonb
        where data::text ~ 'https://[a-z0-9]+\.supabase\.co/storage/'`, [novo]);
    }
  });
  log(`dados carregados: ${regs.length} registros`);
}

// imagens do blog que ainda estão no Supabase: copia as que faltam (tenta de novo a cada início, até conseguir)
async function copiarImagens(pool, log = console.log) {
  const arq = path.join(RAIZ, 'dados-kairos.json');
  if (!fs.existsSync(arq)) return;
  const urls = [...new Set(fs.readFileSync(arq, 'utf8').match(/https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/[^"\\)\s]+/g) || [])];
  let ok = 0, faltam = 0;
  for (const u of urls) {
    const m = u.match(/\/object\/public\/([\w-]+)\/(.+)$/);
    const nome = decodeURIComponent(m[2]);
    const ja = await pool.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [m[1], nome]);
    if (ja.rowCount) continue;
    faltam++;
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const dados = Buffer.from(await r.arrayBuffer());
      await pool.query(`insert into storage.objects (bucket_id, name, mimetype, tamanho, dados) values ($1, $2, $3, $4, $5) on conflict (bucket_id, name) do nothing`,
        [m[1], nome, r.headers.get('content-type'), dados.length, dados]);
      ok++;
    } catch (e) { log(`imagem não copiada: ${u} (${e.message})`); }
  }
  if (faltam) log(`imagens do blog: ${ok} de ${faltam} copiadas`);
}

module.exports = { importarDadosIniciais, copiarImagens, montar, segredoJwt, loginInicial, guardarEndereco, schemaSupabase };

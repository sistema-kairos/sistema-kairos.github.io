// As mesmas rotas do Supabase que o Kairos usa, agora servidas pelo próprio servidor:
//   /auth/v1/token          login e renovação da sessão
//   /auth/v1/usuarios       logins da equipe (só administradores) · /auth/v1/senha: trocar a própria senha
//   /rest/v1/registros      ler, gravar e apagar registros (com as regras de permissão do banco)
//   /rest/v1/rpc/<função>   funções do banco (formulário, blog, testes, importações…)
//   /storage/v1/object/...  imagens do blog
// As permissões continuam no banco: cada pedido roda como 'anon' ou 'authenticated', com o e-mail de quem está logado.
'use strict';
const crypto = require('node:crypto');

const DURACAO_TOKEN = 3600;              // 1 hora (igual ao Supabase)
const DURACAO_SESSAO = 30 * 24 * 3600;   // 30 dias sem entrar: pede login de novo
const NOME_OK = /^[a-z_][a-z0-9_]*$/;

function criarApi({ pool, segredo, log = console.log }) {
  // ---------- tokens (JWT HS256) ----------
  const b64 = b => Buffer.from(b).toString('base64url');
  function assinar(email) {
    const agora = Math.floor(Date.now() / 1000);
    const cab = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const corpo = b64(JSON.stringify({ sub: email, email, role: 'authenticated', aud: 'authenticated', iat: agora, exp: agora + DURACAO_TOKEN }));
    const ass = crypto.createHmac('sha256', segredo).update(cab + '.' + corpo).digest('base64url');
    return `${cab}.${corpo}.${ass}`;
  }
  function verificar(token) {
    const [cab, corpo, ass] = token.split('.');
    const certa = crypto.createHmac('sha256', segredo).update(cab + '.' + corpo).digest();
    const veio = Buffer.from(ass || '', 'base64url');
    if (veio.length !== certa.length || !crypto.timingSafeEqual(veio, certa)) return null;
    const c = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    if (!c.exp || c.exp < Date.now() / 1000) return null;
    return c;
  }
  // quem está chamando: { role, claims } ou erro 401 se o token de login for inválido/vencido
  function quem(req) {
    const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (tok.split('.').length !== 3) return { role: 'anon', claims: { role: 'anon' } };
    let c = null;
    try { c = verificar(tok); } catch {}
    if (!c) { const e = new Error('JWT expired'); e.status = 401; e.code = 'PGRST301'; throw e; }
    return { role: 'authenticated', claims: c };
  }
  // roda fn numa transação com o papel e o e-mail de quem chamou (as regras do banco valem como no Supabase)
  function comoUsuario(q, fn) {
    return pool.transacao(async c => {
      await c.query(`select set_config('role', $1, true), set_config('request.jwt.claims', $2, true)`, [q.role, JSON.stringify(q.claims)]);
      return fn(c);
    });
  }

  // ---------- login ----------
  const tentativas = new Map();   // e-mail/IP → { n, ate }
  function limitar(chave) {
    const t = tentativas.get(chave) || { n: 0, ate: Date.now() + 15 * 60000 };
    if (t.ate < Date.now()) { t.n = 0; t.ate = Date.now() + 15 * 60000; }
    t.n++; tentativas.set(chave, t);
    if (tentativas.size > 5000) tentativas.clear();
    return t.n > 10;
  }
  const hash = t => crypto.createHash('sha256').update(t).digest('hex');
  async function novaSessao(email, c = pool) {
    const refresh = crypto.randomBytes(32).toString('base64url');
    await c.query(`insert into auth.sessoes (token_hash, email, expira_em) values ($1, $2, now() + make_interval(secs => $3))`, [hash(refresh), email, DURACAO_SESSAO]);
    return { access_token: assinar(email), token_type: 'bearer', expires_in: DURACAO_TOKEN, refresh_token: refresh, user: { email } };
  }
  const credenciaisErradas = () => ({ status: 400, json: { error: 'invalid_grant', error_code: 'invalid_credentials', msg: 'Invalid login credentials' } });

  async function token(req, url, corpo, ip) {
    const tipo = url.searchParams.get('grant_type');
    if (tipo === 'password') {
      const email = String(corpo.email || '').trim().toLowerCase(), senha = String(corpo.password || '');
      if (limitar('ip:' + ip) || limitar('email:' + email)) return { status: 429, json: { error_code: 'over_request_rate_limit', msg: 'Muitas tentativas. Espere 15 minutos.' } };
      const r = await pool.query(`select email from auth.usuarios where email = $1 and senha_hash = extensions.crypt($2, senha_hash)`, [email, senha]);
      if (!r.rowCount) return credenciaisErradas();
      tentativas.delete('email:' + email);
      return { status: 200, json: await novaSessao(email) };
    }
    if (tipo === 'refresh_token') {
      const h = hash(String(corpo.refresh_token || ''));
      return pool.transacao(async c => {
        const r = await c.query(`select email from auth.sessoes where token_hash = $1 and expira_em > now() for update`, [h]);
        if (!r.rowCount) return { status: 400, json: { error: 'invalid_grant', error_code: 'refresh_token_not_found', msg: 'Sessão expirada' } };
        // o token antigo ainda vale 1 minuto: duas abas renovando juntas não derrubam o login
        await c.query(`update auth.sessoes set expira_em = least(expira_em, now() + interval '60 seconds') where token_hash = $1`, [h]);
        return { status: 200, json: await novaSessao(r.rows[0].email, c) };
      });
    }
    return { status: 400, json: { msg: 'grant_type inválido' } };
  }

  // ---------- logins da equipe (aba Permissões) ----------
  async function exigirAdmin(q) {
    if (q.role !== 'authenticated') { const e = new Error('faça login'); e.status = 401; throw e; }
    const ok = await comoUsuario(q, c => c.query('select public.eh_admin() as ok')).then(r => r.rows[0].ok);
    if (!ok) { const e = new Error('apenas administradores'); e.status = 403; throw e; }
  }
  const senhaFraca = s => typeof s !== 'string' || s.length < 8 ? 'A senha precisa ter pelo menos 8 caracteres.' : null;
  async function usuarios(req, url, corpo, q) {
    await exigirAdmin(q);
    if (req.method === 'GET') {
      const r = await pool.query(`select email, criado_em, atualizado_em,
        (select max(criado_em) from auth.sessoes s where s.email = u.email) as ultimo_acesso from auth.usuarios u order by email`);
      return { status: 200, json: r.rows };
    }
    if (req.method === 'POST') {
      const email = String(corpo.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 400, json: { message: 'E-mail inválido.' } };
      const fraca = senhaFraca(corpo.senha);
      if (fraca) return { status: 400, json: { message: fraca } };
      const r = await pool.query(`insert into auth.usuarios (email, senha_hash) values ($1, extensions.crypt($2, extensions.gen_salt('bf', 10)))
        on conflict (email) do update set senha_hash = excluded.senha_hash, atualizado_em = now() returning (xmax = 0) as novo`, [email, corpo.senha]);
      if (!r.rows[0].novo) await pool.query('delete from auth.sessoes where email = $1', [email]);   // senha trocada: sai de todos os aparelhos
      log(`login ${r.rows[0].novo ? 'criado' : 'com senha nova'}: ${email} (por ${q.claims.email})`);
      return { status: 200, json: { email, novo: r.rows[0].novo } };
    }
    if (req.method === 'DELETE') {
      const email = String(url.searchParams.get('email') || '').trim().toLowerCase();
      if (email === q.claims.email) return { status: 400, json: { message: 'Você não pode apagar o seu próprio login.' } };
      await pool.query('delete from auth.usuarios where email = $1', [email]);
      log(`login apagado: ${email} (por ${q.claims.email})`);
      return { status: 204 };
    }
    return { status: 405 };
  }
  async function minhaSenha(req, url, corpo, q) {
    if (q.role !== 'authenticated') return { status: 401, json: { message: 'faça login' } };
    const fraca = senhaFraca(corpo.nova);
    if (fraca) return { status: 400, json: { message: fraca } };
    const r = await pool.query(`update auth.usuarios set senha_hash = extensions.crypt($3, extensions.gen_salt('bf', 10)), atualizado_em = now()
      where email = $1 and senha_hash = extensions.crypt($2, senha_hash) returning email`, [q.claims.email, String(corpo.atual || ''), corpo.nova]);
    if (!r.rowCount) return { status: 400, json: { message: 'A senha atual está errada.' } };
    return { status: 200, json: { ok: true } };
  }

  // ---------- registros (o que o store.js usa) ----------
  function filtros(url) {
    const f = {};
    for (const k of ['tabela', 'id']) {
      const v = url.searchParams.get(k);
      if (v === null) continue;
      if (!v.startsWith('eq.')) { const e = new Error(`filtro não suportado: ${k}=${v}`); e.status = 400; throw e; }
      f[k] = v.slice(3);
    }
    return f;
  }
  async function registros(req, url, corpo, q) {
    if (req.method === 'GET') {
      const f = filtros(url);
      const ordem = /^(updated_at|id)\.(asc|desc)$/.exec(url.searchParams.get('order') || 'updated_at.desc') || [0, 'updated_at', 'desc'];
      const where = [], params = [];
      for (const [k, v] of Object.entries(f)) { params.push(v); where.push(`${k} = $${params.length}`); }
      const r = await comoUsuario(q, c => c.query(`select id, data, updated_at from public.registros ${where.length ? 'where ' + where.join(' and ') : ''} order by ${ordem[1]} ${ordem[2]}`, params));
      return { status: 200, json: r.rows };
    }
    if (req.method === 'POST') {
      const linhas = Array.isArray(corpo) ? corpo : [corpo];
      const ok = linhas.every(l => l && typeof l.tabela === 'string' && typeof l.id === 'string' && l.data && typeof l.data === 'object');
      if (!ok) return { status: 400, json: { message: 'cada registro precisa de tabela, id e data' } };
      const upsert = /merge-duplicates/.test(req.headers.prefer || '');
      await comoUsuario(q, c => c.query(`insert into public.registros (tabela, id, data, updated_at)
        select x.tabela, x.id, x.data, coalesce(x.updated_at, now()) from jsonb_to_recordset($1::jsonb) as x(tabela text, id text, data jsonb, updated_at timestamptz)
        ${upsert ? 'on conflict (tabela, id) do update set data = excluded.data, updated_at = excluded.updated_at' : ''}`, [linhas]));
      return { status: 201 };
    }
    if (req.method === 'DELETE') {
      const f = filtros(url);
      if (!f.tabela) return { status: 400, json: { message: 'informe a tabela' } };
      await comoUsuario(q, c => f.id !== undefined
        ? c.query('delete from public.registros where tabela = $1 and id = $2', [f.tabela, f.id])
        : c.query('delete from public.registros where tabela = $1', [f.tabela]));
      return { status: 204 };
    }
    return { status: 405 };
  }

  // ---------- funções do banco ----------
  const cacheFuncoes = new Map();
  async function funcao(nome) {
    if (cacheFuncoes.has(nome) && cacheFuncoes.get(nome).ate > Date.now()) return cacheFuncoes.get(nome).f;
    const r = await pool.query(`select p.oid, p.proargnames as nomes, p.pronargs as n, p.pronargdefaults as padroes,
        array(select format_type(t, null) from unnest(p.proargtypes) t) as tipos, p.prorettype = 'void'::regtype as vazio
      from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.proname = $1 and p.prokind = 'f' and not p.proretset`, [nome]);
    const f = r.rows.map(x => ({ ...x, tipos: parseArr(x.tipos), nomes: parseArr(x.nomes || '{}') }));
    cacheFuncoes.set(nome, { f, ate: Date.now() + 60000 });
    return f;
  }
  async function rpc(req, url, corpo, q, nome) {
    if (req.method !== 'POST' && req.method !== 'GET') return { status: 405 };
    const args = req.method === 'GET' ? Object.fromEntries(url.searchParams) : (corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? corpo : {});
    const naoAchou = { status: 404, json: { code: 'PGRST202', message: `Could not find the function public.${nome}`, details: null, hint: null } };
    if (!NOME_OK.test(nome)) return naoAchou;
    const chaves = Object.keys(args);
    const cand = (await funcao(nome)).find(f => {
      const obrig = f.nomes.slice(0, f.n - f.padroes);
      return chaves.every(k => f.nomes.includes(k)) && obrig.every(k => chaves.includes(k));
    });
    if (!cand) return naoAchou;
    const params = [], partes = [];
    for (const k of chaves) {
      const tipo = cand.tipos[cand.nomes.indexOf(k)];
      const v = args[k];
      params.push(/^jsonb?$/.test(tipo) ? JSON.stringify(v) : v);
      partes.push(`"${k}" => $${params.length}::${tipo}`);
    }
    const chamada = `public."${nome}"(${partes.join(', ')})`;
    const r = await comoUsuario(q, c => c.query(cand.vazio ? `select ${chamada}` : `select to_jsonb(${chamada}) as r`, params));
    if (cand.vazio) return { status: 204 };
    return { status: 200, json: r.rows[0].r, cru: true };
  }

  // ---------- imagens (Storage) ----------
  async function arquivoPublico(res, bucket, nome, req) {
    const r = await pool.query(`select o.mimetype, o.dados, o.updated_at from storage.objects o join storage.buckets b on b.id = o.bucket_id
      where b.public and o.bucket_id = $1 and o.name = $2`, [bucket, nome]);
    if (!r.rowCount) { res.writeHead(404, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end('{"message":"Object not found"}'); }
    const a = r.rows[0], etag = `"${crypto.createHash('md5').update(a.dados).digest('hex')}"`;
    const cab = { 'content-type': a.mimetype || 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable', etag,
      'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, cab); return res.end(); }
    res.writeHead(200, { ...cab, 'content-length': a.dados.length });
    res.end(req.method === 'HEAD' ? undefined : a.dados);
  }
  async function enviarArquivo(req, bruto, q, bucket, nome) {
    if (q.role !== 'authenticated') return { status: 401, json: { message: 'faça login' } };
    const b = (await pool.query('select * from storage.buckets where id = $1', [bucket])).rows[0];
    if (!b) return { status: 400, json: { error: 'Bucket not found', message: 'Bucket not found' } };
    const tipo = String(req.headers['content-type'] || '').split(';')[0].trim();
    if (b.allowed_mime_types && !String(b.allowed_mime_types).includes(tipo)) return { status: 400, json: { message: 'tipo de arquivo não permitido' } };
    if (b.file_size_limit && bruto.length > Number(b.file_size_limit)) return { status: 413, json: { message: 'arquivo grande demais' } };
    if (!/^[\w\-./]{1,300}$/.test(nome) || nome.includes('..')) return { status: 400, json: { message: 'nome de arquivo inválido' } };
    const upsert = req.method === 'PUT' || req.headers['x-upsert'] === 'true';
    await comoUsuario(q, c => c.query(`insert into storage.objects (bucket_id, name, mimetype, tamanho, dados) values ($1, $2, $3, $4, $5)
      ${upsert ? 'on conflict (bucket_id, name) do update set mimetype = excluded.mimetype, tamanho = excluded.tamanho, dados = excluded.dados, updated_at = now()' : ''}`,
      [bucket, nome, tipo, bruto.length, bruto]));
    return { status: 200, json: { Key: `${bucket}/${nome}` } };
  }
  async function apagarArquivo(q, bucket, nome) {
    if (q.role !== 'authenticated') return { status: 401, json: { message: 'faça login' } };
    await comoUsuario(q, c => c.query('delete from storage.objects where bucket_id = $1 and name = $2', [bucket, nome]));
    return { status: 200, json: { message: 'ok' } };
  }

  // ---------- atendimento (Rôni de atendimento ao cliente) ----------
  // O Kairos é só a tela de uso: cada chamada é repassada ao Órion 2027 com um segredo de serviço e o e-mail de quem está logado.
  // Quem pode usar e o que pode fazer é decidido lá. Só as rotas de uso passam; configuração, contatos e card não existem aqui.
  const ORION_URL = String(process.env.ORION_URL || '').replace(/\/+$/, '');
  const ORION_TOKEN = process.env.ORION_SERVICO_TOKEN || '';
  const ATD_ROTAS = /^(estado|conversas|conversa|acao|base|docliente|docard|painel|caminhos|ensaio|ensaiocontatos|prontidao|exportar|clientes|fluxo|sugestoes|saude|chatpro|cadastrar)$/;
  async function atendimento(req, url, corpo, q, rota) {
    if (q.role !== 'authenticated') return { status: 401, json: { message: 'faça login' } };
    if (!ATD_ROTAS.test(rota)) return { status: 404, json: { message: 'rota não encontrada' } };
    if (!ORION_URL || !ORION_TOKEN) return { status: 503, json: { message: 'O atendimento ainda não foi ligado neste servidor: faltam as variáveis ORION_URL e ORION_SERVICO_TOKEN no Railway.' } };
    let r, j = {};
    try {
      r = await fetch(`${ORION_URL}/api/atendimento/${rota}${url.search || ''}`, {
        method: req.method === 'GET' ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json', 'x-servico': ORION_TOKEN, 'x-operador': String((q.claims && q.claims.email) || '').toLowerCase() },
        body: req.method === 'GET' ? undefined : JSON.stringify(corpo || {}),
        signal: AbortSignal.timeout(rota === 'sugestoes' ? 150000 : 20000),
      });
      j = await r.json().catch(() => ({}));
    } catch (e) { return { status: 502, json: { message: 'O Órion 2027 não respondeu agora. Tente de novo em instantes.' } }; }
    return { status: r.status === 401 ? 502 : r.status, json: r.ok ? j : { message: j.erro || 'O Órion 2027 recusou o pedido.' } };
  }


  // ---------- agentes (08/12) ----------
  // Catálogo dos papéis do Rôni que existem no Órion 2027, com um interruptor próprio do Kairos (nasce desligado), e agentes criados aqui.
  // Mesmo padrão do atendimento: o Kairos repassa ao Órion 2027 com o segredo de serviço e o e-mail de quem está logado.
  // 08/12: emailstatus e emailenviar = e-mail pela conta Google da pessoa (Órion 2027)
  const AG_ROTAS = { lista: 'GET', ligar: 'POST', rodar: 'POST', criar: 'POST', arquivar: 'POST', emailstatus: 'GET', emailenviar: 'POST', metaresumo: 'GET', metasincronizar: 'POST', metaleads: 'GET', conteudoia: 'POST', conteudonovos: 'GET', conteudoimportado: 'POST', conteudomidia: 'POST', conteudopublicar: 'POST', conteudoagenda: 'GET', conteudocancelar: 'POST', conteudobiblioteca: 'GET', conteudoreferencias: 'GET', conteudoreferenciasnovas: 'POST', googlestatus: 'GET', googlelink: 'POST', googledesconectar: 'POST', clientespedidos: 'GET', clientesperformance: 'GET', cscardapio: 'POST' };
  const AG_URL = rota => rota.startsWith('email') ? rota.replace('email', 'email/') : rota.startsWith('meta') ? rota.replace('meta', 'meta/') : rota.startsWith('conteudo') ? rota.replace('conteudo', 'conteudo/') : rota.startsWith('clientes') ? rota.replace('clientes', 'clientes/') : rota.startsWith('google') ? rota.replace('google', 'google/') : rota.startsWith('cs') ? rota.replace('cs', 'cs/') : 'agentes/' + rota;
  async function agentes(req, url, corpo, q, rota) {
    if (q.role !== 'authenticated') return { status: 401, json: { message: 'faça login' } };
    if (!AG_ROTAS[rota] || AG_ROTAS[rota] !== (req.method === 'GET' ? 'GET' : 'POST')) return { status: 404, json: { message: 'rota não encontrada' } };
    if (!ORION_URL || !ORION_TOKEN) return { status: 503, json: { message: 'Os agentes ainda não foram ligados neste servidor: faltam as variáveis ORION_URL e ORION_SERVICO_TOKEN no Railway.' } };
    let r, j = {};
    try {
      r = await fetch(`${ORION_URL}/api/kairos/${AG_URL(rota)}${AG_ROTAS[rota] === 'GET' && url.search ? url.search : ''}`, {
        method: AG_ROTAS[rota],
        headers: { 'content-type': 'application/json', 'x-servico': ORION_TOKEN, 'x-operador': String((q.claims && q.claims.email) || '').toLowerCase() },
        body: AG_ROTAS[rota] === 'GET' ? undefined : JSON.stringify(corpo || {}),
        signal: AbortSignal.timeout(rota === 'clientesperformance' || rota === 'cscardapio' ? 90000 : 20000),
      });
      j = await r.json().catch(() => ({}));
    } catch (e) { return { status: 502, json: { message: 'O Órion 2027 não respondeu agora. Tente de novo em instantes.' } }; }
    if (r.status === 404 && !j.erro) return { status: 502, json: { message: 'O Órion 2027 ainda está na versão sem os agentes do Kairos. Suba o Órion 2027 (railway up) e tente de novo.' } };
    return { status: r.status === 401 ? 502 : r.status, json: r.ok ? j : { message: j.erro || 'O Órion 2027 recusou o pedido.' } };
  }

  // ---------- proposta enviada ao lead (link público) ----------
  // O vendedor gera um link no editor de propostas; o lead abre sem login. Só sai o que é da proposta (nome na capa e slides visíveis).
  const TOKEN_PROP = /^[A-Za-z0-9_-]{32,64}$/;
  async function propostaPublica(url) {
    const fora = { status: 404, json: { message: 'Esta proposta não está mais disponível. Fale com o seu contato na Órion.' } };
    const t = String(url.searchParams.get('t') || '');
    if (!TOKEN_PROP.test(t)) return fora;
    const r = await pool.query(`select id, data from public.registros where tabela = 'propostas' and data->'link'->>'token' = $1 limit 1`, [t]);
    const reg = r.rows[0], d = reg && reg.data, l = d && d.link;
    if (!l || l.revogado || (l.validade && new Date(l.validade) < new Date())) return fora;
    if (url.searchParams.get('previa') !== '1') {
      const agora = new Date().toISOString();
      pool.query(`insert into public.registros (tabela, id, data, updated_at) values ('propostas_vistas', $1, jsonb_build_object('n', 1, 'primeira', $2::text, 'ultima', $2::text), now())
        on conflict (tabela, id) do update set data = jsonb_build_object('n', coalesce((public.registros.data->>'n')::int, 0) + 1,
          'primeira', coalesce(public.registros.data->>'primeira', $2::text), 'ultima', $2::text), updated_at = now()`, [reg.id, agora]).catch(e => log('proposta: não registrou a visita', e.message));
    }
    return { status: 200, json: { cliente: d.cliente || '', modelo: d.modelo || '', validade: l.validade || null, slides: (d.slides || []).filter(s => s && s.on !== false) } };
  }
  // quantas vezes cada proposta foi aberta pelo lead (só das propostas que quem pergunta pode ler)
  async function propostaVistas(q) {
    if (q.role !== 'authenticated') return { status: 401, json: { message: 'Entre no Kairos para ver.' } };
    const meus = await comoUsuario(q, c => c.query(`select id from public.registros where tabela = 'propostas'`));
    const ids = meus.rows.map(x => x.id);
    if (!ids.length) return { status: 200, json: {} };
    const r = await pool.query(`select id, data from public.registros where tabela = 'propostas_vistas' and id in (select jsonb_array_elements_text($1::jsonb))`, [JSON.stringify(ids)]);
    const o = {}; r.rows.forEach(x => { o[x.id] = x.data; });
    return { status: 200, json: o };
  }

  // ---------- roteamento ----------
  // devolve true se a rota é da API (e já respondeu)
  async function tratar(req, res, url, lerCorpo, ip, { soPublico = false } = {}) {
    const p = url.pathname;
    if (!/^\/(auth|rest|storage)\/v1\//.test(p)) return false;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, prefer, x-upsert, cache-control, x-client-info',
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'access-control-max-age': '86400' };
    const responder = (r) => {
      const cab = { ...cors, 'cache-control': 'no-store' };
      if (r.json === undefined) { res.writeHead(r.status, cab); return res.end(); }
      const txt = JSON.stringify(r.json);
      res.writeHead(r.status, { ...cab, 'content-type': 'application/json; charset=utf-8' });
      res.end(txt);
    };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return true; }
    try {
      let m;
      if ((m = p.match(/^\/storage\/v1\/object\/public\/([\w-]+)\/(.+)$/)) && (req.method === 'GET' || req.method === 'HEAD')) {
        await arquivoPublico(res, m[1], decodeURIComponent(m[2]), req); return true;
      }
      const q = quem(req);
      // no site (oriondelivery.com.br) só as funções públicas, sem login
      if (soPublico && (q.role !== 'anon' || !p.startsWith('/rest/v1/rpc/'))) { responder({ status: 404, json: { message: 'não disponível aqui' } }); return true; }
      if ((m = p.match(/^\/storage\/v1\/object\/([\w-]+)\/(.+)$/))) {
        const nome = decodeURIComponent(m[2]);
        if (req.method === 'POST' || req.method === 'PUT') responder(await enviarArquivo(req, await lerCorpo(true), q, m[1], nome));
        else if (req.method === 'DELETE') responder(await apagarArquivo(q, m[1], nome));
        else responder({ status: 405 });
        return true;
      }
      const corpo = req.method === 'GET' || req.method === 'DELETE' ? {} : await lerCorpo(false);
      let r;
      if (p === '/auth/v1/token' && req.method === 'POST') r = await token(req, url, corpo, ip);
      else if (p === '/auth/v1/logout') r = { status: 204 };
      else if (p === '/auth/v1/usuarios') r = await usuarios(req, url, corpo, q);
      else if (p === '/auth/v1/senha' && req.method === 'POST') r = await minhaSenha(req, url, corpo, q);
      else if ((m = p.match(/^\/rest\/v1\/atendimento\/([a-z]+)$/))) r = await atendimento(req, url, corpo, q, m[1]);
      else if ((m = p.match(/^\/rest\/v1\/agentes\/([a-z]+)$/))) r = await agentes(req, url, corpo, q, m[1]);
      else if (p === '/rest/v1/registros') r = await registros(req, url, corpo, q);
      else if (p === '/rest/v1/proposta/ver' && req.method === 'GET') r = await propostaPublica(url);
      else if (p === '/rest/v1/proposta/vistas' && req.method === 'GET') r = await propostaVistas(q);
      else if ((m = p.match(/^\/rest\/v1\/rpc\/([^/]+)$/))) r = await rpc(req, url, corpo, q, m[1]);
      else r = { status: 404, json: { message: 'rota não encontrada' } };
      responder(r);
    } catch (e) {
      if (e.status) responder({ status: e.status, json: { code: e.code || null, message: e.message, details: null, hint: null } });
      else if (e.code) {
        // erro do banco no mesmo formato do Supabase (PostgREST)
        const status = e.code === '42501' ? (quemSeguro(req) === 'anon' ? 401 : 403) : /^(22|23|P0)/.test(e.code) ? 400 : e.code === '42883' ? 404 : 400;
        responder({ status, json: { code: e.code, message: e.message, details: e.detail || null, hint: e.hint || null } });
      } else {
        log('erro na API', p, e);
        responder({ status: 500, json: { message: 'erro no servidor' } });
      }
    }
    return true;
  }
  const quemSeguro = req => { try { return quem(req).role; } catch { return 'anon'; } };

  return { tratar, assinar, verificar };
}

// array do Postgres em texto ("{a,b}") → lista
function parseArr(t) {
  if (Array.isArray(t)) return t;
  const s = String(t || '').replace(/^\{|\}$/g, '');
  if (!s) return [];
  const out = []; let atual = '', aspas = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') { aspas = !aspas; continue; }
    if (ch === '\\') { atual += s[++i]; continue; }
    if (ch === ',' && !aspas) { out.push(atual); atual = ''; continue; }
    atual += ch;
  }
  out.push(atual);
  return out;
}

module.exports = { criarApi, parseArr };

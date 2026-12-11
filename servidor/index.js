// Servidor do Kairos e do site da Órion no Railway.
//
// Variáveis (Railway → serviço → Variables):
//   DATABASE_URL   endereço do banco Postgres do Railway (use a referência ${{Postgres.DATABASE_URL}})
//   MODO           kairos (padrão): o sistema, o login, as funções do banco e as rotinas automáticas
//                  site: o site oriondelivery.com.br e o blog
//   KAIROS_URL     endereço público do Kairos (ex.: https://kairos.oriondelivery.com.br). No serviço do Kairos, sem ela,
//                  vale o endereço do Railway (*.up.railway.app); no serviço do site, troca os links antigos do GitHub Pages
//   SITE_URL       endereço do site usado no blog e no sitemap (padrão https://oriondelivery.com.br)
//   ADMIN_EMAIL, ADMIN_SENHA   opcional: cria o primeiro login se o banco ainda não tiver nenhum
//   PORT           definida pelo próprio Railway
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('./pg');
const banco = require('./banco');
const { criarApi } = require('./api');
const { criarEstatico } = require('./estatico');
const { criarSite } = require('./site');
const { iniciarAgenda, iniciarFila } = require('./rotinas');

const RAIZ = path.join(__dirname, '..');
const MODO = (process.env.MODO || 'kairos').toLowerCase();
const PORTA = Number(process.env.PORT || 8080);
const LIMITE_CORPO = 25 * 1024 * 1024;

const log = (...a) => console.log(new Date().toISOString().slice(0, 19).replace('T', ' '), ...a);

if (!process.env.DATABASE_URL) { console.error('Falta a variável DATABASE_URL (endereço do banco Postgres).'); process.exit(1); }
const pool = new Pool(process.env.DATABASE_URL, Number(process.env.CONEXOES || 8));

// endereço público de quem está acessando (o Railway entrega https e o host original nos cabeçalhos)
function origem(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
  const proto = req.headers['x-forwarded-proto'] || (/^(localhost|127\.)/.test(host) ? 'http' : 'https');
  return `${String(proto).split(',')[0]}://${host}`;
}

// config.js do Kairos com o endereço deste servidor no lugar do Supabase (o arquivo no repositório continua servindo ao GitHub Pages)
function configJs(req) {
  const base = fs.readFileSync(path.join(RAIZ, 'config.js'), 'utf8');
  return base
    .replace(/supabaseUrl:\s*'[^']*'/, `supabaseUrl: '${origem(req)}'`)
    .replace(/supabaseAnonKey:\s*'[^']*'/, `supabaseAnonKey: 'publica'`)
    + '\nwindow.APP_CONFIG.railway = true;\n';
}

// arquivos do Kairos: só o que é do site (nada de servidor/, banco, scripts, automações, .git…)
const BLOQUEADOS = /^(servidor|supabase|scripts|automacoes|site|node_modules|\.github|\.git)(\/|$)|(^|\/)\.|^(package(-lock)?\.json|railway\.json|README\.md|supabase-schema\.sql|dados-kairos\.json|SUBIR-NO-RAILWAY\.md)$/;
const kairosEst = criarEstatico({
  pasta: RAIZ,
  permitido: rel => !BLOQUEADOS.test(rel) && /\.(html|js|css|png|jpe?g|svg|ico|webp|gif|txt|json|woff2?|pdf|xml|webmanifest|mp4)$/i.test(rel),
  cacheLongo: rel => rel.startsWith('assets/'),
});

function lerCorpo(req) {
  return (bruto) => new Promise((ok, erro) => {
    const partes = []; let tam = 0;
    req.on('data', d => { tam += d.length; if (tam > LIMITE_CORPO) { erro(Object.assign(new Error('corpo grande demais'), { status: 413 })); req.destroy(); } else partes.push(d); });
    req.on('end', () => {
      const b = Buffer.concat(partes);
      if (bruto) return ok(b);
      if (!b.length) return ok({});
      try { ok(JSON.parse(b.toString('utf8'))); } catch { erro(Object.assign(new Error('JSON inválido'), { status: 400 })); }
    });
    req.on('error', erro);
  });
}

async function iniciar() {
  log(`iniciando no modo ${MODO}`);
  if (MODO === 'kairos') {
    if (process.env.MONTAR_BANCO !== 'nao') await banco.montar(pool, log);
    await banco.loginInicial(pool, log);
    const endereco = process.env.KAIROS_URL || (process.env.RAILWAY_PUBLIC_DOMAIN && 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN);
    await banco.guardarEndereco(pool, endereco, log);
    await banco.importarDadosIniciais(pool, endereco, log);
    banco.copiarImagens(pool, log).catch(e => log('imagens do blog: erro', e.message));
  } else {
    // o site espera o banco estar pronto (quem monta é o serviço do Kairos)
    for (let i = 0; ; i++) {
      try { await pool.query(`select 1 from privado.ajustes limit 1`); break; }
      catch (e) { if (i > 60) throw e; log('esperando o banco ficar pronto…', e.message); await new Promise(r => setTimeout(r, 5000)); }
    }
  }
  const segredo = await banco.segredoJwt(pool);
  const api = criarApi({ pool, segredo, log });
  const kairosUrl = process.env.KAIROS_URL || 'https://sistema-kairos.github.io';
  const site = MODO === 'site' ? criarSite({ pool, raiz: RAIZ, kairosUrl, log }) : null;

  const servidor = http.createServer(async (req, res) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
    try {
      if (url.pathname === '/saude') {
        await pool.query('select 1');
        res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end('ok');
      }
      if (await api.tratar(req, res, url, lerCorpo(req), ip, { soPublico: MODO === 'site' })) return;
      if (url.pathname === '/config.js') {
        const corpo = configJs(req);
        res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
        return res.end(corpo);
      }
      if (site) { await site.tratar(req, res, url); return; }
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
      const rel = kairosEst.resolver(url.pathname);
      if (rel && kairosEst.enviar(req, res, rel)) return;
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><meta charset="utf-8"><title>Não encontrado</title><p>Página não encontrada. <a href="/">Ir para o início</a></p>');
    } catch (e) {
      log('erro', req.method, url.pathname, e);
      if (!res.headersSent) { res.writeHead(e.status || 500, { 'content-type': 'text/plain; charset=utf-8' }); res.end(e.status ? e.message : 'erro no servidor'); }
      else res.end();
    }
  });
  servidor.listen(PORTA, () => log(`no ar na porta ${PORTA}`));

  const timers = [];
  if (MODO === 'kairos') { timers.push(iniciarAgenda(pool, log), iniciarFila(pool, log)); }
  if (site) {
    const avisar = () => site.avisarBuscadores().catch(e => log('IndexNow: erro', e.message));
    timers.push(setInterval(avisar, 30 * 60 * 1000));
  }
  const parar = () => { log('desligando'); timers.forEach(clearInterval); servidor.close(() => { pool.fechar(); process.exit(0); }); setTimeout(() => process.exit(0), 8000).unref(); };
  process.on('SIGTERM', parar);
  process.on('SIGINT', parar);
}

iniciar().catch(e => { console.error('não foi possível iniciar:', e); process.exit(1); });

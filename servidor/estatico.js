// Entrega de arquivos (Kairos e site), com cache, ETag e compressão.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4',
};
const TEXTO = /^(text\/|application\/(json|xml|manifest)|image\/svg)/;

// pasta: raiz servida; permitido(rel) diz se o arquivo pode ser entregue;
// transformar(rel, texto, req): troca conteúdo de arquivos de texto (ex.: endereços) antes de enviar
function criarEstatico({ pasta, permitido = () => true, transformar = null, cacheLongo = () => false, cabecalhos = () => ({}) }) {
  const cache = new Map();   // rel → { mtime, corpo, gz, etag }

  function ler(rel, req) {
    const abs = path.join(pasta, rel);
    if (!abs.startsWith(pasta + path.sep) && abs !== pasta) return null;
    let st;
    try { st = fs.statSync(abs); } catch { return null; }
    if (!st.isFile()) return null;
    const ext = path.extname(abs).toLowerCase();
    const tipo = TIPOS[ext] || 'application/octet-stream';
    const chave = rel + '|' + (transformar ? (req.headers.host || '') : '');
    const c = cache.get(chave);
    if (c && c.mtime === st.mtimeMs) return c;
    let corpo = fs.readFileSync(abs);
    if (transformar && TEXTO.test(tipo)) corpo = Buffer.from(transformar(rel, corpo.toString('utf8'), req));
    const etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}-${corpo.length.toString(36)}"`;
    const novo = { mtime: st.mtimeMs, corpo, tipo, etag, gz: TEXTO.test(tipo) && corpo.length > 1024 ? zlib.gzipSync(corpo) : null };
    if (cache.size > 500) cache.clear();
    cache.set(chave, novo);
    return novo;
  }

  // envia o arquivo rel; devolve false se não existe
  function enviar(req, res, rel, status = 200) {
    if (!permitido(rel)) return false;
    const a = ler(rel, req);
    if (!a) return false;
    const cab = {
      'content-type': a.tipo, etag: a.etag, vary: 'accept-encoding',
      'cache-control': cacheLongo(rel) ? 'public, max-age=604800' : 'public, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
      ...cabecalhos(rel),
    };
    if (status === 200 && req.headers['if-none-match'] === a.etag) { res.writeHead(304, cab); res.end(); return true; }
    const gz = a.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const corpo = gz ? a.gz : a.corpo;
    res.writeHead(status, { ...cab, ...(gz ? { 'content-encoding': 'gzip' } : {}), 'content-length': corpo.length });
    res.end(req.method === 'HEAD' ? undefined : corpo);
    return true;
  }

  // descobre o arquivo de um caminho: /x → x, /x/ → x/index.html, /x (sem extensão) → x.html
  function resolver(caminho) {
    let rel = decodeURIComponent(caminho).replace(/^\/+/, '');
    if (rel.includes('\0') || rel.split('/').some(p => p === '..')) return null;
    if (rel === '' || rel.endsWith('/')) return rel + 'index.html';
    if (!path.extname(rel)) {
      if (existe(rel + '.html')) return rel + '.html';
      if (existe(rel + '/index.html')) return rel + '/index.html';
    }
    return rel;
  }
  const existe = rel => { try { return fs.statSync(path.join(pasta, rel)).isFile(); } catch { return false; } };

  return { enviar, resolver, existe, pasta };
}

module.exports = { criarEstatico, TIPOS };

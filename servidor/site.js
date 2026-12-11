// Site oriondelivery.com.br (pasta site/public), no lugar do Worker da Cloudflare:
//   /blog e /blog/<endereco>  montados no servidor, com os posts publicados no Kairos (bom para o Google)
//   /sitemap.xml              páginas fixas + posts publicados
//   _redirects e _headers     as mesmas regras de antes
//   endereços do Kairos (sistema-kairos.github.io) trocados pelo endereço novo (KAIROS_URL)
// IndexNow: a cada 30 minutos avisa Bing e outros buscadores dos posts novos.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { criarEstatico } = require('./estatico');

const SITE = (process.env.SITE_URL || 'https://oriondelivery.com.br').replace(/\/+$/, '');
const INDEXNOW_KEY = '92f82e81d683cb7499e14f66a6f6ee47';
const PAGINAS = [
  { loc: '/', prioridade: '1.0' },
  { loc: '/dark-kitchen', prioridade: '0.8' },
  { loc: '/blog', prioridade: '0.8' },
];

function criarSite({ pool, raiz, kairosUrl, log = console.log }) {
  const pasta = path.join(raiz, 'site', 'public');
  const kairos = kairosUrl.replace(/\/+$/, '');
  // formatação dos posts: o mesmo blog-texto.js usado na prévia do Kairos
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(raiz, 'blog-texto.js'), 'utf8'), ctx);
  const textoBlog = ctx.window.textoBlog;

  const trocar = t => t.replace(/https:\/\/sistema-kairos\.github\.io\/config\.js/g, '/config.js')
    .replace(/https:\/\/sistema-kairos\.github\.io/g, kairos);

  // _headers (regras por caminho) e _redirects
  const regrasCab = [];
  try {
    let atual = null;
    for (const l of fs.readFileSync(path.join(pasta, '_headers'), 'utf8').split('\n')) {
      if (!l.trim() || l.trim().startsWith('#')) continue;
      if (!/^\s/.test(l)) { atual = { re: new RegExp('^' + l.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'), cab: {} }; regrasCab.push(atual); }
      else if (atual) { const i = l.indexOf(':'); atual.cab[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
    }
  } catch {}
  const redirs = new Map();
  try {
    for (const l of fs.readFileSync(path.join(pasta, '_redirects'), 'utf8').split('\n')) {
      const [de, para, st] = l.trim().split(/\s+/);
      if (de && para && !de.startsWith('#')) redirs.set(de, { para, status: Number(st) || 301 });
    }
  } catch {}
  const cabDe = rel => Object.assign({}, ...regrasCab.filter(r => r.re.test('/' + rel)).map(r => r.cab));

  const est = criarEstatico({
    pasta,
    permitido: rel => !/(^|\/)_(headers|redirects)$/.test(rel),
    transformar: (rel, t) => /\.html$/.test(rel) ? trocar(t) : t,
    cabecalhos: rel => { const c = cabDe(rel); return c['cache-control'] ? c : { ...c }; },
    cacheLongo: rel => rel.startsWith('assets/'),
  });

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const urlOk = u => /^https:\/\/[^\s"'<>]+$/i.test(u || '');
  const dataBR = iso => { try { return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }); } catch { return ''; } };
  const html = (res, corpo, status = 200) => {
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' });
    res.end(corpo);
  };
  const redirecionar = (res, para, status = 301) => { res.writeHead(status, { location: para }); res.end(); };

  const blogPublico = async () => (await pool.query('select public.blog_publico() as r')).rows[0].r || [];
  const blogPost = async slug => (await pool.query('select public.blog_post($1) as r', [slug])).rows[0].r;
  const modelo = () => trocar(fs.readFileSync(path.join(pasta, 'blog.html'), 'utf8'));

  // troca os pedaços marcados do modelo (blog.html)
  function montar(t, o) {
    const attr = (id, nome, v) => { t = t.replace(new RegExp(`(<[^>]*id="${id}"[^>]*\\s${nome}=")[^"]*(")`), `$1${esc(v)}$2`); };
    if (o.titulo) t = t.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(o.titulo)}</title>`);
    if (o.descricao) { attr('meta-desc', 'content', o.descricao); attr('og-desc', 'content', o.descricao); }
    if (o.url) { attr('canonical', 'href', o.url); attr('og-url', 'content', o.url); }
    if (o.ogTitulo) attr('og-title', 'content', o.ogTitulo);
    if (o.ogTipo) attr('og-type', 'content', o.ogTipo);
    if (o.imagem) attr('og-img', 'content', o.imagem);
    if (o.h1) t = t.replace(/(<h1 id="t-hero"[^>]*>)[\s\S]*?(<\/h1>)/, `$1${o.h1}$2`);
    if (o.apoio !== undefined) t = t.replace(/(<p class="apoio" id="apoio">)[\s\S]*?(<\/p>)/, `$1${o.apoio}$2`);
    if (o.kicker) t = t.replace(/(<p class="blog-kicker" id="kicker">)[\s\S]*?(<\/p>)/, `$1${o.kicker}$2`);
    if (o.post) t = t.replace('class="hero hero-blog"', 'class="hero hero-blog hero-post"');
    if (o.head) t = t.replace('<!--HEAD-->', o.head);
    if (o.corpo !== undefined) {
      t = t.replace(/<!--BLOG-->[\s\S]*?<!--\/BLOG-->/, o.corpo);
      t = t.replace('id="blog" aria-live="polite"', 'id="blog" aria-live="polite" data-ssr="1"');
    }
    return t;
  }

  function cardHTML(p) {
    const link = `/blog/${encodeURIComponent(p.slug)}`;
    return `<a class="blog-card rev on" href="${link}"><figure>${urlOk(p.capa) ? `<img src="${esc(p.capa)}" alt="" loading="lazy">`
      : '<span class="blog-sem-capa" aria-hidden="true"><svg viewBox="0 0 234 301"><use href="#logo" width="1046" height="301"/></svg></span>'}</figure>
      <div><span class="blog-data">${esc(dataBR(p.publicado_em))}</span><h2>${esc(p.titulo)}</h2>${p.resumo ? `<p>${esc(p.resumo)}</p>` : ''}
      <span class="ler">Ler post<svg class="ico" aria-hidden="true"><use href="#i-seta"/></svg></span></div></a>`;
  }

  async function paginaLista(res) {
    const t = modelo();
    let posts;
    try { posts = await blogPublico(); } catch (e) { log('blog: banco indisponível', e.message); return html(res, t); }
    const corpo = posts.length ? `<div class="blog-grade">${posts.map(cardHTML).join('')}</div>`
      : '<div class="blog-vazio"><p>Os primeiros posts estão chegando. Volte em breve!</p></div>';
    const ld = { '@context': 'https://schema.org', '@type': 'Blog', name: 'Blog da Órion', url: `${SITE}/blog`,
      blogPost: posts.slice(0, 20).map(p => ({ '@type': 'BlogPosting', headline: p.titulo, url: `${SITE}/blog/${p.slug}`, datePublished: p.publicado_em })) };
    html(res, montar(t, { corpo, head: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` }));
  }

  async function paginaPost(res, slug) {
    const t = modelo();
    let p;
    try { p = await blogPost(slug); } catch (e) { log('blog: banco indisponível', e.message); return html(res, t); }
    if (!p || !p.titulo) {
      return html(res, montar(t, { titulo: 'Post não encontrado | Blog da Órion', h1: 'Post <span class="mt">não encontrado</span>',
        apoio: 'Ele pode ter mudado de endereço ou saído do ar.', head: '<meta name="robots" content="noindex">',
        corpo: '<div class="blog-vazio"><p>Confira os outros posts do blog.</p><a class="bt bt-claro" href="/blog">Ver todos os posts</a></div>' }), 404);
    }
    const url = `${SITE}/blog/${encodeURIComponent(p.slug)}`;
    const imagem = urlOk(p.capa) ? p.capa : `${SITE}/og.jpg`;
    const ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.titulo, description: p.resumo || undefined, image: imagem,
      datePublished: p.publicado_em, dateModified: p.atualizado_em || p.publicado_em,
      author: { '@type': p.autor ? 'Person' : 'Organization', name: p.autor || 'Órion' },
      publisher: { '@type': 'Organization', name: 'Órion', logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png` } },
      mainEntityOfPage: url, inLanguage: 'pt-BR' };
    const corpo = `<article class="blog-post">${urlOk(p.capa) ? `<img class="blog-post-capa" src="${esc(p.capa)}" alt="${esc(p.titulo)}">` : ''}
      <div class="blog-texto">${textoBlog(p.texto)}</div><p class="blog-voltar"><a href="/blog">← Todos os posts</a></p></article>`;
    html(res, montar(t, {
      titulo: `${p.titulo} | Blog da Órion`, descricao: p.resumo || p.titulo, url, ogTitulo: p.titulo, ogTipo: 'article', imagem,
      h1: esc(p.titulo), apoio: esc(p.resumo || ''), post: true,
      kicker: `<a href="/blog">Blog da Órion</a> · ${esc(dataBR(p.publicado_em))}${p.autor ? ' · ' + esc(p.autor) : ''}`,
      head: `<meta property="article:published_time" content="${esc(p.publicado_em)}"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
      corpo,
    }));
  }

  async function sitemap(res) {
    let posts = [];
    try { posts = await blogPublico(); } catch {}
    const hoje = new Date().toISOString().slice(0, 10);
    const itens = [...PAGINAS.map(p => `<url><loc>${SITE}${p.loc}</loc><lastmod>${hoje}</lastmod><priority>${p.prioridade}</priority></url>`),
      ...posts.map(p => `<url><loc>${SITE}/blog/${esc(encodeURIComponent(p.slug))}</loc><lastmod>${esc(String(p.publicado_em).slice(0, 10))}</lastmod><priority>0.7</priority></url>`)];
    res.writeHead(200, { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=300' });
    res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${itens.join('\n')}\n</urlset>\n`);
  }

  async function avisarBuscadores() {
    const posts = await blogPublico();
    const limite = Date.now() - 40 * 60 * 1000;   // roda a cada 30 min: pega o que saiu desde a última vez
    const novos = posts.filter(p => new Date(p.publicado_em).getTime() > limite).map(p => `${SITE}/blog/${encodeURIComponent(p.slug)}`);
    if (!novos.length) return;
    const r = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: new URL(SITE).host, key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: [...novos, `${SITE}/blog`] }),
      signal: AbortSignal.timeout(15000),
    });
    log('IndexNow', r.status, novos);
  }

  // devolve true se respondeu
  async function tratar(req, res, url) {
    const caminho = url.pathname.replace(/\/+$/, '') || '/';
    const rd = redirs.get(url.pathname) || redirs.get(caminho);
    if (rd) { redirecionar(res, rd.para + url.search, rd.status); return true; }
    if (caminho === '/sitemap.xml') { await sitemap(res); return true; }
    if (caminho === '/' + INDEXNOW_KEY + '.txt') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end(INDEXNOW_KEY); return true; }
    if (caminho === '/blog' || caminho === '/blog.html') {
      const p = url.searchParams.get('p');
      if (p) { redirecionar(res, `/blog/${encodeURIComponent(p)}`); return true; }
      if (caminho === '/blog.html') { redirecionar(res, '/blog'); return true; }
      await paginaLista(res); return true;
    }
    const m = caminho.match(/^\/blog\/([^/]+)$/);
    if (m) { await paginaPost(res, decodeURIComponent(m[1])); return true; }
    // /pagina.html → /pagina (como na Cloudflare)
    if (/\.html$/.test(url.pathname) && est.existe(url.pathname.slice(1))) {
      const sem = url.pathname.replace(/(index)?\.html$/, '');
      redirecionar(res, (sem || '/') + url.search); return true;
    }
    const rel = est.resolver(url.pathname);
    if (rel && est.enviar(req, res, rel)) return true;
    if (est.existe('404.html')) return est.enviar(req, res, '404.html', 404);
    html(res, '<!doctype html><meta charset="utf-8"><title>Página não encontrada</title><p>Página não encontrada. <a href="/">Voltar ao início</a></p>', 404);
    return true;
  }

  return { tratar, avisarBuscadores };
}

module.exports = { criarSite };

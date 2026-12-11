// "Veja sua rede social" (08/12/2026): o perfil do Instagram da Órion do jeito que o público vê, num celular,
// com a grade de posts e o feed. Clicando num post, abre como no Instagram, com os números que só o dono vê.
// Dados: Órion 2027 (meta.js), lidos a cada 6 horas. As imagens vêm do próprio Instagram.
(() => {
  if (window.SEM_ACESSO) return;
  const alvo = document.getElementById('sec-vitrine'); if (!alvo) return;
  const S = { modo: 'grade' };
  const n0 = v => (v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR');
  const curto = v => v == null ? '—' : v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' mi' : v >= 1e4 ? Math.round(v / 1e3) + ' mil' : v >= 1e3 ? (v / 1e3).toFixed(1).replace('.', ',') + ' mil' : String(v);
  const quando = t => { const d = (Date.now() - new Date(t)) / 864e5; return d < 1 ? 'hoje' : d < 7 ? Math.floor(d) + ' d' : d < 30 ? Math.floor(d / 7) + ' sem' : new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }); };
  const legenda = t => esc(String(t || '')).replace(/(#[\wÀ-ú]+)/g, '<span class="ig-tag">$1</span>').replace(/(@[\w.]+)/g, '<span class="ig-tag">$1</span>');
  const IC = {
    grade: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
    feed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/></svg>',
    reels: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>', play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M7 4v16l13-8z"/></svg>',
    reels2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M3 8h18M9 3l3 5M15 3l3 5"/><path d="m10 11 5 3-5 3z" fill="currentColor"/></svg>',
    marcada: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v13h-5l-3 3-3-3H4z"/><circle cx="12" cy="9.5" r="2.5"/><path d="M7.5 15c1-2 2.6-3 4.5-3s3.5 1 4.5 3"/></svg>', carrossel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="7" y="7" width="14" height="14" rx="2"/><path d="M3 17V5a2 2 0 0 1 2-2h12"/></svg>',
    coracao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
    comentario: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5Z"/></svg>',
    enviar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>', salvar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
  };
  async function api() {
    const s = Store.settings(), se = Store.getSession();
    const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/metaresumo?dias=30`, { headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}` } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || ('Erro ' + r.status)); return j;
  }
  const thumb = p => p.dados.imagem ? `<img src="${esc(p.dados.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ig-sem',textContent:'imagem expirada'}))">` : '<span class="ig-sem">sem imagem</span>';
  let M = null;
  async function tela() {
    alvo.innerHTML = '<p class="muted small">Carregando o perfil…</p>';
    try { M = await api(); } catch (e) { alvo.innerHTML = `<div class="card"><p class="muted">${esc(e.message)}</p></div>`; return; }
    if (!M.ligado || !M.perfil) { alvo.innerHTML = `<div class="card"><p class="muted" style="margin:0">${M.ligado ? 'O perfil aparece depois da próxima leitura da Meta (a cada 6 horas, ou "Ler agora" na aba Instagram).' : 'A Meta ainda não está conectada.'}</p></div>`; return; }
    desenhar();
  }
  // modos: grade (todas as publicações, 3:4), reels (só reels, 9:16), feed (publicações uma embaixo da outra, abrindo no post tocado)
  const dataLonga = t => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
  function midiaFeed(p, i) {
    const d = p.dados;
    if (d.video) return `<div class="ig-vid"><video src="${esc(d.video)}" poster="${esc(d.imagem || '')}" muted loop playsinline preload="none"></video><span class="ig-play">${IC.reels}</span><span class="ig-som">🔇</span></div>`;
    const imgs = d.carrossel && d.carrossel.length > 1 ? d.carrossel : [d.imagem].filter(Boolean);
    if (!imgs.length) return '<div class="ig-vid"><span class="ig-sem">sem imagem</span></div>';
    return `<div class="ig-car2" data-car="${i}">${imgs.map(u => `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>
      ${imgs.length > 1 ? `<span class="ig-cont">1/${imgs.length}</span><div class="ig-dots">${imgs.map((_, k) => `<i class="${k ? '' : 'on'}"></i>`).join('')}</div>` : ''}`;
  }
  function desenhar(rolarPara) {
    const P = M.perfil, V = M.vitrine || [], R = V.filter(p => p.tipo === 'Reels');
    const ult30 = V.filter(p => Date.now() - new Date(p.publicado) < 30 * 864e5);
    const porSemana = (ult30.length / 30 * 7).toFixed(1).replace('.', ',');
    const melhor = [...ult30].sort((a, b) => (b.dados.views || b.dados.reach || 0) - (a.dados.views || a.dados.reach || 0))[0];
    const tipos = {}; ult30.forEach(p => { tipos[p.tipo] = (tipos[p.tipo] || 0) + 1; });
    const semPost = V[0] ? Math.floor((Date.now() - new Date(V[0].publicado)) / 864e5) : null;
    const foto = cls => `<span class="${cls}">${P.foto ? `<img src="${esc(P.foto)}" alt="" referrerpolicy="no-referrer">` : ''}</span>`;
    const cab = `<div class="ig-perfil">${foto('ig-foto')}<div class="ig-dir"><b class="ig-nome">${esc(P.nome || P.usuario)}</b>
        <div class="ig-nums"><div><b>${curto(P.posts)}</b><span>posts</span></div><div><b>${curto(P.seguidores)}</b><span>seguidores</span></div><div><b>${curto(P.seguindo)}</b><span>seguindo</span></div></div></div></div>
      <div class="ig-bio"><p>${legenda(P.bio || '').replace(/\n/g, '<br>')}</p>${P.site ? `<a href="${esc(P.site)}" target="_blank" rel="noopener">🔗 ${esc(String(P.site).replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : ''}</div>
      <div class="ig-botoes"><span>Seguir</span><span>Mensagem</span><span class="ig-mini-b">+👤</span></div>
      <div class="ig-abas"><button data-m="grade" class="${S.modo === 'grade' ? 'on' : ''}" title="Publicações">${IC.grade}</button><button data-m="reels" class="${S.modo === 'reels' ? 'on' : ''}" title="Reels">${IC.reels2}</button><button data-m="marcadas" class="${S.modo === 'marcadas' ? 'on' : ''}" title="Marcações">${IC.marcada}</button></div>`;
    let corpo;
    if (S.modo === 'feed') corpo = `<div class="ig-volta"><button data-m="grade">‹</button><b>Publicações</b></div>` + V.map((p, i) => `<article class="ig-post" id="igp-${i}">
        <header>${foto('ig-mini')}<b>${esc(P.usuario)}</b>${p.tipo === 'Reels' ? '<small>· Reels</small>' : ''}<span class="ig-mais">•••</span></header>
        <div class="ig-midia2">${midiaFeed(p, i)}</div>
        <div class="ig-acoes"><span>${IC.coracao}</span><span>${IC.comentario}</span><span>${IC.enviar}</span><span class="d">${IC.salvar}</span></div>
        <p class="ig-curt"><b>${n0(p.dados.curtidas)} curtidas</b></p>
        <p class="ig-leg"><b>${esc(P.usuario)}</b> <span class="ig-txt" data-full="${esc(p.legenda || '')}">${legenda(String(p.legenda || '').slice(0, 125))}${String(p.legenda || '').length > 125 ? '… <button class="ig-mais-t">mais</button>' : ''}</span></p>
        ${p.dados.comentarios ? `<p class="ig-com">Ver todos os ${n0(p.dados.comentarios)} comentários</p>` : ''}
        <p class="ig-data">${dataLonga(p.publicado)}</p>
        <button class="ig-dono" data-ins="${i}">Ver insights · ${n0(p.dados.reach)} contas alcançadas</button>
      </article>`).join('');
    else if (S.modo === 'reels') corpo = cab + `<div class="ig-grade ig-reels">${R.map(p => `<button class="ig-cel" data-feed="${V.indexOf(p)}">${thumb(p)}<em>${IC.play} ${curto(p.dados.views)}</em></button>`).join('') || '<p class="ig-vazio">Nenhum reels</p>'}</div>`;
    else if (S.modo === 'marcadas') corpo = cab + `<div class="ig-vazio">${IC.marcada}<b>Fotos e vídeos de você</b><span>A API da Meta não mostra as marcações; veja no app.</span></div>`;
    else corpo = cab + `<div class="ig-grade">${V.map((p, i) => `<button class="ig-cel" data-feed="${i}">${thumb(p)}${p.tipo === 'Reels' ? `<i class="ig-ico">${IC.reels2}</i>` : p.tipo === 'Carrossel' ? `<i class="ig-ico">${IC.carrossel}</i>` : ''}</button>`).join('')}</div>`;
    alvo.innerHTML = `<div class="ig-wrap">
      <div class="ig-fone"><div class="ig-tela">
        <div class="ig-status"><b>${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</b><span>▂▄▆ 📶 🔋</span></div>
        <div class="ig-barra"><b>🔒 ${esc(P.usuario)} ⌄</b><span>⊕ ☰</span></div>
        <div class="ig-rolagem">${corpo}</div>
        <div class="ig-nav"><span>⌂</span><span>⌕</span><span>⊕</span><span>${IC.reels2}</span>${foto('ig-mini on')}</div>
      </div></div>
      <aside class="ig-lado">
        <div class="dn-g"><h3>Leitura rápida do perfil</h3><p>Últimos 30 dias, pelo que o público vê</p>
          <ul class="ig-lista">
            <li><b>${ult30.length}</b> publicações · <b>${porSemana}</b> por semana${+porSemana.replace(',', '.') < 3 ? ' <span class="badge warn">abaixo de 3 por semana</span>' : ''}</li>
            <li>Último post há <b>${semPost == null ? '—' : semPost === 0 ? 'menos de 1 dia' : semPost + ' dia(s)'}</b>${semPost != null && semPost > 4 ? ' <span class="badge warn">perfil parado</span>' : ''}</li>
            <li>Formatos: ${Object.entries(tipos).map(([k, v]) => `<b>${v}</b> ${esc(k.toLowerCase())}`).join(' · ') || '—'}${Object.keys(tipos).length === 1 ? ' <span class="badge warn">um formato só</span>' : ''}</li>
            <li>Bio: ${P.bio ? `${String(P.bio).length} caracteres${P.site ? ', com link' : ' <span class="badge warn">sem link</span>'}` : '<span class="badge warn">vazia</span>'}</li>
          </ul>
          <div class="ig-cta"><a class="btn small primary" href="producao.html">Planejar conteúdos</a><a class="btn small ghost" href="dashboard-mkt.html#instagram" data-aba-link="instagram">Ver números do Instagram</a></div></div>
        ${melhor ? `<div class="dn-g" style="margin-top:12px"><h3>Post que mais rendeu no mês</h3><p>${esc(melhor.tipo)} · ${new Date(melhor.publicado).toLocaleDateString('pt-BR')}</p>
          <button class="ig-destaque" data-id="${esc(melhor.id)}">${thumb(melhor)}<span><b>${n0(melhor.dados.views || melhor.dados.reach)}</b> ${melhor.dados.views ? 'visualizações' : 'alcançados'}<br>${n0(melhor.dados.total_interactions)} interações · ${n0(melhor.dados.saved)} salvos</span></button>
          <a class="btn small" href="producao.html?repetir=${esc(melhor.id)}" style="margin-top:8px">Fazer de novo na Produção</a></div>` : ''}
        <p class="muted small" style="margin-top:10px">Destaques dos stories e posts fixados não vêm pela API oficial da Meta. As imagens são renovadas a cada leitura (a cada 6 horas); se alguma aparecer como "imagem expirada", use "Ler agora" na aba Instagram.</p>
      </aside></div>`;
    alvo.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.modo = b.dataset.m; desenhar(); });
    alvo.querySelectorAll('[data-feed]').forEach(b => b.onclick = () => { S.modo = 'feed'; desenhar(+b.dataset.feed); });
    alvo.querySelectorAll('[data-ins]').forEach(b => b.onclick = () => abrir(V[+b.dataset.ins]));
    alvo.querySelectorAll('.ig-mais-t').forEach(b => b.onclick = () => { const t = b.closest('.ig-txt'); t.innerHTML = legenda(t.dataset.full).replace(/\n/g, '<br>'); });
    alvo.querySelectorAll('.ig-car2').forEach(c => c.onscroll = () => { const k = Math.round(c.scrollLeft / c.clientWidth), box = c.parentElement; box.querySelectorAll('.ig-dots i').forEach((d, x) => d.classList.toggle('on', x === k)); const ct = box.querySelector('.ig-cont'); if (ct) ct.textContent = `${k + 1}/${c.children.length}`; });
    alvo.querySelectorAll('.ig-vid video').forEach(v => { v.parentElement.onclick = e => { if (e.target.classList.contains('ig-som')) { v.muted = !v.muted; e.target.textContent = v.muted ? '🔇' : '🔊'; return; } if (v.paused) { v.play().catch(() => {}); v.parentElement.classList.add('tocando'); } else { v.pause(); v.parentElement.classList.remove('tocando'); } }; });
    const al = alvo.querySelector('[data-aba-link]'); if (al) al.onclick = e => { const t = document.querySelector('.mk-tabs [data-aba="instagram"]'); if (t) { e.preventDefault(); t.click(); } };
    const d = alvo.querySelector('.ig-destaque'); if (d) d.onclick = () => abrir(V.find(p => p.id === d.dataset.id));
    if (rolarPara != null) { const el = alvo.querySelector('#igp-' + rolarPara), r = alvo.querySelector('.ig-rolagem'); if (el && r) r.scrollTop = el.offsetTop - 44; }
  }
  function abrir(p) {
    const P = M.perfil;
    const midia = p.dados.video ? `<video src="${esc(p.dados.video)}" poster="${esc(p.dados.imagem || '')}" controls playsinline style="width:100%;max-height:70vh;background:#000;border-radius:12px"></video>`
      : p.dados.carrossel ? `<div class="ig-car">${p.dados.carrossel.map(u => `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer">`).join('')}</div>` : `<div class="ig-car">${thumb(p)}</div>`;
    openModal({ title: `${P.usuario} · ${p.tipo}`, wide: true, body: `<div class="ig-abre"><div>${midia}</div><div>
        <p class="ig-leg" style="white-space:pre-wrap"><b>${esc(P.usuario)}</b> ${legenda(p.legenda || '')}</p>
        <p class="muted small">${new Date(p.publicado).toLocaleString('pt-BR')} · ${n0(p.dados.curtidas)} curtidas · ${n0(p.dados.comentarios)} comentários</p>
        <div class="ig-num">${[['Alcançados', p.dados.reach], ['Visualizações', p.dados.views], ['Interações', p.dados.total_interactions], ['Salvos', p.dados.saved], ['Compartilhamentos', p.dados.shares], ...(p.dados.ig_reels_avg_watch_time ? [['Tempo médio assistido', Math.round(p.dados.ig_reels_avg_watch_time / 100) / 10 + ' s']] : [])].map(([k, v]) => `<div><span>${k}</span><b>${typeof v === 'string' ? v : n0(v)}</b></div>`).join('')}</div>
        <p class="muted small">Os números são da Meta e aparecem para posts dos últimos 60 dias.</p></div></div>`,
      actions: [{ label: 'Abrir no Instagram', cls: 'primary', onClick: () => { window.open(p.link, '_blank', 'noopener'); return false; } }, { label: 'Fechar', cls: 'ghost' }] });
  }
  tela();
})();

// Quadro Kanban do Kairos (08/12/2026): colunas em vidro na paleta do Kairos, arrastar e soltar, clique no card.
// Kanban({ el, colunas:[{id, nome, cor, travada}], itens, colunaDe(item), card(item) -> html, aoMover(item, colunaId), aoAbrir(item), podeMover })
function Kanban(op) {
  const root = typeof op.el === 'string' ? $(op.el) : op.el;
  if (!document.getElementById('kbCss')) {
    const c = document.createElement('style'); c.id = 'kbCss';
    c.textContent = `.kb{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(250px,1fr);gap:12px;overflow-x:auto;padding:4px 2px 14px;align-items:start}
.kb-col{display:grid;gap:8px;align-content:start;min-height:160px;padding:12px;border-radius:20px;border:1px solid rgba(255,255,255,.75);
  background:linear-gradient(170deg,rgba(255,255,255,.86),rgba(232,244,248,.6));box-shadow:0 10px 26px rgba(11,60,82,.09),inset 0 1px 0 #fff;backdrop-filter:blur(14px);transition:box-shadow .2s,background .2s}
.kb-col.sobre{background:linear-gradient(170deg,rgba(227,245,249,.95),rgba(143,214,230,.35));box-shadow:0 0 0 2px var(--accent),0 12px 28px rgba(11,60,82,.14)}
.kb-h{display:flex;align-items:center;gap:8px;padding:2px 4px 6px;border-bottom:1px solid rgba(11,60,82,.08)}
.kb-h i{width:10px;height:10px;border-radius:50%;background:var(--c,var(--accent));flex:none}
.kb-h b{font-size:13.5px;color:var(--brand)}
.kb-h span{margin-left:auto;font-size:12px;font-weight:700;color:var(--text-2);background:rgba(11,60,82,.07);border-radius:999px;padding:1px 9px}
.kb-h small{display:block;font-size:11.5px;color:var(--muted);font-weight:500}
.kb-card{box-sizing:border-box;user-select:none;display:grid;gap:4px;padding:11px 12px;border-radius:14px;background:#fff;border:1px solid var(--border);
  box-shadow:0 4px 12px rgba(11,60,82,.07);cursor:pointer;transition:transform .18s,box-shadow .18s;animation:kbIn .35s both}
.kb-card:hover{transform:translateY(-2px);box-shadow:0 10px 22px rgba(11,60,82,.14)}
.kb-card:focus-visible{outline:2px solid var(--focus)}
.kb-card[draggable=true]{cursor:grab}.kb-card.arrastando{opacity:.45}
.kb-card b{font-size:13.5px;color:var(--text)}.kb-card small{font-size:12px;color:var(--muted)}
.kb-card .kb-t{display:flex;gap:5px;flex-wrap:wrap;margin-top:3px}.kb-card .kb-t span{font-size:11px;padding:2px 8px;border-radius:999px;background:var(--surface-2);color:var(--text-2)}
.kb-card .kb-t span.al{background:var(--warning-bg);color:var(--warning-text);font-weight:700}.kb-card .kb-t span.rd{background:#fde4e4;color:var(--critical-text);font-weight:700}
.kb-card .kb-t span.ok{background:var(--good-bg);color:var(--good-text);font-weight:700}
.kb-vazio{font-size:12.5px;color:var(--muted);text-align:center;padding:16px 6px;border:1.5px dashed rgba(11,60,82,.14);border-radius:12px}
.kb-mais{all:unset;cursor:pointer;text-align:center;font-size:12.5px;font-weight:700;color:var(--accent-700);padding:6px}
@keyframes kbIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.kb-card{animation:none;transition:none}}`;
    document.head.appendChild(c);
  }
  const mostrar = {};
  function desenha() {
    const por = Object.fromEntries(op.colunas.map(c => [c.id, []]));
    op.itens.forEach(it => { const c = op.colunaDe(it); (por[c] || (por[c] = [])).push(it); });
    root.innerHTML = `<div class="kb">${op.colunas.map(c => {
      const l = por[c.id] || []; const lim = c.limite && !mostrar[c.id] ? c.limite : Infinity;
      return `<section class="kb-col" data-col="${esc(c.id)}" style="--c:${c.cor || 'var(--accent)'}" aria-label="${esc(c.nome)}">
        <div class="kb-h"><i></i><div><b>${esc(c.nome)}</b>${c.dica ? `<small>${esc(c.dica)}</small>` : ''}</div><span>${l.length}</span></div>
        ${l.length ? l.slice(0, lim).map(it => `<div class="kb-card" role="button" tabindex="0" data-id="${esc(it.id)}" draggable="${!c.travada && op.podeMover !== false}">${op.card(it)}</div>`).join('') : `<div class="kb-vazio">${esc(c.vazio || 'Nada aqui')}</div>`}
        ${l.length > lim ? `<button type="button" class="kb-mais" data-mais="${esc(c.id)}">ver mais ${l.length - lim}</button>` : ''}
      </section>`; }).join('')}</div>`;
    const acha = id => op.itens.find(x => String(x.id) === String(id));
    $$('.kb-card', root).forEach(b => {
      b.onclick = () => op.aoAbrir && op.aoAbrir(acha(b.dataset.id));
      b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.onclick(); } };
      b.ondragstart = e => { e.dataTransfer.setData('text/plain', b.dataset.id); e.dataTransfer.effectAllowed = 'move'; b.classList.add('arrastando'); };
      b.ondragend = () => b.classList.remove('arrastando');
    });
    $$('[data-mais]', root).forEach(b => b.onclick = () => { mostrar[b.dataset.mais] = true; desenha(); });
    $$('.kb-col', root).forEach(col => {
      const c = op.colunas.find(x => x.id === col.dataset.col);
      col.ondragover = e => { if (c.travada) return; e.preventDefault(); col.classList.add('sobre'); };
      col.ondragleave = () => col.classList.remove('sobre');
      col.ondrop = async e => {
        e.preventDefault(); col.classList.remove('sobre'); if (c.travada) return;
        const it = acha(e.dataTransfer.getData('text/plain')); if (!it || op.colunaDe(it) === c.id) return;
        try { await op.aoMover(it, c.id); desenha(); } catch (x) { toast(x.message, 'error'); }
      };
    });
  }
  desenha();
  return { atualizar(itens) { if (itens) op.itens = itens; desenha(); } };
}

// Fluxo de caminhos (09/12/2026): editor visual do caminho que o lead (SDR) ou o cliente (CS) percorre com o Rôni.
// Passos em cartões de vidro ligados por linhas com brilho; o simulador ao lado acende o caminho passo a passo.
// O desenho fica no Órion 2027 (atd_fluxos). Rascunho vale no Ensaio; publicado e ligado vale nas conversas reais.
// As travas de segurança vêm sempre antes do fluxo e não são editáveis aqui.
window.FluxoEditor = (() => {
  const TIPOS = {
    entrada: { nome: 'Entrada', cor: '#0b3c52', ic: '⇢', dica: 'A mensagem chega' },
    gatilho: { nome: 'Gatilho', cor: '#2f7dd1', ic: '⚡', dica: 'Palavras que levam a este caminho' },
    pergunta: { nome: 'Pergunta', cor: '#8a5cd1', ic: '?', dica: 'O Rôni pergunta e guarda a resposta' },
    condicao: { nome: 'Condição', cor: '#d18a2f', ic: '⑂', dica: 'Se sim vai por um lado, se não pelo outro' },
    resposta: { nome: 'Resposta', cor: '#1aa6b7', ic: '💬', dica: 'Texto fixo' },
    base: { nome: 'Base de respostas', cor: '#2a9d5c', ic: '📚', dica: 'O Rôni responde pela base aprovada' },
    acao: { nome: 'Ação', cor: '#c2410c', ic: '◆', dica: 'Proposta, marcar horário, passar ou encerrar' },
    esperar: { nome: 'Esperar', cor: '#64748b', ic: '⏱', dica: 'Se a pessoa sumir, retoma depois' },
  };
  const ACOES = { proposta: 'Mandar a proposta padrão (vai como rascunho)', agendar: 'Marcar horário com uma pessoa', passar: 'Passar para uma pessoa', encerrar: 'Encerrar a conversa' };
  const OPS = { sim: 'a resposta é "sim"', contem: 'contém alguma destas palavras', igual: 'é igual a', maior: 'número maior que', menor: 'número menor que', preenchido: 'foi respondida' };
  const W = 220, uid = () => 'n' + Math.random().toString(36).slice(2, 8);
  const sa = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // mesmo motor do Órion (atendimento.js › FX), para o simulador responder na hora
  const FX = {
    prox(F, de, r) { const L = F.ligacoes.filter(l => l.de === de); return ((r && L.find(l => l.rotulo === r)) || L.find(l => !l.rotulo) || (!r && L[0]) || {}).para || null; },
    no: (F, id) => F.nos.find(n => n.id === id) || null,
    sim: t => /\b(sim|s|claro|isso|quero|tenho|ja|com certeza|positivo|uhum|ok)\b/.test(sa(t)) && !/\b(nao|nunca|ainda nao)\b/.test(sa(t)),
    num: t => { const m = String(t || '').replace(/\./g, '').replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(mil|k)?/i); return m ? +m[1] * (m[2] ? 1000 : 1) : null; },
    cond(d, D) { const v = D[d.campo], tx = sa(v), val = sa(d.valor);
      switch (d.op) { case 'preenchido': return v != null && String(v).trim() !== ''; case 'sim': return FX.sim(v); case 'igual': return tx.trim() === val.trim();
        case 'maior': { const n = FX.num(v); return n !== null && n > +String(d.valor).replace(',', '.'); } case 'menor': { const n = FX.num(v); return n !== null && n < +String(d.valor).replace(',', '.'); }
        default: return !!val && val.split(',').map(x => x.trim()).filter(Boolean).some(x => tx.includes(x)); } },
    andar(F, id, D) { const o = { respostas: [], visitados: [], arestas: [] }; let ant = null;
      for (let i = 0; id && i < 30; i++) { const n = FX.no(F, id); if (!n) break; if (ant) o.arestas.push(ant + '>' + id); o.visitados.push(id); const d = n.dados || {}; ant = id;
        if (n.tipo === 'pergunta') { if (d.campo && D[d.campo] !== undefined && D[d.campo] !== '' && d.pular_se_respondida !== false) { id = FX.prox(F, id); continue; } o.respostas.push(d.texto || ''); o.espera = id; return o; }
        if (n.tipo === 'condicao') { id = FX.prox(F, id, FX.cond(d, D) ? 'sim' : 'nao'); continue; }
        if (n.tipo === 'resposta') { if (d.texto) o.respostas.push(d.texto); id = FX.prox(F, id); continue; }
        if (n.tipo === 'base') { o.base = d.assunto || true; return o; }
        if (n.tipo === 'acao') { o.acao = { tipo: d.tipo || 'passar', fila: d.fila, texto: d.texto || '' }; return o; }
        id = FX.prox(F, id); }
      return o; },
    rodar(F, texto, D, primeira) { D = { ...D }; let ini = null, de = null;
      if (D.fluxo_no) { const n = FX.no(F, D.fluxo_no); if (n && n.tipo === 'pergunta') { if (n.dados && n.dados.campo) D[n.dados.campo] = texto; ini = FX.prox(F, n.id); de = n.id; } D.fluxo_no = null; if (!ini) return { respostas: [], visitados: [], arestas: [], dados: D }; }
      else { const e = F.nos.find(n => n.tipo === 'entrada'); if (!e) return null; const gs = F.ligacoes.filter(l => l.de === e.id).map(l => FX.no(F, l.para)).filter(n => n && n.tipo === 'gatilho');
        const p = g => String((g.dados || {}).palavras || '').split(',').map(x => sa(x).trim()).filter(Boolean); const tx = sa(texto);
        const g = gs.find(g => p(g).some(w => w !== '*' && tx.includes(w))) || (primeira ? gs.find(g => p(g).includes('*')) : null); if (!g) return null; ini = g.id; de = e.id; }
      const o = FX.andar(F, ini, D); if (de) o.arestas.unshift(de + '>' + ini); if (de && !o.visitados.includes(de)) o.visitados.unshift(de); o.dados = { ...D, fluxo_no: o.espera || null }; return o; },
  };

  function css() {
    if (document.getElementById('fxCss')) return; const st = document.createElement('style'); st.id = 'fxCss'; st.textContent = `
    @property --fxa{syntax:'<angle>';initial-value:0deg;inherits:false}
    .fx{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:14px;margin:14px 0}@media(max-width:1100px){.fx{grid-template-columns:1fr}}
    .fx-bar{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:10px 12px;border-radius:18px;background:rgba(255,255,255,.7);backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,.85);box-shadow:0 10px 26px rgba(11,60,82,.08)}
    .fx-bar .sep{width:1px;height:22px;background:rgba(11,60,82,.12);margin:0 4px}.fx-st{font-size:12.5px;color:var(--muted);margin-left:auto;display:flex;gap:8px;align-items:center}
    .fx-add{all:unset;cursor:pointer;display:inline-flex;gap:6px;align-items:center;padding:6px 11px;border-radius:999px;font-size:12.5px;font-weight:600;background:#fff;border:1px solid var(--border);color:var(--text-2)}
    .fx-add i{font-style:normal;width:18px;height:18px;border-radius:6px;display:grid;place-items:center;color:#fff;font-size:11px;background:var(--c)}.fx-add:hover{box-shadow:0 4px 12px rgba(11,60,82,.12)}
    .fx-cv{position:relative;height:640px;border-radius:22px;overflow:hidden;cursor:grab;touch-action:none;background:radial-gradient(circle at 1px 1px,rgba(11,60,82,.13) 1px,transparent 0) 0 0/22px 22px,linear-gradient(160deg,#f7fbfc,#eaf4f7);border:1px solid rgba(255,255,255,.9);box-shadow:inset 0 2px 12px rgba(11,60,82,.06),0 14px 34px rgba(11,60,82,.08)}
    .fx-cv.pan{cursor:grabbing}.fx-cv.ligando{cursor:crosshair}
    .fx-mundo{position:absolute;left:0;top:0;transform-origin:0 0}
    .fx-svg{position:absolute;left:-2000px;top:-2000px;width:8000px;height:6000px;overflow:visible;pointer-events:none}
    .fx-ed{fill:none;stroke:rgba(11,60,82,.28);stroke-width:2.2;pointer-events:stroke;cursor:pointer}.fx-ed:hover{stroke:var(--accent)}.fx-ed.sel{stroke:#c2410c;stroke-width:3}
    .fx-ed.ativo{stroke:url(#fxGrad);stroke-width:3.4;stroke-dasharray:10 7;animation:fxDash .7s linear infinite;filter:drop-shadow(0 0 6px rgba(26,166,183,.7))}
    @keyframes fxDash{to{stroke-dashoffset:-17}}
    .fx-rot{font:700 11px/1 system-ui;fill:var(--muted)}
    .fx-no{position:absolute;width:${W}px;border-radius:18px;background:linear-gradient(165deg,rgba(255,255,255,.92),rgba(240,248,250,.78));backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.95);box-shadow:0 10px 24px rgba(11,60,82,.10),inset 0 1px 0 #fff;font-size:12.5px;color:var(--text-2);user-select:none;transition:box-shadow .2s,transform .2s}
    .fx-no:hover{box-shadow:0 14px 30px rgba(11,60,82,.16)}
    .fx-no.sel:before,.fx-no.ativo:before{content:"";position:absolute;inset:-2px;border-radius:20px;padding:2px;background:conic-gradient(from var(--fxa),transparent 0 60%,var(--c) 75%,#7fe3f0 85%,transparent 100%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:fxGira 2.2s linear infinite;pointer-events:none}
    .fx-no.ativo{box-shadow:0 0 0 1px var(--c),0 0 26px color-mix(in srgb,var(--c) 45%,transparent)}
    @keyframes fxGira{to{--fxa:360deg}}
    .fx-h{display:flex;align-items:center;gap:8px;padding:10px 12px 6px;cursor:move}.fx-h i{font-style:normal;width:24px;height:24px;border-radius:8px;display:grid;place-items:center;color:#fff;font-size:12px;background:var(--c);box-shadow:0 4px 10px color-mix(in srgb,var(--c) 40%,transparent)}
    .fx-h b{font-size:13px;color:var(--brand);flex:1;min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.2}.fx-h small{font-size:10.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
    .fx-b{padding:0 12px 11px;line-height:1.35;max-height:64px;overflow:hidden}.fx-b em{font-style:normal;display:inline-block;margin:2px 3px 0 0;padding:1px 7px;border-radius:999px;background:rgba(11,60,82,.06);font-size:11px}
    .fx-n{position:absolute;top:-9px;right:10px;font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--brand);color:#fff;box-shadow:0 4px 10px rgba(11,60,82,.25)}
    .fx-pin,.fx-pout{position:absolute;width:14px;height:14px;border-radius:50%;background:#fff;border:2.5px solid var(--c);top:22px}.fx-pin{left:-8px}.fx-pout{right:-8px;cursor:crosshair}
    .fx-pout:hover{transform:scale(1.3);background:var(--c)}.fx-pout[data-r]{top:auto}.fx-pout[data-r="sim"]{top:20px}.fx-pout[data-r="nao"]{top:52px}
    .fx-pout[data-r]:after{content:attr(data-l);position:absolute;right:16px;top:-2px;font-size:10px;font-weight:700;color:var(--c)}
    .fx-mais{all:unset;cursor:pointer;position:absolute;right:-34px;top:15px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:18px;font-weight:700;color:#fff;background:var(--c);box-shadow:0 4px 12px color-mix(in srgb,var(--c) 45%,transparent);transition:transform .15s}
    .fx-mais:hover{transform:scale(1.18)}.fx-no .fx-mais{opacity:.9}
    .fx-aviso{font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#fde4e4;color:#b42318;text-transform:uppercase}
    .fx-menu{position:absolute;z-index:6;width:262px;padding:8px;border-radius:16px;background:rgba(255,255,255,.96);backdrop-filter:blur(16px);border:1px solid var(--border);box-shadow:0 18px 40px rgba(11,60,82,.22);display:grid;gap:4px;animation:fxIn .15s both}
    .fx-menu small{font-size:11px;color:var(--muted);padding:2px 6px}.fx-menu button{all:unset;cursor:pointer;display:flex;gap:9px;align-items:center;padding:7px 8px;border-radius:10px}.fx-menu button:hover{background:rgba(11,60,82,.06)}
    .fx-menu i{font-style:normal;flex:none;width:24px;height:24px;border-radius:8px;display:grid;place-items:center;color:#fff;font-size:12px;background:var(--c)}.fx-menu b{display:block;font-size:12.5px;color:var(--brand)}.fx-menu em{font-style:normal;font-size:11px;color:var(--muted)}
    .fx-lig{display:grid;gap:6px;margin:10px 0;padding:10px;border-radius:12px;background:rgba(11,60,82,.04)}.fx-lig b{font-size:12px}
    .fx-zoom{position:absolute;right:12px;bottom:12px;display:flex;gap:4px;z-index:3}.fx-zoom button{all:unset;cursor:pointer;width:30px;height:30px;display:grid;place-items:center;border-radius:10px;background:rgba(255,255,255,.85);border:1px solid var(--border);font-weight:700}
    .fx-leg{position:absolute;left:12px;top:12px;font-size:11.5px;color:var(--muted);background:rgba(255,255,255,.75);padding:6px 10px;border-radius:10px;z-index:3}
    .fx-lado{display:grid;gap:10px;align-content:start}.fx-pane{padding:14px;border-radius:20px;background:linear-gradient(165deg,rgba(255,255,255,.9),rgba(236,246,249,.6));border:1px solid rgba(255,255,255,.9);box-shadow:0 12px 30px rgba(11,60,82,.08)}
    .fx-tabs{display:flex;gap:4px;padding:4px;border-radius:999px;background:rgba(11,60,82,.06)}.fx-tabs button{all:unset;cursor:pointer;flex:1;text-align:center;padding:7px;border-radius:999px;font-size:12.5px;font-weight:600;color:var(--text-2)}.fx-tabs button.on{background:var(--brand);color:#fff}
    .fx-pane .field{margin-bottom:9px}.fx-pane h4{margin:0 0 8px;font-size:14px;display:flex;gap:8px;align-items:center}
    .fx-chat{height:380px;overflow:auto;display:flex;flex-direction:column;gap:7px;padding:6px 2px}.fx-m{max-width:85%;padding:8px 11px;border-radius:14px;font-size:13px;white-space:pre-wrap;line-height:1.35;animation:fxIn .25s both}
    .fx-m.eu{align-self:flex-end;background:#dcf8c6}.fx-m.roni{align-self:flex-start;background:#fff;border:1px solid var(--border)}.fx-m.sis{align-self:center;background:rgba(11,60,82,.06);font-size:11.5px;color:var(--muted)}
    @keyframes fxIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
    .fx-env{display:flex;gap:6px;margin-top:8px}.fx-env .input{flex:1}
    .fx-dados{font-size:11.5px;color:var(--muted);margin-top:6px}.fx-dados b{color:var(--text-2)}
    .fx-qt{display:inline-grid;place-items:center;min-width:18px;height:18px;border-radius:9px;background:#c2410c;color:#fff;font-size:11px;margin-left:4px}
    .fx-sgs{display:grid;gap:8px;max-height:520px;overflow:auto}.fx-sg{padding:10px 12px;border-radius:14px;background:#fff;border:1px solid var(--border);font-size:12.5px}.fx-sg p{margin:4px 0;color:var(--text-2)}.fx-sg ul{margin:4px 0 4px 16px;padding:0}.fx-sg small{color:var(--muted)}.fx-sg.aplicada,.fx-sg.descartada{opacity:.55}`;
    document.head.appendChild(st);
  }

  function padrao(fr, R) {
    const F = { nos: [{ id: 'e', tipo: 'entrada', x: 40, y: 260, dados: { titulo: fr === 'sdr' ? 'WhatsApp do SDR' : 'WhatsApp do CS' } }], ligacoes: [] };
    const add = (tipo, dados, x, y) => { const id = uid(); F.nos.push({ id, tipo, x, y, dados }); return id; }, lig = (de, para, rotulo) => F.ligacoes.push({ de, para, ...(rotulo ? { rotulo } : {}) });
    let y = 40;
    (R.caminhos || []).filter(c => c.ativo).forEach(c => { const g = add('gatilho', { titulo: c.nome, palavras: c.palavras }, 320, y); lig('e', g);
      const a = c.acao === 'responder' ? add('base', { titulo: 'Responder pela base', assunto: '' }, 600, y) : add('acao', { titulo: c.acao === 'agendar' ? 'Marcar horário' : 'Passar para ' + ((R.filas || {})[c.fila] || 'o time'), tipo: c.acao === 'agendar' ? 'agendar' : 'passar', fila: c.fila || '' }, 600, y);
      lig(g, a); y += 130; });
    if (fr === 'sdr') { const g = add('gatilho', { titulo: 'Primeira mensagem', palavras: '*' }, 320, y); lig('e', g); let ant = g, x = 600;
      (R.perguntas || []).slice(0, 6).forEach(q => { const p = add('pergunta', { titulo: q.campo.replace(/_/g, ' '), campo: q.campo, texto: q.pergunta }, x, y); lig(ant, p); ant = p; x += 280; });
      const c = add('condicao', { titulo: 'Já vende no iFood?', campo: (R.perguntas || []).map(q => q.campo).find(k => /ifood|delivery|vende/.test(k)) || ((R.perguntas || [])[0] || {}).campo || '', op: 'sim' }, x, y); lig(ant, c);
      const pr = add('acao', { titulo: 'Proposta padrão', tipo: 'proposta' }, x + 280, y - 70); lig(c, pr, 'sim');
      const ag = add('acao', { titulo: 'Marcar conversa', tipo: 'agendar', fila: 'comercial' }, x + 280, y + 90); lig(c, ag, 'nao'); }
    else { const g = add('gatilho', { titulo: 'Qualquer outra mensagem', palavras: '*' }, 320, y); lig('e', g); lig(g, add('base', { titulo: 'Responder pela base' }, 600, y)); }
    return F;
  }

  return function montar(el, { frente: fr, get, post, aviso }) {
    css(); let SG = null; const carregaSug = async () => { try { const r = await get('sugestoes?frente=' + fr); SG = { sugestoes: [], treinador_pendentes: 0, ...(r || {}) }; if (!Array.isArray(SG.sugestoes)) SG.sugestoes = []; } catch { SG = { sugestoes: [], treinador_pendentes: 0 }; } };
    let R = null, F = null, sel = null, z = 0.85, px = 20, py = 10, ligando = null, sim = { dados: {}, primeira: true, msgs: [] }, aba = 'passo', sujo = false, aceso = { n: new Set(), e: new Set() };
    el.innerHTML = '<p class="muted small">Carregando o fluxo…</p>';
    (async () => { try { R = await get('fluxo?frente=' + fr); } catch (e) { el.innerHTML = `<div class="card"><p class="muted">${esc(e.message || e)}. Faça o deploy do Órion para usar o fluxo.</p></div>`; return; }
      F = R.rascunho || R.publicado || padrao(fr, R); if (!R.rascunho && !R.publicado) sujo = true; await carregaSug(); tela(); })();

    function tela() {
      el.innerHTML = `<div class="fx">
        <div class="fx-bar">${Object.entries(TIPOS).filter(([k]) => k !== 'entrada').map(([k, t]) => `<button class="fx-add" data-add="${k}" style="--c:${t.cor}" title="${esc(t.dica)}"><i>${t.ic}</i>${t.nome}</button>`).join('')}
          <span class="sep"></span><button class="btn small ghost" data-x="organizar">Organizar</button>
          <span class="fx-st"><span id="fx-est"></span><button class="btn small ghost" data-x="salvar">Salvar rascunho</button><button class="btn small primary" data-x="publicar">Publicar</button><button class="btn small ${R.ligado ? 'danger' : ''}" data-x="ligar">${R.ligado ? 'Desligar nas conversas reais' : 'Ligar nas conversas reais'}</button></span></div>
        <div class="fx-cv" id="fx-cv"><div class="fx-mundo" id="fx-mundo"><svg class="fx-svg" id="fx-svg"><defs><linearGradient id="fxGrad" x1="0" x2="1"><stop offset="0" stop-color="#1aa6b7"/><stop offset="1" stop-color="#8a5cd1"/></linearGradient></defs><g id="fx-eds"></g></svg><div id="fx-nos"></div></div>
          <div class="fx-zoom"><button data-z="-">−</button><button data-z="fit">⤢</button><button data-z="+">+</button></div>
          <div class="fx-leg">Clique no <b>+</b> de um passo para criar o próximo já ligado · arraste o cartão pelo topo · clique num cartão para configurar</div></div>
        <div class="fx-lado"><div class="fx-tabs"><button data-aba="passo" class="${aba === 'passo' ? 'on' : ''}">Passo</button><button data-aba="sim" class="${aba === 'sim' ? 'on' : ''}">Simular</button><button data-aba="sug" class="${aba === 'sug' ? 'on' : ''}">Sugestões${SG && SG.sugestoes.filter(x => x.status === 'nova').length ? ` <b class="fx-qt">${SG.sugestoes.filter(x => x.status === 'nova').length}</b>` : ''}</button></div><div class="fx-pane" id="fx-pane"></div></div></div>`;
      el.querySelectorAll('[data-add]').forEach(b => b.onclick = () => novo(b.dataset.add));
      el.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { aba = b.dataset.aba; el.querySelectorAll('[data-aba]').forEach(x => x.classList.toggle('on', x === b)); painel(); });
      el.querySelector('[data-x=organizar]').onclick = organizar; el.querySelector('[data-x=salvar]').onclick = () => salvar();
      el.querySelector('[data-x=publicar]').onclick = () => { if (confirm('Publicar este fluxo? Ele passa a ser a versão oficial (só vale nas conversas reais quando estiver ligado).')) salvar(true); };
      el.querySelector('[data-x=ligar]').onclick = ligar;
      el.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { const v = b.dataset.z; if (v === 'fit') ajustar(); else { z = Math.min(1.6, Math.max(0.35, z + (v === '+' ? 0.12 : -0.12))); vista(); } });
      ligarCanvas(); desenhar(); vista(); estado(); painel(); if (!R.rascunho && !R.publicado) setTimeout(ajustar, 50);
    }
    function estado() { const e = el.querySelector('#fx-est'); if (!e) return; e.innerHTML = `${sujo ? '<span class="badge warn">alterações não salvas</span>' : R.atualizado ? 'Rascunho salvo' : ''}${R.publicado_em ? ` · publicado em ${new Date(R.publicado_em).toLocaleString('pt-BR')}` : ' · ainda não publicado'} · ${R.ligado ? '<span class="badge ok">ligado nas conversas reais</span>' : '<span class="badge">vale só no Ensaio</span>'}`; }
    const mexeu = () => { sujo = true; estado(); };
    function vista() { const m = el.querySelector('#fx-mundo'); if (m) m.style.transform = `translate(${px}px,${py}px) scale(${z})`; }
    function ajustar() { const cv = el.querySelector('#fx-cv'); if (!F.nos.length) return; const xs = F.nos.map(n => n.x), ys = F.nos.map(n => n.y); const w = Math.max(...xs) - Math.min(...xs) + W + 80, h = Math.max(...ys) - Math.min(...ys) + 160;
      z = Math.min(1.1, Math.max(0.6, Math.min(cv.clientWidth / w, cv.clientHeight / h))); px = -Math.min(...xs) * z + 40; py = -Math.min(...ys) * z + 40; vista(); }
    function resumo(n) { const d = n.dados || {};
      if (n.tipo === 'gatilho') return String(d.palavras || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 6).map(p => `<em>${p === '*' ? 'primeira mensagem' : esc(p)}</em>`).join('') || '<span class="muted">sem palavras</span>';
      if (n.tipo === 'pergunta') return `${esc(String(d.texto || '').slice(0, 90))}${d.campo ? `<br><em>guarda em: ${esc(d.campo)}</em>` : ''}`;
      if (n.tipo === 'condicao') return `<b>${esc(d.campo || '?')}</b> ${esc(OPS[d.op || 'contem'])} ${d.op === 'sim' || d.op === 'preenchido' ? '' : '<b>' + esc(d.valor || '') + '</b>'}`;
      if (n.tipo === 'resposta') return esc(String(d.texto || '').slice(0, 110));
      if (n.tipo === 'base') return d.assunto ? 'Assunto: ' + esc(d.assunto) : 'Qualquer assunto aprovado';
      if (n.tipo === 'acao') return esc(ACOES[d.tipo || 'passar']) + (d.fila ? ` · fila ${esc((R.filas || {})[d.fila] || d.fila)}` : '');
      if (n.tipo === 'esperar') return `Depois de ${esc(d.horas || 24)} h sem resposta: ${esc(String(d.texto || '').slice(0, 70))}`;
      return esc(TIPOS[n.tipo].dica); }
    function desenhar() {
      const box = el.querySelector('#fx-nos'); if (!box) return;
      box.innerHTML = F.nos.map(n => { const t = TIPOS[n.tipo], st = (R.stats || {})[n.id];
        return `<div class="fx-no ${sel && sel.no === n.id ? 'sel' : ''} ${aceso.n.has(n.id) ? 'ativo' : ''}" data-no="${n.id}" style="left:${n.x}px;top:${n.y}px;--c:${t.cor}">
          ${n.tipo !== 'entrada' ? '<span class="fx-pin"></span>' : ''}${st ? `<span class="fx-n" title="Conversas que passaram aqui nos últimos 30 dias">${st}</span>` : ''}
          <div class="fx-h" data-arr="${n.id}"><i>${t.ic}</i><span style="flex:1;min-width:0"><b>${esc((n.dados || {}).titulo || t.nome)}</b><small style="display:block">${t.nome}</small></span>${solto(n) ? '<span class="fx-aviso" title="Nenhum passo leva até aqui: ligue a partir de outro passo">solto</span>' : ''}</div><div class="fx-b">${resumo(n)}</div>
          ${n.tipo === 'condicao' ? `<span class="fx-pout" data-de="${n.id}" data-r="sim" data-l="sim"></span><span class="fx-pout" data-de="${n.id}" data-r="nao" data-l="não"></span>${['sim', 'nao'].filter(r => !temSaida(n.id, r)).map(r => `<button class="fx-mais" data-mais="${n.id}" data-r="${r}" style="top:${r === 'sim' ? 13 : 45}px" title="Criar o próximo passo quando ${r === 'sim' ? 'sim' : 'não'}">+</button>`).join('')}` : ['acao', 'base'].includes(n.tipo) ? '' : `<span class="fx-pout" data-de="${n.id}"></span>${temSaida(n.id) && n.tipo !== 'entrada' ? '' : `<button class="fx-mais" data-mais="${n.id}" title="Criar o próximo passo">+</button>`}`}</div>`; }).join('');
      box.querySelectorAll('[data-mais]').forEach(b => b.onpointerdown = e => e.stopPropagation());
      box.querySelectorAll('[data-mais]').forEach(b => b.onclick = e => { e.stopPropagation(); menuMais(b, b.dataset.mais, b.dataset.r || undefined); });
      linhas();
    }
    const temSaida = (id, r) => F.ligacoes.some(l => l.de === id && (r ? l.rotulo === r : true));
    const solto = n => n.tipo !== 'entrada' && !F.ligacoes.some(l => l.para === n.id);
    const SEGUE = { gatilho: ['pergunta', 'resposta', 'base', 'acao', 'condicao'], pergunta: ['condicao', 'pergunta', 'resposta', 'acao', 'base'], condicao: ['pergunta', 'resposta', 'acao', 'base', 'condicao'], resposta: ['pergunta', 'acao', 'base', 'condicao'], esperar: ['resposta', 'acao', 'pergunta'], entrada: ['gatilho'] };
    function menuMais(btn, de, rotulo) {
      el.querySelectorAll('.fx-menu').forEach(m => m.remove()); const a = FX.no(F, de); const ops = SEGUE[a.tipo] || ['resposta'];
      const m = document.createElement('div'); m.className = 'fx-menu'; m.innerHTML = `<small>${a.tipo === 'entrada' ? 'Novo caminho começando por' : rotulo ? 'Quando ' + (rotulo === 'sim' ? 'SIM' : 'NÃO') + ', o próximo passo é' : 'O próximo passo é'}</small>` + ops.map(t => `<button data-t="${t}" style="--c:${TIPOS[t].cor}"><i>${TIPOS[t].ic}</i><span><b>${TIPOS[t].nome}</b><em>${esc(TIPOS[t].dica)}</em></span></button>`).join('')
        + (F.nos.filter(n => n.id !== de && n.tipo !== 'entrada').length ? `<small>ou ligar a um passo que já existe</small><select class="input" data-ja><option value="">Escolha…</option>${F.nos.filter(n => n.id !== de && n.tipo !== 'entrada').map(n => `<option value="${n.id}">${esc(TIPOS[n.tipo].nome)} · ${esc((n.dados || {}).titulo || '')}</option>`).join('')}</select>` : '');
      el.querySelector('#fx-cv').appendChild(m); const r = btn.getBoundingClientRect(), c = el.querySelector('#fx-cv').getBoundingClientRect();
      m.style.left = Math.min(c.width - 270, r.right - c.left + 8) + 'px'; m.style.top = Math.max(8, Math.min(c.height - m.offsetHeight - 8, r.top - c.top - 20)) + 'px';
      m.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { m.remove(); criarDepois(de, rotulo, b.dataset.t); });
      const ja = m.querySelector('[data-ja]'); if (ja) ja.onchange = () => { if (!ja.value) return; ligar(de, ja.value, rotulo); m.remove(); };
      setTimeout(() => document.addEventListener('pointerdown', function fora(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', fora); } }), 0);
    }
    function ligar(de, para, rotulo) { if (FX.no(F, de).tipo === 'condicao') F.ligacoes = F.ligacoes.filter(l => !(l.de === de && (l.rotulo || '') === (rotulo || '')));
      else if (FX.no(F, de).tipo !== 'entrada') F.ligacoes = F.ligacoes.filter(l => l.de !== de);
      if (!F.ligacoes.some(l => l.de === de && l.para === para)) F.ligacoes.push({ de, para, ...(rotulo ? { rotulo } : {}) }); mexeu(); desenhar(); painel(); }
    function criarDepois(de, rotulo, tipo) { const a = FX.no(F, de); const irmaos = F.ligacoes.filter(l => l.de === de).length;
      const n = { id: uid(), tipo, x: a.x + 290, y: a.y + (a.tipo === 'entrada' ? (irmaos - 1) * 140 + 140 : rotulo === 'nao' ? 150 : rotulo === 'sim' ? -40 : 0), dados: { titulo: TIPOS[tipo].nome, ...(tipo === 'acao' ? { tipo: 'passar', fila: fr === 'sdr' ? 'comercial' : 'cs' } : {}), ...(tipo === 'condicao' ? { op: 'sim' } : {}), ...(tipo === 'gatilho' ? { palavras: '' } : {}) } };
      while (F.nos.some(o => Math.abs(o.x - n.x) < 60 && Math.abs(o.y - n.y) < 90)) n.y += 120;
      F.nos.push(n); F.ligacoes.push({ de, para: n.id, ...(rotulo ? { rotulo } : {}) }); sel = { no: n.id }; aba = 'passo';
      el.querySelectorAll('[data-aba]').forEach(x => x.classList.toggle('on', x.dataset.aba === 'passo')); mexeu(); desenhar(); painel();
      const f = el.querySelector('#fx-pane [data-k]:not([data-k=titulo])') || el.querySelector('#fx-pane [data-k]'); if (f) f.focus(); }
    function porta(n, r) { const off = r === 'sim' ? 27 : r === 'nao' ? 59 : 29; return [n.x + W, n.y + off]; }
    const curva = (a, b) => { const dx = Math.max(60, Math.abs(b[0] - a[0]) / 2); return `M${a[0] + 2000},${a[1] + 2000} C${a[0] + dx + 2000},${a[1] + 2000} ${b[0] - dx + 2000},${b[1] + 2000} ${b[0] + 2000},${b[1] + 2000}`; };
    function linhas(temp) {
      const g = el.querySelector('#fx-eds'); if (!g) return;
      g.innerHTML = F.ligacoes.map((l, i) => { const a = FX.no(F, l.de), b = FX.no(F, l.para); if (!a || !b) return ''; const p = porta(a, l.rotulo), q = [b.x, b.y + 29], k = l.de + '>' + l.para, on = aceso.e.has(k);
        return `<path class="fx-ed ${on ? 'ativo' : ''} ${sel && sel.ed === i ? 'sel' : ''}" data-ed="${i}" d="${curva(p, q)}"/>${on ? `<circle r="5" fill="#7fe3f0"><animateMotion dur="1.1s" repeatCount="indefinite" path="${curva(p, q)}"/></circle>` : ''}${l.rotulo ? `<text class="fx-rot" x="${p[0] + 2014}" y="${p[1] + 1996}">${l.rotulo === 'sim' ? 'sim' : 'não'}</text>` : ''}`; }).join('')
        + (temp ? `<path class="fx-ed ativo" d="${curva(temp[0], temp[1])}"/>` : '');
      g.querySelectorAll('[data-ed]').forEach(p => p.onclick = e => { e.stopPropagation(); sel = { ed: +p.dataset.ed }; desenhar(); painel(); });
    }
    function ligarCanvas() {
      const cv = el.querySelector('#fx-cv'); let arr = null, pan = null;
      const mundo = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - px) / z, (e.clientY - r.top - py) / z]; };
      cv.onpointerdown = e => {
        if (e.target.closest('.fx-menu')) return;
        const pout = e.target.closest('.fx-pout'); if (pout) { ligando = { de: pout.dataset.de, rotulo: pout.dataset.r || undefined }; cv.classList.add('ligando'); e.stopPropagation(); return; }
        const h = e.target.closest('[data-arr]'); if (h) { const n = FX.no(F, h.dataset.arr); const [mx, my] = mundo(e); arr = { n, dx: mx - n.x, dy: my - n.y, moveu: false }; cv.setPointerCapture(e.pointerId); return; }
        const no = e.target.closest('.fx-no'); if (no) return;
        pan = { x: e.clientX - px, y: e.clientY - py }; cv.classList.add('pan'); cv.setPointerCapture(e.pointerId);
      };
      cv.onpointermove = e => {
        if (arr) { const [mx, my] = mundo(e); arr.n.x = Math.round((mx - arr.dx) / 10) * 10; arr.n.y = Math.round((my - arr.dy) / 10) * 10; arr.moveu = true; const d = el.querySelector(`[data-no="${arr.n.id}"]`); d.style.left = arr.n.x + 'px'; d.style.top = arr.n.y + 'px'; linhas(); }
        else if (pan) { px = e.clientX - pan.x; py = e.clientY - pan.y; vista(); }
        else if (ligando) { const a = FX.no(F, ligando.de); linhas([porta(a, ligando.rotulo), mundo(e)]); }
      };
      cv.onpointerup = e => {
        if (arr) { if (arr.moveu) mexeu(); else { sel = { no: arr.n.id }; aba = 'passo'; el.querySelectorAll('[data-aba]').forEach(x => x.classList.toggle('on', x.dataset.aba === 'passo')); desenhar(); painel(); } arr = null; }
        if (pan) { pan = null; cv.classList.remove('pan'); }
        if (ligando) { const alvo = document.elementFromPoint(e.clientX, e.clientY)?.closest('.fx-no'); const para = alvo && alvo.dataset.no;
          if (para && para !== ligando.de && FX.no(F, para).tipo !== 'entrada') { F.ligacoes = F.ligacoes.filter(l => !(l.de === ligando.de && (l.rotulo || '') === (ligando.rotulo || '') && FX.no(F, ligando.de).tipo === 'condicao'));
            if (!F.ligacoes.some(l => l.de === ligando.de && l.para === para && (l.rotulo || '') === (ligando.rotulo || ''))) F.ligacoes.push({ de: ligando.de, para, ...(ligando.rotulo ? { rotulo: ligando.rotulo } : {}) }); mexeu(); }
          ligando = null; cv.classList.remove('ligando'); linhas(); }
      };
      cv.addEventListener('click', e => { if (!e.target.closest('.fx-no') && !e.target.closest('[data-ed]') && !e.target.closest('.fx-zoom') && !e.target.closest('.fx-menu')) { sel = null; desenhar(); painel(); } });
      cv.onwheel = e => { e.preventDefault(); const r = cv.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top, z0 = z; z = Math.min(1.6, Math.max(0.35, z * (e.deltaY < 0 ? 1.1 : 0.9))); px = ox - (ox - px) * z / z0; py = oy - (oy - py) * z / z0; vista(); };
      document.onkeydown = e => { if (!el.isConnected) return; if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { apagar(); e.preventDefault(); } };
    }
    function apagar() { if (!sel) return; if (sel.ed !== undefined) F.ligacoes.splice(sel.ed, 1); else { const n = FX.no(F, sel.no); if (!n || n.tipo === 'entrada') return; F.nos = F.nos.filter(x => x.id !== sel.no); F.ligacoes = F.ligacoes.filter(l => l.de !== sel.no && l.para !== sel.no); } sel = null; mexeu(); desenhar(); painel(); }
    function novo(tipo) { const cv = el.querySelector('#fx-cv'); const n = { id: uid(), tipo, x: Math.round(((cv.clientWidth / 2 - px) / z - W / 2) / 10) * 10, y: Math.round(((cv.clientHeight / 2 - py) / z - 40) / 10) * 10, dados: { titulo: TIPOS[tipo].nome, ...(tipo === 'acao' ? { tipo: 'passar', fila: fr === 'sdr' ? 'comercial' : 'cs' } : {}), ...(tipo === 'condicao' ? { op: 'sim' } : {}), ...(tipo === 'esperar' ? { horas: 24 } : {}) } };
      const ent = F.nos.find(x => x.tipo === 'entrada');
      if (tipo === 'gatilho' && ent && !(sel && sel.no)) return criarDepois(ent.id, undefined, 'gatilho');
      if (sel && sel.no) { const a = FX.no(F, sel.no); if (a && !['acao', 'base'].includes(a.tipo) && !(a.tipo === 'entrada' && tipo !== 'gatilho')) return criarDepois(a.id, a.tipo === 'condicao' ? (temSaida(a.id, 'sim') ? 'nao' : 'sim') : undefined, tipo); }
      F.nos.push(n); sel = { no: n.id }; aba = 'passo'; mexeu(); desenhar(); painel(); el.querySelectorAll('[data-aba]').forEach(x => x.classList.toggle('on', x.dataset.aba === 'passo')); }
    function organizar() { const e = F.nos.find(n => n.tipo === 'entrada'); if (!e) return; const nivel = { [e.id]: 0 }, fila = [e.id];
      while (fila.length) { const id = fila.shift(); F.ligacoes.filter(l => l.de === id).forEach(l => { if (nivel[l.para] === undefined) { nivel[l.para] = nivel[id] + 1; fila.push(l.para); } }); }
      const col = {}; F.nos.forEach(n => { const k = nivel[n.id] ?? 0; (col[k] = col[k] || []).push(n); });
      Object.entries(col).forEach(([k, L]) => L.forEach((n, i) => { n.x = 40 + k * 290; n.y = 40 + i * 150 - (L.length - 1) * 0 ; })); mexeu(); desenhar(); ajustar(); }
    function campo(n, k, label, tipo = 'text', extra = '') { const v = (n.dados || {})[k] ?? ''; return tipo === 'area' ? `<label class="field"><span>${label}</span><textarea class="input" rows="4" data-k="${k}" ${extra}>${esc(v)}</textarea></label>` : `<label class="field"><span>${label}</span><input class="input" data-k="${k}" value="${esc(v)}" ${extra}></label>`; }
    function opt(n, k, label, ops) { const v = (n.dados || {})[k] ?? ''; return `<label class="field"><span>${label}</span><select class="input" data-k="${k}">${Object.entries(ops).map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`; }
    function painel() {
      const P = el.querySelector('#fx-pane'); if (!P) return;
      if (aba === 'sim') return simulador(P);
      if (aba === 'sug') return sugestoes(P);
      if (sel && sel.ed !== undefined) { const l = F.ligacoes[sel.ed]; P.innerHTML = `<h4>Ligação</h4><p class="small">${esc(((FX.no(F, l.de) || {}).dados || {}).titulo || '')} → ${esc(((FX.no(F, l.para) || {}).dados || {}).titulo || '')}${l.rotulo ? ' (quando ' + (l.rotulo === 'sim' ? 'sim' : 'não') + ')' : ''}</p><button class="btn small danger" id="fx-del">Apagar ligação</button>`; P.querySelector('#fx-del').onclick = apagar; return; }
      const n = sel && FX.no(F, sel.no);
      if (!n) { P.innerHTML = `<h4>Como funciona</h4><p class="small">A conversa entra pela <b>Entrada</b>, passa pelas travas de segurança (sempre) e procura o <b>Gatilho</b> cujas palavras aparecem na mensagem ("*" vale para a primeira mensagem). Daí segue as linhas: <b>Perguntas</b> esperam a resposta e guardam num campo, <b>Condições</b> escolhem sim ou não, e o caminho termina numa <b>Ação</b> ou na <b>Base de respostas</b>.</p><p class="small muted">Se nenhum gatilho bater, o Rôni faz como hoje. O rascunho vale no Ensaio; para valer nas conversas reais, publique e ligue.</p>
        <p class="small"><b>${F.nos.length}</b> passos · <b>${F.ligacoes.length}</b> ligações${R.stats && Object.keys(R.stats).length ? ` · <b>${Object.values(R.stats).reduce((a, b) => a + b, 0)}</b> passagens em 30 dias` : ''}</p>`; return; }
      const t = TIPOS[n.tipo]; const campos = [...new Set([...(R.perguntas || []).map(q => q.campo), ...F.nos.filter(x => x.tipo === 'pergunta').map(x => (x.dados || {}).campo).filter(Boolean)])];
      let f = campo(n, 'titulo', 'Nome do passo');
      if (n.tipo === 'gatilho') f += campo(n, 'palavras', 'Palavras e expressões (separe por vírgula; * = primeira mensagem)', 'area');
      if (n.tipo === 'pergunta') f += campo(n, 'texto', 'O que o Rôni pergunta', 'area') + campo(n, 'campo', 'Guardar a resposta no campo', 'text', 'list="fx-campos"') + `<label class="row small" style="gap:6px"><input type="checkbox" data-k="pular_se_respondida" ${(n.dados || {}).pular_se_respondida === false ? '' : 'checked'}> Pular se a pessoa já respondeu antes</label>`;
      if (n.tipo === 'condicao') f += campo(n, 'campo', 'Olhar o campo', 'text', 'list="fx-campos"') + opt(n, 'op', 'Condição', OPS) + campo(n, 'valor', 'Valor (para "contém", "igual", "maior", "menor")') + '<p class="small muted">Puxe a bolinha "sim" e a bolinha "não" para os próximos passos.</p>';
      if (n.tipo === 'resposta') f += campo(n, 'texto', 'Texto que o Rôni manda', 'area');
      if (n.tipo === 'base') f += opt(n, 'assunto', 'Assunto da base', { '': 'Qualquer assunto aprovado', ...Object.fromEntries((R.assuntos || []).map(a => [a, a])) });
      if (n.tipo === 'acao') f += opt(n, 'tipo', 'O que acontece', ACOES) + opt(n, 'fila', 'Fila de quem assume', { '': '(padrão da frente)', ...(R.filas || {}) }) + campo(n, 'texto', 'Mensagem antes da ação (opcional)', 'area') + campo(n, 'motivo', 'Motivo que aparece para o time (opcional)');
      if (n.tipo === 'esperar') f += campo(n, 'horas', 'Horas sem resposta', 'text', 'inputmode="numeric"') + campo(n, 'texto', 'Mensagem para retomar', 'area') + '<p class="small muted">O lembrete automático entra na próxima fase; por enquanto o passo marca o ponto no desenho.</p>';
      const outros = F.nos.filter(x => x.id !== n.id && x.tipo !== 'entrada'), selLig = (r, rot) => `<label class="field" style="margin:0"><span>${rot}</span><select class="input" data-lig="${r || ''}"><option value="">— fim do caminho —</option>${outros.map(x => `<option value="${x.id}" ${F.ligacoes.some(l => l.de === n.id && l.para === x.id && (l.rotulo || '') === (r || '')) ? 'selected' : ''}>${esc(TIPOS[x.tipo].nome)} · ${esc((x.dados || {}).titulo || '')}</option>`).join('')}</select></label>`;
      const vem = F.ligacoes.filter(l => l.para === n.id).map(l => FX.no(F, l.de)).filter(Boolean);
      const lig = `<div class="fx-lig"><b>Ligações</b>${n.tipo === 'entrada' ? '' : `<span class="small">${vem.length ? 'Vem de: ' + vem.map(v => esc((v.dados || {}).titulo || TIPOS[v.tipo].nome)).join(', ') : '<span class="fx-aviso">solto</span> nenhum passo leva até aqui'}</span>${!vem.length ? selVem() : ''}`}
        ${n.tipo === 'condicao' ? selLig('sim', 'Se SIM, vai para') + selLig('nao', 'Se NÃO, vai para') : ['acao', 'base', 'entrada'].includes(n.tipo) ? '' : selLig('', 'Depois deste passo, vai para')}
        ${['acao', 'base'].includes(n.tipo) ? '' : '<button type="button" class="btn small ghost" data-novo-dep>+ Criar o próximo passo</button>'}</div>`;
      function selVem() { const cand = F.nos.filter(x => x.id !== n.id && !['acao', 'base'].includes(x.tipo) && (n.tipo === 'gatilho' ? x.tipo === 'entrada' : x.tipo !== 'entrada')); return `<label class="field" style="margin:0"><span>Ligar depois de</span><select class="input" data-vem><option value="">Escolha…</option>${cand.map(x => `<option value="${x.id}">${esc(TIPOS[x.tipo].nome)} · ${esc((x.dados || {}).titulo || '')}</option>`).join('')}</select></label>`; }
      P.innerHTML = `<h4><span style="width:22px;height:22px;border-radius:7px;display:grid;place-items:center;color:#fff;background:${t.cor};font-size:12px">${t.ic}</span>${t.nome}</h4><p class="small muted" style="margin-top:-4px">${esc(t.dica)}</p>${f}
        <datalist id="fx-campos">${campos.map(c => `<option value="${esc(c)}">`).join('')}</datalist>${(R.stats || {})[n.id] ? `<p class="small"><b>${R.stats[n.id]}</b> conversas passaram aqui nos últimos 30 dias.</p>` : ''}
        ${lig}${n.tipo !== 'entrada' ? '<button class="btn small danger" id="fx-del" style="margin-top:6px">Apagar passo</button>' : ''}`;
      P.querySelectorAll('[data-lig]').forEach(s2 => s2.onchange = () => { const r = s2.dataset.lig || undefined; if (s2.value) ligar(n.id, s2.value, r); else { F.ligacoes = F.ligacoes.filter(l => !(l.de === n.id && (l.rotulo || '') === (r || ''))); mexeu(); desenhar(); painel(); } });
      const sv = P.querySelector('[data-vem]'); if (sv) sv.onchange = () => { if (!sv.value) return; const de = FX.no(F, sv.value); ligar(sv.value, n.id, de.tipo === 'condicao' ? (temSaida(de.id, 'sim') ? 'nao' : 'sim') : undefined); };
      const nd = P.querySelector('[data-novo-dep]'); if (nd) nd.onclick = e => menuMais(e.target, n.id, n.tipo === 'condicao' ? (temSaida(n.id, 'sim') ? 'nao' : 'sim') : undefined);
      P.querySelectorAll('[data-k]').forEach(i => i.oninput = i.onchange = () => { n.dados = n.dados || {}; n.dados[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value; mexeu(); const card = el.querySelector(`[data-no="${n.id}"]`); if (card) { card.querySelector('.fx-h b').textContent = n.dados.titulo || t.nome; card.querySelector('.fx-b').innerHTML = resumo(n); } });
      const d = P.querySelector('#fx-del'); if (d) d.onclick = apagar;
    }
    function simulador(P) {
      P.innerHTML = `<h4>Simular conversa ${fr === 'sdr' ? 'de lead' : 'de cliente'}</h4><p class="small muted" style="margin-top:-4px">Usa o desenho como está na tela (sem salvar). O caminho acende no fluxo.</p>
        <div class="fx-chat" id="fx-chat">${sim.msgs.map(m => `<div class="fx-m ${m.de}">${esc(m.t)}</div>`).join('') || '<div class="fx-m sis">Escreva como o ' + (fr === 'sdr' ? 'lead' : 'cliente') + ' escreveria.</div>'}</div>
        <div class="fx-env"><input class="input" id="fx-txt" placeholder="Mensagem…"><button class="btn small primary" id="fx-go">Enviar</button></div>
        <div class="fx-dados">${Object.entries(sim.dados).filter(([k, v]) => k !== 'fluxo_no' && v).map(([k, v]) => `<b>${esc(k)}</b>: ${esc(v)}`).join(' · ') || 'Nenhuma resposta guardada ainda.'}</div>
        <button class="btn small ghost" id="fx-zera" style="margin-top:8px">Recomeçar</button>`;
      const ch = P.querySelector('#fx-chat'); ch.scrollTop = ch.scrollHeight;
      const enviar = () => { const i = P.querySelector('#fx-txt'), t = i.value.trim(); if (!t) return; sim.msgs.push({ de: 'eu', t });
        const o = FX.rodar(F, t, sim.dados, sim.primeira); sim.primeira = false; aceso = { n: new Set(), e: new Set() };
        if (!o) sim.msgs.push({ de: 'sis', t: 'Nenhum gatilho bateu: o Rôni responde como hoje (base de respostas e caminhos por palavra).' });
        else { sim.dados = o.dados; o.visitados.forEach(v => aceso.n.add(v)); o.arestas.forEach(a => aceso.e.add(a));
          o.respostas.filter(Boolean).forEach(r => sim.msgs.push({ de: 'roni', t: r }));
          if (o.acao) { const a = o.acao; if (a.texto) sim.msgs.push({ de: 'roni', t: a.texto }); sim.msgs.push({ de: 'sis', t: ({ proposta: 'Ação: proposta padrão vai como rascunho para alguém aprovar.', agendar: 'Ação: a conversa vai para o time marcar o horário.', passar: 'Ação: passa para a fila ' + ((R.filas || {})[a.fila] || (fr === 'sdr' ? 'Comercial' : 'CS')) + '.', encerrar: 'Ação: conversa encerrada.' })[a.tipo] || 'Ação.' }); }
          else if (o.base) sim.msgs.push({ de: 'sis', t: 'O Rôni responde pela base de respostas aprovada' + (typeof o.base === 'string' ? ' (' + o.base + ')' : '') + '.' });
          else if (!o.respostas.length) sim.msgs.push({ de: 'sis', t: 'Resposta guardada; o caminho termina aqui.' }); }
        desenhar(); simulador(P); P.querySelector('#fx-txt').focus(); };
      P.querySelector('#fx-go').onclick = enviar; P.querySelector('#fx-txt').onkeydown = e => { if (e.key === 'Enter') enviar(); };
      P.querySelector('#fx-zera').onclick = () => { sim = { dados: {}, primeira: true, msgs: [] }; aceso = { n: new Set(), e: new Set() }; desenhar(); simulador(P); };
    }

    // Sugestões do Arquiteto de fluxos (revisadas pelo revisor de segurança) e respostas novas do Treinador do Rôni
    const alvos = sg => [...new Set(((sg.mudanca || {}).ops || []).flatMap(o => [o.no && typeof o.no === 'string' ? o.no : null, o.depois_de]).filter(Boolean))];
    const descOp = o => o.op === 'add_palavras' ? `Somar ao gatilho as palavras: ${esc(o.palavras)}` : o.op === 'set_texto' ? `Trocar o texto para: "${esc(String(o.texto || '').slice(0, 120))}"` : o.op === 'add_no' ? `Novo passo ${esc((TIPOS[(o.no || {}).tipo] || {}).nome || '')}: ${esc(((o.no || {}).dados || {}).titulo || '')}${o.rotulo ? ' (quando ' + (o.rotulo === 'sim' ? 'sim' : 'não') + ')' : ''}` : o.op === 'add_gatilho' ? `Novo gatilho "${esc(((o.no || {}).dados || {}).titulo || '')}" (${esc(((o.no || {}).dados || {}).palavras || '')}) levando a ${esc((TIPOS[(o.leva_a || {}).tipo] || {}).nome || '')}` : esc(o.op);
    function sugestoes(P) {
      const L = (SG && SG.sugestoes) || [];
      P.innerHTML = `<h4>Sugestões para o fluxo</h4><p class="small muted" style="margin-top:-4px">O Arquiteto de fluxos lê as conversas e os números de cada passo; um revisor de segurança confere antes. Nada vale sem você aplicar e publicar.</p>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px"><button class="btn small primary" id="fx-anl">Analisar agora</button>${SG && SG.treinador_pendentes ? `<a class="btn small ghost" href="?aba=perguntas">${SG.treinador_pendentes} ${SG.treinador_pendentes === 1 ? 'resposta nova' : 'respostas novas'} do Treinador para aprovar →</a>` : ''}</div>
        <div class="fx-sgs">${L.map((sg, i) => `<div class="fx-sg ${sg.status}" data-i="${i}"><b>${esc(sg.titulo)}</b>${sg.status !== 'nova' ? ` <span class="badge">${sg.status}</span>` : ''}
          <p>${esc(sg.porque || '')}</p><ul>${((sg.mudanca || {}).ops || []).map(o => `<li>${descOp(o)}</li>`).join('')}</ul>${sg.revisao ? `<small>Revisão de segurança: ${esc(sg.revisao)}</small>` : ''}
          ${sg.status === 'nova' ? `<div class="row" style="gap:6px;margin-top:6px"><button class="btn small ghost" data-ver="${i}">Ver no fluxo</button><button class="btn small primary" data-apl="${i}">Aplicar no rascunho</button><button class="btn small ghost" data-des="${i}">Descartar</button></div>` : ''}</div>`).join('') || '<p class="small muted">Nenhuma sugestão ainda. O Arquiteto roda toda segunda às 7h, ou clique em Analisar agora (precisa de conversas reais ou de um fluxo salvo).</p>'}</div>`;
      P.querySelector('#fx-anl').onclick = async e => { const b = e.target; b.disabled = true; b.textContent = 'Analisando as conversas…';
        try { const r = await post('sugestoes', { acao: 'analisar', frente: fr }); aviso(`Treinador: ${r.treinador.novas} resposta(s) nova(s) · Arquiteto: ${r.arquiteto.sugestoes} sugestão(ões)${r.arquiteto.motivo ? ' (' + r.arquiteto.motivo + ')' : ''}.`, 'success'); await carregaSug(); tela(); } catch (x) { aviso(x.message || String(x), 'error'); b.disabled = false; b.textContent = 'Analisar agora'; } };
      P.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => { const ids = alvos(L[+b.dataset.ver]); aceso = { n: new Set(ids), e: new Set() }; desenhar(); const n = ids.map(id => FX.no(F, id)).find(Boolean); if (n) { const cv = el.querySelector('#fx-cv'); px = cv.clientWidth / 2 - (n.x + W / 2) * z; py = cv.clientHeight / 2 - (n.y + 40) * z; vista(); } });
      P.querySelectorAll('[data-apl]').forEach(b => b.onclick = async () => { const sg = L[+b.dataset.apl]; const novos = aplicar(sg); try { await post('sugestoes', { id: sg.id, status: 'aplicada' }); sg.status = 'aplicada'; } catch (x) { }
        aceso = { n: new Set([...novos, ...alvos(sg)]), e: new Set() }; mexeu(); desenhar(); sugestoes(P); aviso('Aplicada no rascunho. Confira no desenho, salve e publique quando quiser.', 'success'); });
      P.querySelectorAll('[data-des]').forEach(b => b.onclick = async () => { const sg = L[+b.dataset.des]; try { await post('sugestoes', { id: sg.id, status: 'descartada' }); sg.status = 'descartada'; sugestoes(P); } catch (x) { aviso(x.message || String(x), 'error'); } });
    }
    function aplicar(sg) { const novos = []; let k = 0;
      const cria = (tipo, dados, ref) => { const n = { id: uid(), tipo: TIPOS[tipo] ? tipo : 'resposta', x: (ref ? ref.x : 300) + 290, y: (ref ? ref.y : 40) + (k++) * 150, dados: { titulo: (dados || {}).titulo || TIPOS[tipo] && TIPOS[tipo].nome, ...(dados || {}) } }; F.nos.push(n); novos.push(n.id); return n; };
      for (const o of ((sg.mudanca || {}).ops || [])) {
        const alvo = typeof o.no === 'string' ? FX.no(F, o.no) : null;
        if (o.op === 'add_palavras' && alvo) { const at = String(alvo.dados.palavras || '').split(',').map(x => x.trim()).filter(Boolean); String(o.palavras || '').split(',').map(x => x.trim()).filter(Boolean).forEach(p => { if (!at.some(a => sa(a) === sa(p))) at.push(p); }); alvo.dados.palavras = at.join(', '); }
        else if (o.op === 'set_texto' && alvo) alvo.dados.texto = o.texto;
        else if (o.op === 'add_no' && o.no && o.no.tipo) { const ref = FX.no(F, o.depois_de); const n = cria(o.no.tipo, o.no.dados, ref);
          if (ref) { const rot = ref.tipo === 'condicao' ? (o.rotulo === 'nao' ? 'nao' : 'sim') : undefined; const velha = F.ligacoes.find(l => l.de === ref.id && (l.rotulo || '') === (rot || ''));
            if (velha && !['acao', 'base'].includes(n.tipo) && n.tipo !== 'condicao') { F.ligacoes.push({ de: n.id, para: velha.para }); velha.para = n.id; } else F.ligacoes.push({ de: ref.id, para: n.id, ...(rot ? { rotulo: rot } : {}) }); } }
        else if (o.op === 'add_gatilho') { const e = F.nos.find(n => n.tipo === 'entrada'); const g = cria('gatilho', (o.no || {}).dados, e); if (e) F.ligacoes.push({ de: e.id, para: g.id }); if (o.leva_a && o.leva_a.tipo) { const d = cria(o.leva_a.tipo, o.leva_a.dados, g); F.ligacoes.push({ de: g.id, para: d.id }); } } }
      return novos; }
    async function salvar(publicar) {
      try { await post('fluxo', { frente: fr, fluxo: F, acao: publicar ? 'publicar' : 'salvar' }); sujo = false; R.atualizado = new Date().toISOString(); if (publicar) R.publicado_em = new Date().toISOString(); estado(); aviso(publicar ? 'Fluxo publicado.' : 'Rascunho salvo: já vale no Ensaio.', 'success'); }
      catch (e) { aviso(e.message || String(e), 'error'); } }
    async function ligar() {
      const on = !R.ligado; if (on && !confirm('Ligar o fluxo publicado nas conversas reais do ' + (fr === 'sdr' ? 'SDR' : 'CS') + '? As travas de segurança continuam valendo antes de tudo.')) return;
      try { await post('fluxo', { frente: fr, acao: on ? 'ligar' : 'desligar' }); R.ligado = on; tela(); aviso(on ? 'Fluxo ligado nas conversas reais.' : 'Fluxo desligado: o Rôni volta ao jeito de antes.', 'success'); } catch (e) { aviso(e.message || String(e), 'error'); } }
  };
})();

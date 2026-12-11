// Agentes no Kairos (08/12/2026).
// Mostra os papéis do Rôni que já existem no Órion 2027, por área, cada um com um interruptor só do Kairos (começa desligado),
// as pendências dos que forem ligados (só das áreas do Kairos) e a tela para criar um agente novo.
// Quem guarda e decide é o Órion 2027: o servidor do Kairos repassa cada chamada com o e-mail de quem está logado.
(() => {
  if (window.SEM_ACESSO) return;
  const S = { tab: 'areas', area: null, areaPend: '', busca: '', soLigados: false, filtroPend: '', passo: 0, rasc: null, dados: null };
  const COR = { 'Comercial': '#22b8d4', 'CS': '#2da66e', 'Marketing': '#6d5bd0', 'Operação': '#f08a3c', 'Financeiro': '#0b3c52', 'Departamento Pessoal': '#c2557a', 'Performance de Pessoas': '#d4a017', 'Sócios': '#104b66', 'Todas as áreas': '#7b8a95', 'Outros': '#7b8a95' };
  const ABAS = [['areas', 'Agentes das áreas'], ['pendencias', 'Pendências'], ['criar', 'Criar agente'], ['criados', 'Criados no Kairos']];
  const SIT = { aguardando: 'Aguardando os sócios', construcao: 'Aprovado, em construção', pronto: 'Pronto', recusado: 'Recusado' };
  const MODELOS = [
    { nome: 'Proposta sem abertura', area: 'Comercial', objetivo: 'Avisar quando uma proposta enviada ao lead passar 3 dias sem ser aberta, para o vendedor ligar antes que esfrie.', fontes: ['Propostas do Kairos', 'CRM do Kairos'], frequencia: 'Todo dia útil, 7h', gatilho: 'Proposta enviada há 3 dias ou mais e 0 aberturas', quem: 'Quem enviou a proposta' },
    { nome: 'Lead sem primeiro contato', area: 'Comercial', objetivo: 'Encontrar leads do formulário ou do SDR que estão há mais de 24 horas sem nenhum contato registrado no CRM.', fontes: ['Leads do formulário', 'CRM do Kairos', 'Atendimento e SDR (Rôni)'], frequencia: 'Todo dia útil, 7h e 13h', gatilho: 'Lead criado há mais de 24h sem atividade', quem: 'Dono do card no CRM' },
    { nome: 'Cliente sem milestone no mês', area: 'CS', objetivo: 'Listar os clientes ativos que chegaram na metade do mês sem nenhum milestone registrado, para o CS agendar o contato.', fontes: ['Milestones e rotina do CS', 'Faturamento dos clientes'], frequencia: 'Toda segunda, 7h', gatilho: 'Dia 15 do mês sem milestone', quem: 'CS responsável pelo cliente' },
    { nome: 'Conversa esperando o time', area: 'CS', objetivo: 'Avisar quando uma conversa que o Rôni passou para o time ficar mais de 2 horas sem resposta de uma pessoa.', fontes: ['Atendimento e SDR (Rôni)'], frequencia: 'Quando acontecer (em tempo real)', gatilho: 'Conversa com o time há mais de 2h sem resposta', quem: 'Fila do CS' },
  ];
  const vazioRasc = () => ({ nome: '', area: 'Comercial', objetivo: '', fontes: [], frequencia: '', gatilho: '', quem: '', regras: '' });
  S.rasc = vazioRasc();
  const el = s => document.querySelector(s);
  const aviso = (m, t) => (typeof toast === 'function' ? toast(m, t || 'info') : alert(m));

  async function api(path, opts = {}, de_novo = true) {
    const s = Store.settings(); const sess = Store.getSession();
    const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/${path}`, { ...opts, headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${sess?.access_token || ''}`, 'Content-Type': 'application/json' } });
    if (r.status === 401 && de_novo) { try { await Store.carregarPerfil(); } catch {} return api(path, opts, false); }
    if (r.status === 401) { location.href = 'login.html'; throw new Error('Sessão expirada'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || ('Erro ' + r.status)); return j;
  }
  const post = (p, b) => api(p, { method: 'POST', body: JSON.stringify(b || {}) });

  // "Onde resolver" vira link quando a tela é do Kairos
  const LINKS = [[/crm|negocia/i, 'crm.html', 'Abrir o CRM'], [/proposta/i, 'propostas.html', 'Abrir Propostas'], [/lead|formul/i, 'leads.html', 'Abrir Leads'], [/sdr/i, 'sdr.html', 'Abrir o SDR'],
    [/atendimento|conversa/i, 'atendimento.html', 'Abrir o Atendimento'], [/faturamento/i, 'cs-faturamento.html', 'Abrir Faturamento'], [/milestone/i, 'cs-milestones.html', 'Abrir Milestones'], [/rotina/i, 'cs-rotina.html', 'Abrir a Rotina do dia'], [/sa[ií]da|cancelamento/i, 'cs.html', 'Abrir Solicitações de saída']];
  const linkDe = onde => { const l = LINKS.find(x => x[0].test(onde || '')); return l ? `<a class="btn small primary" href="${l[1]}">${l[2]}</a>` : ''; };
  const diaTxt = d => d === 0 ? 'hoje' : d === 1 ? '1 dia' : d + ' dias';
  const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  async function carregar() {
    try { S.dados = await api('lista'); }
    catch (e) {
      el('#kpis').innerHTML = ''; el('#abas').innerHTML = '';
      el('#corpo').innerHTML = `<div class="card ag-vazio"><h2>Não deu para abrir os agentes</h2><p>${esc(e.message)}</p><button class="btn primary" id="denovo">Tentar de novo</button></div>`;
      el('#denovo').onclick = carregar; return;
    }
    tela();
  }

  function kpis() {
    const D = S.dados;
    const lig = D.agentes.filter(a => a.ligado).length;
    const cards = [
      ['areas', 'Agentes do Kairos', D.agentes.length, 'Comercial, CS e Marketing'],
      ['areas:nativos', 'Feitos para o Kairos', D.agentes.filter(a => a.nativo).length, 'Comercial, CS e Marketing'],
      ['areas:aproveitados', 'Aproveitados de outras áreas', D.agentes.filter(a => a.origem).length, 'já rodam no Órion 2027'],
      ['areas:ligados', 'Ligados aqui', lig, lig ? 'clique para ver só eles' : 'todos começam desligados'],
      ['pendencias', 'Pendências abertas', D.pendencias.length, D.pendencias.length ? 'dos agentes ligados' : 'ligue um agente para ver'],
      ['criados', 'Criados no Kairos', D.novos.length, D.novos.filter(n => n.situacao === 'aguardando').length + ' aguardando os sócios'],
    ];
    el('#kpis').innerHTML = cards.map(([alvo, t, n, s]) => `<button class="ag-kpi" data-alvo="${alvo}"><span>${t}</span><b data-n="${n}">0</b><small>${esc(s)}</small></button>`).join('');
    el('#kpis').querySelectorAll('b[data-n]').forEach(b => contar(b, +b.dataset.n));
    el('#kpis').querySelectorAll('[data-alvo]').forEach(b => b.onclick = () => {
      const [tab, f] = b.dataset.alvo.split(':'); S.tab = tab; S.soLigados = f === 'ligados'; S.aprov = f === 'aproveitados'; S.nativos = f === 'nativos'; tela();
    });
  }
  function contar(b, n) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !n) { b.textContent = n; return; }
    const t0 = performance.now(); const passo = t => { const p = Math.min(1, (t - t0) / 700); b.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(passo); }; requestAnimationFrame(passo);
  }

  function tela() {
    kpis();
    const D = S.dados;
    const n = { areas: D.agentes.length, pendencias: D.pendencias.length, criados: D.novos.length };
    el('#abas').innerHTML = ABAS.map(([id, t]) => `<button role="tab" aria-selected="${S.tab === id}" data-tab="${id}">${t}${n[id] != null ? `<span class="n">${n[id]}</span>` : ''}</button>`).join('');
    el('#abas').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; tela(); });
    ({ areas: telaAreas, pendencias: telaPend, criar: telaCriar, criados: telaCriados })[S.tab]();
  }

  // ---------- agentes das áreas ----------
  function telaAreas() {
    const D = S.dados; const q = norm(S.busca);
    const filtrar = a => (!q || norm(a.nome + ' ' + a.oque + ' ' + a.fonte + ' ' + a.area).includes(q)) && (!S.soLigados || a.ligado) && (!S.aprov || !!a.origem) && (!S.nativos || !!a.nativo);
    const vis = D.agentes.filter(filtrar);
    const areas = D.areas.filter(ar => vis.some(a => a.area === ar));
    const pendDe = id => D.pendencias.filter(p => p.agente === id).length;
    el('#corpo').innerHTML = `
      <div class="ag-bar">
        <input class="input" type="search" id="busca" placeholder="Buscar agente por nome, o que confere ou de onde lê" value="${esc(S.busca)}">
        <button class="ag-chip" id="f-nativos" aria-pressed="${!!S.nativos}">Só os feitos para o Kairos</button>
        <button class="ag-chip" id="f-aprov" aria-pressed="${!!S.aprov}">Só os aproveitados</button>
        <button class="ag-chip" id="f-lig" aria-pressed="${S.soLigados}">Só os ligados</button>
      </div>
      <div class="zcfold" id="pastas"></div>
      <div id="lista"></div>`;
    pastas(vis, areas, pendDe);
    desenhaLista(vis, pendDe);
    const b = el('#busca'); b.oninput = () => { S.busca = b.value; const pos = b.selectionStart; telaAreas(); const nb = el('#busca'); nb.focus(); nb.setSelectionRange(pos, pos); };
    el('#f-lig').onclick = () => { S.soLigados = !S.soLigados; telaAreas(); };
    el('#f-aprov').onclick = () => { S.aprov = !S.aprov; telaAreas(); };
    el('#f-nativos').onclick = () => { S.nativos = !S.nativos; telaAreas(); };
  }
  // pastas de vidro (componente do Órion 2027) com a arte na paleta do Kairos
  const ARTE = {
    'Comercial': { style: 'marble', colors: ['#051a24', '#0b3c52', '#22b8d4', '#0a2a3a', '#8fd6e6', '#e3f5f9'], scale: .7, warp: 3.3, angle: .7, gloss: .5, veins: .5 },
    'CS': { style: 'streak', colors: ['#e3f5f9', '#8fd6e6', '#1597b0', '#0b3c52', '#22b8d4', '#f2f4f6'], scale: .7, warp: 1.5, angle: -.6, gloss: .25 },
    'Marketing': { style: 'marble', colors: ['#06141c', '#104b66', '#0d7186', '#0b3c52', '#5cc9de', '#e3f5f9'], scale: .75, warp: 3.6, angle: 1.2, gloss: .5, veins: .55 },
  };
  function pastas(vis, areas, pendDe) {
    const fd = el('#pastas'); if (!fd || !window.zxGF) return;
    const larg = innerWidth <= 900 ? 236 : 260; const els = {};
    areas.forEach((ar, i) => {
      const ag = vis.filter(a => a.area === ar); const pd = ag.reduce((x, a) => x + pendDe(a.id), 0); const lig = ag.filter(a => a.ligado).length;
      const top = ag.slice().sort((x, y) => (y.ligado - x.ligado) || (pendDe(y.id) - pendDe(x.id))).slice(0, 4).reverse();
      const pasta = zxGF.pasta({ label: ar, meta: `${conta(ag.length, 'agente', 'agentes')} · ${lig} ${lig === 1 ? 'ligado' : 'ligados'}`, tone: 'light', art: ARTE[ar] || ARTE.CS, seed: 3 + i * 4, width: larg, delay: i * 90, open: S.area === ar,
        files: top.map(a => ({ name: a.nome, meta: pendDe(a.id) ? conta(pendDe(a.id), 'pendência', 'pendências') : (a.ligado ? 'ligado' : 'desligado'), alerta: !!pendDe(a.id), onSelect: () => ficha(a.id) })),
        key: { texto: pd ? String(pd) : '✓', classe: pd ? 'al' : 'ok', rotulo: pd ? `${pd} pendências em ${ar}: ver` : `nenhuma pendência em ${ar}`, onClick: () => { if (!pd) return; S.filtroPend = ''; S.tab = 'pendencias'; tela(); } },
        onToggle: v => { S.area = v ? ar : null; Object.entries(els).forEach(([k, e]) => e.gfAbre(k === S.area)); desenhaLista(vis, pendDe); } });
      els[ar] = pasta; fd.appendChild(pasta);
    });
  }
  function desenhaLista(vis, pendDe) {
    const D = S.dados;
    const lista = S.area ? vis.filter(a => a.area === S.area) : vis;
    el('#lista').innerHTML = !vis.length
      ? `<div class="card ag-vazio"><h2>Nenhum agente com esse filtro</h2><p>${S.soLigados ? 'Nenhum agente está ligado no Kairos ainda.' : 'Tente outra busca.'}</p><button class="btn primary" id="limpar">Mostrar todos</button> <button class="btn" id="ir-criar">Criar um agente</button></div>`
      : `${S.area ? `<h2 style="margin:4px 0 12px;display:flex;gap:10px;align-items:center">${esc(S.area)} <button class="ag-chip" id="f-area" aria-pressed="true">ver todas ×</button></h2>` : `<h2 style="margin:4px 0 12px">Todos os agentes <small class="muted" style="font-size:13px;font-weight:500">· clique numa pasta para abrir a área</small></h2>`}
         <div class="ag-lista">${lista.map((a, i) => itemHtml(a, pendDe(a.id), i)).join('')}</div>`;
    if (el('#limpar')) el('#limpar').onclick = () => { S.busca = ''; S.soLigados = false; S.aprov = false; S.nativos = false; S.area = null; telaAreas(); };
    if (el('#ir-criar')) el('#ir-criar').onclick = () => { S.tab = 'criar'; tela(); };
    if (el('#f-area')) el('#f-area').onclick = () => { S.area = null; telaAreas(); };
    ligarItens();
  }
  function itemHtml(a, pd, i) {
    const sw = a.ve_pendencias
      ? `<button class="ag-sw" role="switch" aria-checked="${a.ligado}" aria-label="Ligar ${esc(a.nome)} no Kairos" data-sw="${esc(a.id)}"></button>`
      : `<span class="ag-fora" title="As pendências deste agente são da área ${esc(a.area)} e ficam no Órion 2027">Fica no Órion</span>`;
    return `<article class="ag-item ${a.ligado ? 'ligado' : ''}" tabindex="0" data-ficha="${esc(a.id)}" style="animation-delay:${Math.min(i, 12) * 30}ms">
      <div class="topo"><h4>${esc(a.nome)}</h4>${sw}</div>
      <p>${esc(a.oque)}</p>
      <div class="tags">${a.nativo ? '<span class="nv">feito para o Kairos</span>' : ''}${a.origem ? `<span class="ok">aproveitado do ${esc(a.origem)}</span>` : ''}<span>${esc(a.quando || 'sem horário')}</span>${a.redige ? '<span>escreve textos</span>' : ''}${a.no_orion ? '<span class="ok">ativo no Órion 2027</span>' : '<span>desligado no Órion 2027</span>'}${pd ? `<span class="pd">${conta(pd, 'pendência', 'pendências')}</span>` : ''}</div>
    </article>`;
  }
  function ligarItens() {
    document.querySelectorAll('[data-sw]').forEach(b => b.onclick = async ev => {
      ev.stopPropagation(); const id = b.dataset.sw; const a = S.dados.agentes.find(x => x.id === id); const novo = !a.ligado;
      b.disabled = true; b.setAttribute('aria-checked', novo);
      try { const r = await post('ligar', { agente: id, ligado: novo }); aviso(novo ? (r && r.rodou ? `${a.nome} ligado e já conferiu: ${conta(r.rodou.achados, 'pendência', 'pendências')}.` : r && r.aviso ? r.aviso : `${a.nome} ligado. As pendências dele aparecem em Pendências.`) : `${a.nome} desligado.`, 'ok'); await carregar(); }
      catch (e) { b.setAttribute('aria-checked', !novo); b.disabled = false; aviso(e.message, 'error'); }
    });
    document.querySelectorAll('[data-ficha]').forEach(c => { const abrir = () => ficha(c.dataset.ficha); c.onclick = abrir; c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } }; });
  }
  function ficha(id) {
    const D = S.dados; const a = D.agentes.find(x => x.id === id); if (!a) return;
    const pend = D.pendencias.filter(p => p.agente === id);
    const dlg = openModal({ title: a.nome, wide: true, body: `<div class="ag-ficha"><dl>
        <dt>Área no Kairos</dt><dd>${esc(a.area)}${a.origem ? ` · aproveitado do ${esc(a.origem)}: já roda no Órion 2027 e aqui ajuda o ${esc(a.area)}` : ''}</dd>
        <dt>O que confere</dt><dd>${esc(a.oque)}</dd>
        <dt>De onde lê</dt><dd>${esc(a.fonte || '—')} (só leitura)</dd>
        <dt>Quando roda</dt><dd>${esc(a.quando || '—')}</dd>
        <dt>No Órion 2027</dt><dd>${a.nativo ? (a.ligado ? 'Ligado: roda no horário, cobra o dono depois de 3 dias e avisa os sócios depois de 7.' : 'Desligado. Ao ligar aqui, ele passa a rodar no Órion 2027 também.') : a.no_orion ? 'Ativo: trabalha para o dono da área lá.' : 'Desligado lá.'}</dd>
        <dt>No Kairos</dt><dd>${!a.ve_pendencias ? `É da área ${esc(a.area)}. As pendências dele ficam no Órion 2027 e não aparecem aqui.` : a.ligado ? `Ligado${a.por ? ' por ' + esc(a.por) : ''}. ${conta(pend.length, 'pendência aberta', 'pendências abertas')}.` : 'Desligado. Ligue para ver as pendências dele aqui.'}</dd>
      </dl></div>`,
      actions: [
        { label: 'Criar um parecido', cls: 'ghost', onClick: () => { S.rasc = { ...vazioRasc(), nome: a.nome + ' (Kairos)', area: D.areas.includes(a.area) ? a.area : 'Comercial', objetivo: a.oque }; S.passo = 0; S.tab = 'criar'; tela(); } },
        ...(pend.length ? [{ label: 'Ver as pendências', cls: 'ghost', onClick: () => { S.filtroPend = id; S.tab = 'pendencias'; tela(); } }] : []),
        ...(a.ligado && (a.nativo || a.no_orion) ? [{ label: 'Rodar agora', cls: 'ghost', onClick: async () => { try { const r = await post('rodar', { agente: id }); aviso(r.pulou ? r.msg : `Conferido: ${conta(r.achados, 'pendência', 'pendências')}, ${r.novos} nova(s), ${r.fechados} resolvida(s) na origem.`, 'ok'); await carregar(); } catch (e) { aviso(e.message, 'error'); return false; } } }] : []),
        ...(a.ve_pendencias ? [{ label: a.ligado ? 'Desligar no Kairos' : 'Ligar no Kairos', cls: 'primary', onClick: async () => { await post('ligar', { agente: id, ligado: !a.ligado }); aviso(a.ligado ? 'Desligado.' : 'Ligado.', 'ok'); await carregar(); } }] : []),
      ] });
    return dlg;
  }

  // ---------- pendências ----------
  function telaPend() {
    const D = S.dados; const nome = id => (D.agentes.find(a => a.id === id) || {}).nome || id;
    const lig = D.agentes.filter(a => a.ligado && a.ve_pendencias);
    if (!lig.length) {
      el('#corpo').innerHTML = `<div class="card ag-vazio"><h2>Nenhum agente ligado</h2><p>Todos começam desligados. Ligue um agente para as pendências dele aparecerem aqui.</p><button class="btn primary" id="ir">Escolher agentes</button></div>`;
      el('#ir').onclick = () => { S.tab = 'areas'; tela(); }; return;
    }
    const areaDe = id => (D.agentes.find(a => a.id === id) || {}).area;
    const ps = D.pendencias.filter(p => (!S.filtroPend || p.agente === S.filtroPend) && (!S.areaPend || areaDe(p.agente) === S.areaPend));
    el('#corpo').innerHTML = `
      <div class="zcfold" id="pastasP"></div>
      <div class="ag-bar"><button class="ag-chip" data-fp="" aria-pressed="${!S.filtroPend}">${S.areaPend ? 'Todos de ' + esc(S.areaPend) : 'Todos'}</button>${lig.filter(a => !S.areaPend || a.area === S.areaPend).map(a => { const n = D.pendencias.filter(p => p.agente === a.id).length; return `<button class="ag-chip" data-fp="${esc(a.id)}" aria-pressed="${S.filtroPend === a.id}">${esc(a.nome)} · ${n}</button>`; }).join('')}</div>
      ${ps.length ? `<div class="ag-pend">${ps.map((p, i) => `<div class="ag-p" style="animation-delay:${Math.min(i, 15) * 25}ms">
          <div class="d ${p.dias >= 7 ? 'velha' : ''}">${diaTxt(p.dias)}</div>
          <div><b>${esc(p.titulo)}</b><small>${esc(nome(p.agente))}${p.onde ? ' · resolver em: ' + esc(p.onde) : ''}</small>${p.detalhe ? `<p>${esc(p.detalhe)}</p>` : ''}</div>
          <div>${linkDe(p.onde) || `<button class="btn small ghost" data-fx="${esc(p.agente)}">Ver o agente</button>`}</div></div>`).join('')}</div>`
        : `<div class="card ag-vazio"><h2>Nada pendente</h2><p>${S.filtroPend ? 'Este agente não tem pendências abertas agora.' : 'Os agentes ligados não encontraram nada para resolver agora.'}</p><button class="btn" id="ver-ag">Ver os agentes</button></div>`}`;
    // pastas de vidro por área, como as pendências no Órion 2027
    const fp = el('#pastasP');
    if (fp && window.zxGF) {
      const larg = innerWidth <= 900 ? 236 : 260; const els = {};
      D.areas.filter(ar => lig.some(a => a.area === ar)).forEach((ar, i) => {
        const l = D.pendencias.filter(p => areaDe(p.agente) === ar); const top = l.slice(0, 4).reverse();
        const pasta = zxGF.pasta({ label: ar, meta: l.length ? conta(l.length, 'pendência', 'pendências') : 'tudo em dia', tone: 'light', art: ARTE[ar] || ARTE.CS, seed: 5 + i * 4, width: larg, delay: i * 90, open: S.areaPend === ar,
          files: top.map(p => ({ name: p.titulo.length > 30 ? p.titulo.slice(0, 29) + '…' : p.titulo, meta: p.dias ? 'há ' + p.dias + ' d' : 'hoje', alerta: p.dias > 7, onSelect: () => ficha(p.agente) })),
          key: { texto: l.length ? String(l.length) : '✓', classe: l.length ? 'al' : 'ok', rotulo: l.length ? `${l.length} pendências em ${ar}` : `nenhuma pendência em ${ar}`, onClick: () => { S.areaPend = ar; S.filtroPend = ''; telaPend(); } },
          onToggle: v => { S.areaPend = v ? ar : ''; S.filtroPend = ''; telaPend(); } });
        els[ar] = pasta; fp.appendChild(pasta);
      });
    }
    document.querySelectorAll('[data-fp]').forEach(b => b.onclick = () => { S.filtroPend = b.dataset.fp; telaPend(); });
    document.querySelectorAll('[data-fx]').forEach(b => b.onclick = () => ficha(b.dataset.fx));
    if (el('#ver-ag')) el('#ver-ag').onclick = () => { S.tab = 'areas'; tela(); };
  }

  // ---------- criar agente ----------
  const PASSOS = ['Nome e área', 'O que confere', 'De onde lê', 'Quando e para quem', 'Regras e revisão'];
  function prevHtml(R) {
    return `<aside class="ag-prev" aria-live="polite"><small style="color:var(--accent-soft);font-weight:700;letter-spacing:.06em;text-transform:uppercase">Prévia</small>
        <h3>${esc(R.nome || 'Agente sem nome')}</h3><span class="ag-sit aguardando" style="display:inline-block">Nasce desligado</span>
        <dl><dt>Área</dt><dd>${esc(R.area)}</dd><dt>Confere</dt><dd>${esc(R.objetivo || '—')}</dd><dt>Avisa quando</dt><dd>${esc(R.gatilho || '—')}</dd>
          <dt>Lê</dt><dd>${esc(R.fontes.join(', ') || '—')}</dd><dt>Roda</dt><dd>${esc(R.frequencia || '—')}</dd><dt>Para quem</dt><dd>${esc(R.quem || '—')}</dd>${R.regras ? `<dt>Regras</dt><dd>${esc(R.regras)}</dd>` : ''}</dl>
      </aside>`;
  }
  function telaCriar() {
    const D = S.dados; const R = S.rasc; const p = S.passo;
    const campo = {
      0: `<div class="ag-campo"><label for="c-nome">Nome do agente</label><small>Curto e claro, como uma função: "Proposta sem abertura".</small><input class="input" id="c-nome" maxlength="80" value="${esc(R.nome)}"></div>
          <div class="ag-campo"><label for="c-area">Área</label><select class="input" id="c-area">${D.areas.filter(a => a !== 'Outros').map(a => `<option ${a === R.area ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>`,
      1: `<div class="ag-campo"><label for="c-obj">O que ele deve conferir</label><small>Escreva como se explicasse para uma pessoa nova no time: o que olhar e por que isso importa.</small><textarea class="input" id="c-obj" maxlength="1200">${esc(R.objetivo)}</textarea></div>
          <div class="ag-campo"><label for="c-gat">Quando ele avisa</label><small>A condição que vira pendência. Ex.: "proposta enviada há 3 dias e 0 aberturas".</small><input class="input" id="c-gat" maxlength="600" value="${esc(R.gatilho)}"></div>`,
      2: `<div class="ag-campo"><label>De onde ele lê</label><small>Agentes só leem: nunca mudam número, cadastro ou estrutura dos sistemas.</small><div class="ag-fontes">${D.fontes.map(f => `<button class="ag-chip" data-fonte="${esc(f)}" aria-pressed="${R.fontes.includes(f)}">${esc(f)}</button>`).join('')}</div></div>`,
      3: `<div class="ag-campo"><label for="c-freq">Quando roda</label><select class="input" id="c-freq"><option value="">Escolha</option>${D.frequencias.map(f => `<option ${f === R.frequencia ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></div>
          <div class="ag-campo"><label for="c-quem">Quem recebe a pendência</label><small>Uma pessoa, um cargo ou uma regra: "dono do card no CRM".</small><input class="input" id="c-quem" maxlength="200" value="${esc(R.quem)}"></div>`,
      4: `<div class="ag-campo"><label for="c-reg">Regras e cuidados (opcional)</label><small>O que ele nunca deve fazer ou mostrar. Ex.: "não mostrar valores de contrato".</small><textarea class="input" id="c-reg" maxlength="1200">${esc(R.regras)}</textarea></div>
          <div class="card" style="background:var(--accent-50);border-color:var(--accent)"><b>O que acontece ao criar</b><p style="margin:6px 0 0;color:var(--text-2)">O agente nasce desligado e vai como pedido para os sócios no Órion 2027. Você acompanha a situação em <b>Criados no Kairos</b>: quando ele ficar pronto, você mesmo liga.</p></div>`,
    }[p];
    el('#corpo').innerHTML = `<div class="ag-criar"><div>
        <div class="ag-passos">${PASSOS.map((t, i) => `<button data-passo="${i}" class="${i === p ? 'at' : i < p ? 'feito' : ''}"><i>${i < p ? '✓' : i + 1}</i>${t}</button>`).join('')}</div>
        <div class="card">${campo}
          <div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;margin-top:6px">
            <div>${p ? '<button class="btn" id="voltar">Voltar</button>' : ''} <button class="btn ghost" id="limpar">Começar de novo</button></div>
            ${p < 4 ? '<button class="btn primary" id="seguir">Continuar</button>' : '<button class="btn primary" id="criar">Criar agente</button>'}
          </div></div>
        ${p === 0 ? `<h3 style="margin:18px 0 8px">Ou comece por um modelo</h3><div class="ag-modelos">${MODELOS.map((m, i) => `<button class="ag-modelo" data-modelo="${i}"><b>${esc(m.nome)}</b><span>${esc(m.area)} · ${esc(m.objetivo)}</span></button>`).join('')}</div>` : ''}
      </div>
      ${prevHtml(R)}</div>`;
    const ler = () => { const v = id => el(id) ? el(id).value : undefined;
      if (v('#c-nome') !== undefined) R.nome = v('#c-nome'); if (v('#c-area') !== undefined) R.area = v('#c-area'); if (v('#c-obj') !== undefined) R.objetivo = v('#c-obj'); if (v('#c-gat') !== undefined) R.gatilho = v('#c-gat');
      if (v('#c-freq') !== undefined) R.frequencia = v('#c-freq'); if (v('#c-quem') !== undefined) R.quem = v('#c-quem'); if (v('#c-reg') !== undefined) R.regras = v('#c-reg'); };
    const falta = i => i === 0 ? (R.nome.trim().length < 3 && 'Dê um nome ao agente.') : i === 1 ? (R.objetivo.trim().length < 20 && 'Explique em pelo menos uma frase o que ele confere.') : i === 2 ? (!R.fontes.length && 'Escolha pelo menos uma fonte.') : i === 3 ? (!R.frequencia && 'Escolha quando ele roda.') : false;
    const ir = i => { ler(); for (let k = 0; k < Math.min(i, 4); k++) { const f = falta(k); if (f && k >= S.passo) { aviso(f, 'error'); S.passo = k; return telaCriar(); } } S.passo = i; telaCriar(); };
    document.querySelectorAll('[data-passo]').forEach(b => b.onclick = () => ir(+b.dataset.passo));
    document.querySelectorAll('#corpo input,#corpo textarea,#corpo select').forEach(x => x.addEventListener('input', () => { ler(); const pv = el('.ag-prev'); if (pv) pv.outerHTML = prevHtml(R); }));
    document.querySelectorAll('[data-fonte]').forEach(b => b.onclick = () => { const f = b.dataset.fonte; R.fontes = R.fontes.includes(f) ? R.fontes.filter(x => x !== f) : [...R.fontes, f]; telaCriar(); });
    document.querySelectorAll('[data-modelo]').forEach(b => b.onclick = () => { S.rasc = { ...vazioRasc(), ...MODELOS[+b.dataset.modelo] }; S.passo = 1; telaCriar(); aviso('Modelo carregado: ajuste o que quiser.', 'info'); });
    if (el('#voltar')) el('#voltar').onclick = () => { ler(); S.passo = p - 1; telaCriar(); };
    el('#limpar').onclick = () => { S.rasc = vazioRasc(); S.passo = 0; telaCriar(); };
    if (el('#seguir')) el('#seguir').onclick = () => ir(p + 1);
    if (el('#criar')) el('#criar').onclick = async () => {
      ler(); for (let k = 0; k < 4; k++) { const f = falta(k); if (f) { aviso(f, 'error'); S.passo = k; return telaCriar(); } }
      const b = el('#criar'); b.disabled = true;
      try { await post('criar', R); aviso('Agente criado. Ele foi para os sócios e você acompanha em Criados no Kairos.', 'ok'); S.rasc = vazioRasc(); S.passo = 0; S.tab = 'criados'; await carregar(); }
      catch (e) { b.disabled = false; aviso(e.message, 'error'); }
    };
  }

  // ---------- criados no Kairos ----------
  function telaCriados() {
    const D = S.dados;
    if (!D.novos.length) {
      el('#corpo').innerHTML = `<div class="card ag-vazio"><h2>Nenhum agente criado ainda</h2><p>Descreva o que você gostaria que um agente conferisse por você. Ele vai para os sócios e, quando ficar pronto, você liga aqui.</p><button class="btn primary" id="ir">Criar o primeiro</button></div>`;
      el('#ir').onclick = () => { S.tab = 'criar'; tela(); }; return;
    }
    el('#corpo').innerHTML = `<div class="ag-lista">${D.novos.map((n, i) => `<article class="ag-item ${n.ligado ? 'ligado' : ''}" style="animation-delay:${i * 30}ms;cursor:default">
        <div class="topo"><h4>${esc(n.nome)}</h4>${n.situacao === 'pronto' ? `<button class="ag-sw" role="switch" aria-checked="${n.ligado}" aria-label="Ligar ${esc(n.nome)}" data-nsw="${n.id}"></button>` : `<span class="ag-sit ${n.situacao}">${SIT[n.situacao] || n.situacao}</span>`}</div>
        <p>${esc(n.objetivo)}</p>
        <div class="tags"><span>${esc(n.area)}</span>${(n.fontes || []).map(f => `<span>${esc(f)}</span>`).join('')}${n.frequencia ? `<span>${esc(n.frequencia)}</span>` : ''}</div>
        <small class="muted">Criado por ${esc(n.por)} em ${new Date(n.criado).toLocaleDateString('pt-BR')}</small>
        <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn small ghost" data-copia="${n.id}">Usar como base</button>${n.por === D.eu && n.situacao !== 'pronto' ? `<button class="btn small ghost danger" data-arq="${n.id}">Arquivar</button>` : ''}</div>
      </article>`).join('')}</div>
      <p class="muted" style="margin-top:6px">A situação muda quando os sócios respondem no Órion 2027. Só quem criou pode arquivar o rascunho.</p>`;
    document.querySelectorAll('[data-nsw]').forEach(b => b.onclick = async () => { const n = D.novos.find(x => String(x.id) === b.dataset.nsw); b.disabled = true;
      try { await post('ligar', { novo: n.id, ligado: !n.ligado }); aviso(n.ligado ? 'Desligado.' : 'Ligado.', 'ok'); await carregar(); } catch (e) { b.disabled = false; aviso(e.message, 'error'); } });
    document.querySelectorAll('[data-copia]').forEach(b => b.onclick = () => { const n = D.novos.find(x => String(x.id) === b.dataset.copia);
      S.rasc = { ...vazioRasc(), nome: n.nome + ' (cópia)', area: n.area, objetivo: n.objetivo, fontes: [...(n.fontes || [])], frequencia: n.frequencia || '', gatilho: n.gatilho || '', quem: n.quem || '', regras: n.regras || '' }; S.passo = 0; S.tab = 'criar'; tela(); });
    document.querySelectorAll('[data-arq]').forEach(b => b.onclick = () => openModal({ title: 'Arquivar este agente?', body: '<p>Ele sai da lista e o pedido aos sócios continua registrado no Órion 2027.</p>',
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Arquivar', cls: 'primary', onClick: async () => { await post('arquivar', { id: +b.dataset.arq }); aviso('Arquivado.', 'ok'); await carregar(); } }] }));
  }

  carregar();
})();

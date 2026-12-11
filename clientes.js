// Clientes do CS (08/12/2026), no molde do "Client Management Hub" da referência, na paleta do Kairos.
// Cada card: anel de contato (há quantos dias ninguém fala com o cliente), dados do contrato e botões de ação
// (e-mail, ligar, WhatsApp, registrar contato). À direita: contratos, origem dos clientes e o que pede ação hoje.
(() => {
  if (window.SEM_ACESSO) return;
  const S = { hub: '', filtro: '', busca: '', modelo: '' };
  const el = s => document.querySelector(s);
  let comercial = [], cs = [], contatos = [], ob = [], rotina = [];
  const hoje = dates.today();

  async function carregar() {
    const ler = t => Store.podeLer(t) ? Store.list(t).catch(() => []) : Promise.resolve([]);
    [comercial, cs, contatos, ob, rotina] = await Promise.all([ler('comercial'), ler('cs'), ler('cs_contatos'), ler('cs_onboarding'), ler('cs_rotina')]);
  }
  const saida = c => cs.find(s => norm(s.loja) === norm(c.nome_loja));
  const saiu = c => { const s = saida(c); return s && s.data_saida_prevista && s.data_saida_prevista <= hoje; };
  const emAP = c => { const s = saida(c); return s && !(s.data_saida_prevista && s.data_saida_prevista <= hoje); };
  const emOnb = c => { const o = ob.find(x => x.id === c.id); return o ? o.etapa !== 'Operação rodando' : !(c.data_entrada_real && c.data_entrada_real <= hoje); };
  // último contato: registro de contato ou marcação na Rotina do dia
  function ultimoContato(c) {
    const k = norm(c.nome_loja); let ult = null;
    contatos.forEach(x => { if (norm(x.cliente) === k && (!ult || x.em > ult)) ult = x.em; });
    rotina.forEach(r => Object.entries(r.contatos || {}).forEach(([kk, v]) => { if ((norm(kk) === k || norm(v.cliente) === k) && (!ult || r.data > ult.slice(0, 10))) ult = r.data + 'T' + (v.hora || '12:00') + ':00'; }));
    return ult;
  }
  const diasSem = c => { const u = ultimoContato(c); return u ? Math.max(0, dates.diffDays(u.slice(0, 10), hoje)) : null; };
  const FILTROS = { semcontato: ['Sem contato há 7+ dias', c => { const d = diasSem(c); return d === null || d >= 7; }], ap: ['Em aviso prévio', emAP], onb: ['Em onboarding', emOnb] };
  const info = c => ({ loja: c.nome_loja, nome_cliente: c.nome_cliente, email: c.email, telefone: c.telefone, hub: c.hub, id_comercial: c.id });

  function ativos() { return comercial.filter(c => !saiu(c)); }
  function visiveis() {
    return ativos().filter(c => (!S.hub || c.hub === S.hub) && (!S.modelo || String(c.modelo || '').toUpperCase() === S.modelo) && (!S.filtro || FILTROS[S.filtro][1](c))
      && (!S.busca || norm(c.nome_loja + ' ' + c.nome_cliente + ' ' + (c.espaco_ocupado || '')).includes(norm(S.busca))))
      .sort((a, b) => (diasSem(b) ?? 999) - (diasSem(a) ?? 999));
  }
  function anel(c, tam = 56) {
    const d = diasSem(c); const pct = d === null ? 0 : Math.max(0, 1 - d / 14); const cor = d === null || d >= 7 ? '#d03b3b' : d >= 4 ? '#f2a516' : '#1a9e5c';
    const r = (tam - 6) / 2, circ = 2 * Math.PI * r; const ini = String(c.nome_loja || c.nome_cliente || '?').split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
    return `<span class="cl-anel" style="width:${tam}px;height:${tam}px" title="${d === null ? 'Nenhum contato registrado' : 'Último contato há ' + d + ' dia(s)'}">
      <svg width="${tam}" height="${tam}" aria-hidden="true"><circle cx="${tam / 2}" cy="${tam / 2}" r="${r}" fill="none" stroke="#e3e8ec" stroke-width="3"/><circle cx="${tam / 2}" cy="${tam / 2}" r="${r}" fill="none" stroke="${cor}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - pct)}" transform="rotate(-90 ${tam / 2} ${tam / 2})" style="transition:stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)"/></svg>
      <span class="cl-ini">${esc(ini)}</span></span>`;
  }

  function tela() {
    const A = ativos(), L = visiveis();
    const porHub = Dash.countBy(A, c => c.hub || 'Sem hub');
    const modelos = [...new Set(A.map(c => String(c.modelo || '').toUpperCase()).filter(Boolean))].sort();
    el('#corpo').innerHTML = `<div class="cl">
      <section class="cl-main">
        <div class="cl-head"><h2>Clientes ativos <small class="muted">${L.length} de ${A.length}</small></h2>
          <div class="cl-ctrl"><input class="input" type="search" id="busca" placeholder="Buscar cliente, loja ou espaço" value="${esc(S.busca)}">
          ${Store.podeEditar('comercial') ? '<button class="btn small ghost" id="erp-lote" title="Ligar ao ERP as lojas sem código">Ligar ao ERP em lote</button>' : ''}
          <select class="input" id="modelo"><option value="">Todos os tipos de contrato</option>${modelos.map(m => `<option ${m === S.modelo ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div></div>
        <div class="cl-chips"><button class="ct-chip" data-hub="" aria-pressed="${!S.hub}">Todos os hubs</button>${HUBS.map(h => `<button class="ct-chip" data-hub="${esc(h)}" aria-pressed="${S.hub === h}">${esc(h)} (${porHub[h] || 0})</button>`).join('')}</div>
        <div class="cl-chips">${Object.entries(FILTROS).map(([k, [t, f]]) => `<button class="ct-chip" data-f="${k}" aria-pressed="${S.filtro === k}">${t} (${A.filter(f).length})</button>`).join('')}</div>
        ${L.length ? `<div class="cl-grid">${L.map((c, i) => { const d = diasSem(c); const st = emAP(c) ? ['Em A.P', 'warn'] : emOnb(c) ? ['Onboarding', 'lilac'] : ['Ativo', 'ok'];
          return `<article class="cl-card" data-i="${i}" tabindex="0" style="animation-delay:${Math.min(i, 16) * 25}ms">
            <span class="badge ${st[1]} cl-st">${st[0]}</span>
            ${anel(c)}
            <h3>${esc(c.nome_loja || '—')}</h3><p>${esc(c.nome_cliente || '')}${c.hub ? ' · ' + esc(c.hub) : ''}</p>
            <div class="cl-meta"><div><span>Tipo</span><b>${esc(String(c.modelo || '—').toUpperCase())}</b></div><div><span>Mensalidade</span><b>${c.mensalidade_fixa ? fmt.money(c.mensalidade_fixa) : '—'}</b></div><div><span>Último contato</span><b class="${d === null || d >= 7 ? 'rd' : ''}">${d === null ? 'nunca' : d === 0 ? 'hoje' : d + ' d'}</b></div></div>
            <div class="cl-acoes">${Dash.acoesHTML(info(c))}</div></article>`; }).join('')}</div>`
          : `<div class="card ag-vazio" style="text-align:center;padding:24px"><p>Nenhum cliente com esse filtro.</p><button class="btn" id="limpar">Limpar filtros</button></div>`}
      </section>
      <aside class="cl-lado" id="lado"></aside></div>`;
    lado(A);
    const b = el('#busca'); b.oninput = () => { S.busca = b.value; const p = b.selectionStart; tela(); const nb = el('#busca'); nb.focus(); nb.setSelectionRange(p, p); };
    el('#modelo').onchange = e => { S.modelo = e.target.value; tela(); };
    $$('[data-hub]').forEach(x => x.onclick = () => { S.hub = x.dataset.hub; tela(); });
    $$('[data-f]').forEach(x => x.onclick = () => { S.filtro = S.filtro === x.dataset.f ? '' : x.dataset.f; tela(); });
    if (el('#erp-lote')) el('#erp-lote').onclick = () => Dash.ligarErpLote(() => location.reload());
    if (el('#limpar')) el('#limpar').onclick = () => { Object.assign(S, { hub: '', filtro: '', busca: '', modelo: '' }); tela(); };
    $$('.cl-card').forEach(card => { const c = L[+card.dataset.i]; const abrir = () => Dash.cliente(c);
      card.onclick = e => { if (e.target.closest('.dk-cta')) return; abrir(); }; card.onkeydown = e => { if (e.key === 'Enter' && !e.target.closest('.dk-cta')) abrir(); };
      Dash.ligarAcoes(card, info(c), async () => { await carregar(); tela(); }); });
  }

  function lado(A) {
    const nAP = A.filter(emAP).length, nOk = A.length - nAP; const pOk = A.length ? nOk / A.length * 100 : 100;
    const orig = Dash.countBy(A, c => c.origem_venda || 'Não informada'); const tot = A.length || 1; const ords = Object.keys(orig).sort((a, b) => orig[b] - orig[a]);
    const cores = ['#22b8d4', '#6d5bd0', '#f08a3c', '#2da66e', '#7b8a95'];
    const menor = ords.length > 1 ? ords[ords.length - 1] : null;
    const semContato = A.filter(FILTROS.semcontato[1]), onbParado = A.filter(c => { if (!emOnb(c)) return false; const o = ob.find(x => x.id === c.id); const d = (o && o.desde) || c.data_entrada_contrato; return d && d <= dates.addDays(hoje, -15); });
    const apSemReuniao = cs.filter(s => !(s.data_saida_prevista && s.data_saida_prevista <= hoje) && (s.reuniao_ap || 'Pendente') === 'Pendente');
    el('#lado').innerHTML = `
      <div class="cl-w"><div class="cl-wh"><h3>Contratos</h3><a href="cs.html" class="cl-seta" aria-label="Ver solicitações de saída">›</a></div>
        <button class="cl-barra" id="b-contratos" title="Ver quem está em aviso prévio"><span style="width:${pOk}%" class="ok"></span><span style="width:${100 - pOk}%" class="ap"></span></button>
        <div class="cl-nums"><div><b>${nOk}</b><span>ativos</span></div><div style="text-align:right"><b>${nAP}</b><span>em aviso prévio</span></div></div></div>
      <div class="cl-w"><div class="cl-wh"><h3>Origem dos clientes</h3><a href="dashboard-comercial.html" class="cl-seta" aria-label="Ver no Dashboard Comercial">›</a></div>
        <div class="cl-seg">${ords.map((o, i) => `<button style="width:${orig[o] / tot * 100}%;background:${cores[i % cores.length]}" data-o="${esc(o)}" title="${esc(o)}: ${orig[o]}"></button>`).join('')}</div>
        <div class="cl-leg">${ords.map((o, i) => `<button data-o="${esc(o)}"><i style="background:${cores[i % cores.length]}"></i><b>${orig[o]}</b> ${esc(o)}</button>`).join('')}</div>
        ${menor ? `<p class="cl-ins">Menos clientes vêm de <b>${esc(menor)}</b>. Vale combinar com o Marketing uma ação para esse canal.</p>` : ''}</div>
      <div class="cl-w"><div class="cl-wh"><h3>O que pede ação hoje</h3></div>
        <button class="cl-acao" data-ir="semcontato"><b>${semContato.length}</b><span>clientes sem contato há 7 dias ou mais</span></button>
        <button class="cl-acao" data-ir="ap"><b>${apSemReuniao.length}</b><span>em aviso prévio sem reunião de A.P</span></button>
        <button class="cl-acao" data-ir="onb"><b>${onbParado.length}</b><span>onboarding parado há mais de 15 dias</span></button>
        <a class="cl-acao" href="central.html"><b>→</b><span>Central de atendimento (conversas do Rôni)</span></a></div>`;
    el('#b-contratos').onclick = () => { S.filtro = 'ap'; tela(); };
    $$('[data-o]', el('#lado')).forEach(b => b.onclick = () => Dash.lista('Origem: ' + b.dataset.o, A.filter(c => (c.origem_venda || 'Não informada') === b.dataset.o)));
    $$('[data-ir]', el('#lado')).forEach(b => b.onclick = () => { const k = b.dataset.ir; if (k === 'ap') { location.href = 'cs.html'; return; } if (k === 'onb') { location.href = 'onboarding.html'; return; } S.filtro = k; tela(); el('.cl-main').scrollIntoView({ behavior: 'smooth' }); });
  }

  carregar().then(tela).catch(e => { el('#corpo').innerHTML = `<div class="card"><p class="muted">${esc(e.message)}</p></div>`; });
})();

// Propostas comerciais (tabela 'propostas', área Comercial).
// Cada proposta nasce de um modelo (Dark Store ou Cozinha) e vira uma lista de slides que pode ser editada à vontade:
// ocultar, mover, duplicar, excluir, adicionar slides da biblioteca e mudar textos e valores dos slides editáveis.
// Proposta: { id, cliente, modelo: 'cd' | 'cozinha', status, negocio_id, negocio_nome, slides: [...], criado_por, criado_em, atualizado_por }
(() => {
  if (window.SEM_ACESSO) return;
  const T = 'propostas';
  const S = PropSlides;
  const canEdit = Store.podeEditar(T);
  const eu = (() => { const p = Store.perfil(); return p.nome || (Store.getSession()?.email || '').split('@')[0] || 'Equipe Órion'; })();
  const STATUS = ['Rascunho', 'Enviada', 'Aceita', 'Recusada'];
  const badgeStatus = s => `<span class="badge ${s === 'Aceita' ? 'ok' : s === 'Recusada' ? 'down' : s === 'Enviada' ? 'lilac' : 'neutral'}">${esc(s || 'Rascunho')}</span>`;
  const main = $('#conteudo');
  let propostas = [], negocios = [], p = null, sel = 0;
  let vistas = {};
  // chamadas próprias do servidor do Kairos (link público e contagem de aberturas)
  async function chamar(rota) {
    const base = (Store.settings().supabaseUrl || '').replace(/\/$/, ''), ses = Store.getSession();
    const r = await fetch(`${base}/rest/v1/${rota}`, { headers: { authorization: 'Bearer ' + (ses?.access_token || ses?.token || '') } });
    if (!r.ok) throw new Error('sem resposta'); return r.json();
  }
  const vistaTxt = id => { const v = vistas[id]; return v && v.n ? `Aberta ${v.n}× · última ${fmt.dateTime(v.ultima)}` : ''; };

  // ---------- dados ----------
  async function carregar() {
    try { propostas = await Store.list(T); }
    catch (e) { toast('Erro ao carregar as propostas: ' + e.message, 'error'); propostas = []; }
    try { negocios = Store.podeLer('crm') ? await Store.list('crm') : []; } catch { negocios = []; }
    vistas = await chamar('proposta/vistas').catch(() => ({}));
  }
  const nomeNegocio = d => d.titulo || d.empresa?.nome || 'Negociação sem nome';
  const opcoesNegocio = atual => `<option value="">— nenhuma —</option>${negocios
    .slice().sort((a, b) => nomeNegocio(a).localeCompare(nomeNegocio(b), 'pt-BR'))
    .map(d => `<option value="${esc(d.id)}" ${d.id === atual ? 'selected' : ''}>${esc(nomeNegocio(d))}${d.etapa ? ' · ' + esc(d.etapa) : ''}</option>`).join('')}`;

  // dados do vendedor no slide de contato: os últimos usados por esta pessoa neste navegador
  function vendedorPadrao() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem('gh_prop_vendedor')); } catch {}
    return v || { nome: eu, cargo: 'Comercial Órion', telefone: '', foto: /^arthur/i.test(eu) ? 'arthur' : '' };
  }
  const guardarVendedor = s => { try { localStorage.setItem('gh_prop_vendedor', JSON.stringify({ nome: s.nome, cargo: s.cargo, telefone: s.telefone, foto: s.foto })); } catch {} };

  // ---------- salvar (automático) ----------
  let timer = null, salvando = Promise.resolve();
  const marcaSalvo = t => { const el = $('#salvo'); if (el) el.textContent = t; };
  function agendarSalvar() {
    if (!canEdit || !p) return;
    marcaSalvo('Alterações não salvas…');
    clearTimeout(timer);
    timer = setTimeout(salvar, 900);
  }
  function salvar() {
    clearTimeout(timer); timer = null;
    const rec = { ...p, atualizado_por: eu };
    marcaSalvo('Salvando…');
    salvando = salvando.then(() => Store.save(T, rec)).then(r => {
      const i = propostas.findIndex(x => x.id === r.id);
      if (i >= 0) propostas[i] = r; else propostas.unshift(r);
      if (!timer) marcaSalvo('Salvo ✓');
    }).catch(e => { marcaSalvo('Não salvou'); toast('Erro ao salvar: ' + e.message, 'error'); });
    return salvando;
  }
  window.addEventListener('beforeunload', e => { if (timer) { salvar(); e.preventDefault(); e.returnValue = ''; } });

  // ---------- navegação ----------
  function ir(id, push = true) {
    if (timer) salvar();
    if (push) history.pushState({}, '', id ? `propostas.html?id=${encodeURIComponent(id)}` : 'propostas.html');
    rota();
  }
  window.addEventListener('popstate', () => rota());
  function rota() {
    const id = new URLSearchParams(location.search).get('id');
    fecharApresentacao();
    const achada = id && propostas.find(x => x.id === id);
    if (achada) { p = JSON.parse(JSON.stringify(achada)); sel = 0; editor();
      if (new URLSearchParams(location.search).get('enviar') === '1' && canEdit) { history.replaceState({}, '', 'propostas.html?id=' + encodeURIComponent(id)); setTimeout(enviarAoLead, 200); } }
    else { p = null; if (id) toast('Proposta não encontrada.', 'error'); lista(); }
    window.scrollTo(0, 0);
  }

  // ---------- lista ----------
  function lista() {
    $('#editando')?.remove();
    main.innerHTML = `
      <header class="page-head">
        <div><h1>Propostas</h1><p>Monte a proposta a partir do modelo Dark Store ou Cozinha, personalize e baixe em PDF.</p></div>
        <div class="spacer"></div>
        ${canEdit ? '<button class="btn primary" id="nova">+ Nova proposta</button>' : '<span class="badge neutral">Somente visualização</span>'}
      </header>
      <div class="toolbar">
        <input type="search" class="input search" id="busca" placeholder="Buscar cliente…">
        <select class="input filter" id="f-status"><option value="">Status: todos</option>${STATUS.map(s => `<option>${s}</option>`).join('')}</select>
        <select class="input filter" id="f-modelo"><option value="">Modelo: todos</option>${Object.entries(S.MODELOS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
        <div class="spacer"></div><span class="muted small" id="resumo"></span>
      </div>
      <div class="card table-card"><div class="table-wrap" id="tabela"></div></div>`;
    $('#nova')?.addEventListener('click', () => nova());
    ['#busca', '#f-status', '#f-modelo'].forEach(s => $(s).addEventListener('input', tabela));
    tabela();
  }
  function tabela() {
    const q = norm($('#busca').value), st = $('#f-status').value, mo = $('#f-modelo').value;
    const l = propostas.filter(x => (!st || (x.status || 'Rascunho') === st) && (!mo || x.modelo === mo)
      && (!q || norm([x.cliente, x.negocio_nome, x.criado_por].join(' ')).includes(q)))
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
    $('#resumo').textContent = `${propostas.length} proposta${propostas.length === 1 ? '' : 's'}`;
    $('#tabela').innerHTML = l.length ? `<table class="data"><thead><tr><th>Cliente</th><th>Modelo</th><th>Status</th><th>Negociação no CRM</th><th>Criada por</th><th>Atualizada</th><th></th></tr></thead><tbody>
      ${l.map(x => `<tr data-id="${esc(x.id)}" style="cursor:pointer">
        <td><b>${esc(x.cliente || 'Sem nome')}</b></td><td>${esc(S.MODELOS[x.modelo] || '—')}</td><td>${x.padrao && x.padrao.ativo ? '<span class="badge lilac" title="O Rôni SDR usa esta proposta quando o lead pergunta preço">Padrão do Rôni</span> ' : ''}${badgeStatus(x.status)}${x.link && !x.link.revogado ? `<div class="muted small">${esc(vistaTxt(x.id) || 'Link enviado, ainda não aberta')}</div>` : ''}</td>
        <td>${esc(x.negocio_nome || '—')}</td><td>${esc(x.criado_por || '—')}</td><td>${esc(fmt.dateTime(x.updated_at))}</td>
        <td style="white-space:nowrap">${canEdit ? `<button class="link-btn" data-dup="${esc(x.id)}">Duplicar</button> · <button class="link-btn" data-del="${esc(x.id)}">Excluir</button>` : ''}</td>
      </tr>`).join('')}</tbody></table>`
      : `<div class="empty">${propostas.length ? 'Nenhuma proposta com esses filtros.' : 'Nenhuma proposta ainda. Clique em “+ Nova proposta”.'}</div>`;
    $$('#tabela tr[data-id]').forEach(tr => tr.addEventListener('click', e => { if (!e.target.closest('button')) ir(tr.dataset.id); }));
    $$('#tabela [data-dup]').forEach(b => b.addEventListener('click', () => duplicar(b.dataset.dup)));
    $$('#tabela [data-del]').forEach(b => b.addEventListener('click', () => excluir(b.dataset.del)));
  }

  function nova(negId = '') {
    openModal({
      title: 'Nova proposta', wide: true,
      body: `<form class="form-grid" novalidate>
        <label class="field"><span>Cliente (nome que aparece na capa) *</span><input class="input" name="cliente" required placeholder="Ex.: Raro Doce"></label>
        <label class="field"><span>Negociação no CRM (opcional)</span><select class="input" name="negocio">${opcoesNegocio(typeof negId === 'string' ? negId : '')}</select></label>
        <div class="field wide"><span>Modelo</span><div class="pp-modelos">
          ${[['cd', 'cd-11'], ['cozinha', 'cz-11']].map(([k, ref], i) => `<label class="pp-modelo"><input type="radio" name="modelo" value="${k}" ${i ? '' : 'checked'}>
            ${S.moldura({ tipo: 'fixo', ref })}<b>${esc(S.MODELOS[k])}</b></label>`).join('')}</div>
          <span class="muted small">Depois de criada, você pode mudar qualquer slide, valor ou texto.</span></div>
      </form>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Criar proposta', cls: 'primary', onClick: async dlg => {
        const f = $('form', dlg), cliente = f.cliente.value.trim();
        if (!cliente) { f.cliente.focus(); toast('Escreva o nome do cliente.', 'error'); return false; }
        const neg = negocios.find(d => d.id === f.negocio.value);
        const modelo = f.modelo.value;
        const slides = S.modelo(modelo, vendedorPadrao());
        slides.filter(s => s.tipo === 'capa').forEach(s => { s.cliente = cliente; });
        const rec = { id: Store.uid(), cliente, modelo, status: 'Rascunho', negocio_id: neg?.id || '', negocio_nome: neg ? nomeNegocio(neg) : '',
          slides, criado_por: eu, criado_em: new Date().toISOString(), atualizado_por: eu };
        const r = await Store.save(T, rec);
        propostas.unshift(r);
        ir(r.id);
      } }],
    });
    $('dialog[open] select[name=negocio]').addEventListener('change', e => {
      const neg = negocios.find(d => d.id === e.target.value), c = $('dialog[open] input[name=cliente]');
      if (neg && !c.value.trim()) c.value = neg.empresa?.nome || nomeNegocio(neg);
    });
    if (typeof negId === 'string' && negId) $('dialog[open] select[name=negocio]').dispatchEvent(new Event('change'));
    S.ajustar($('dialog[open]'));
  }

  async function duplicar(id) {
    const o = propostas.find(x => x.id === id); if (!o) return;
    const rec = { ...JSON.parse(JSON.stringify(o)), id: Store.uid(), cliente: (o.cliente || '') + ' (cópia)', status: 'Rascunho',
      criado_por: eu, criado_em: new Date().toISOString(), atualizado_por: eu };
    delete rec.updated_at;
    rec.slides.forEach(s => { s.uid = Store.uid(); });
    try { const r = await Store.save(T, rec); propostas.unshift(r); toast('Proposta duplicada.'); ir(r.id); }
    catch (e) { toast('Erro ao duplicar: ' + e.message, 'error'); }
  }
  function excluir(id) {
    const o = propostas.find(x => x.id === id); if (!o) return;
    openModal({
      title: 'Excluir proposta', body: `<p>Excluir a proposta de <b>${esc(o.cliente || 'sem nome')}</b>? Isso não pode ser desfeito.</p>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Excluir', cls: 'danger', onClick: async () => {
        await Store.remove(T, id);
        propostas = propostas.filter(x => x.id !== id);
        if (p?.id === id) ir(null); else tabela();
        toast('Proposta excluída.');
      } }],
    });
  }

  // ---------- editor ----------
  function editor() {
    // marca a página como "em edição" para a atualização automática do sistema não recarregar no meio
    if (!$('#editando')) document.body.insertAdjacentHTML('beforeend', '<div id="editando" class="drawer open" style="display:none"></div>');
    const ro = canEdit ? '' : 'disabled';
    main.innerHTML = `
      <header class="page-head">
        <div><button class="link-btn" id="voltar">← Propostas</button><h1 id="titulo">${esc(p.cliente || 'Proposta')}</h1>
          <p>${esc(S.MODELOS[p.modelo] || '')} · criada por ${esc(p.criado_por || '—')} em ${esc(fmt.date(p.criado_em))}</p></div>
        <div class="spacer"></div>
        <span class="pp-salvo" id="salvo">${canEdit ? 'Salvo ✓' : 'Somente visualização'}</span>
        ${canEdit ? '<button class="btn" id="enviar-lead">Enviar ao lead</button>' : ''}
        <button class="btn primary" id="apresentar">Apresentar / Baixar PDF</button>
      </header>
      <div class="card" style="padding:14px 16px;margin-bottom:16px"><div class="form-grid">
        <label class="field"><span>Cliente</span><input class="input" id="p-cliente" value="${esc(p.cliente || '')}" ${ro}></label>
        <label class="field"><span>Status</span><select class="input" id="p-status" ${ro}>${STATUS.map(s => `<option ${s === (p.status || 'Rascunho') ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="field"><span>Negociação no CRM</span><select class="input" id="p-negocio" ${ro}>${opcoesNegocio(p.negocio_id)}</select></label>
      </div>
      ${canEdit ? `<div class="pp-padrao" style="margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--accent-50,#e3f5f9);display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <label class="check" style="margin:0"><input type="checkbox" id="p-padrao" ${p.padrao && p.padrao.ativo ? 'checked' : ''}> <b>Proposta padrão do Rôni SDR</b></label>
        <span class="muted small" style="flex:1;min-width:260px">${p.padrao && p.padrao.ativo ? `Quando um lead perguntar preço${p.modelo ? ' (' + esc(S.MODELOS[p.modelo] || '') + ')' : ''}, o Rôni prepara uma mensagem com o link desta proposta. Sai como rascunho: alguém do time aprova antes. Link válido até ${esc(fmt.date(p.link && p.link.validade))}.` : 'Use só com preço de tabela, sem nome de cliente. O Rôni manda como rascunho, para alguém do time aprovar antes.'}</span></div>` : ''}
    </div>
      <div class="pp-editor">
        <div class="card pp-lista" id="lista"></div>
        <div class="pp-palco"><div id="palco"></div><div class="card pp-form" id="form"></div></div>
      </div>`;
    $('#voltar').addEventListener('click', () => ir(null));
    $('#apresentar').addEventListener('click', apresentar);
    $('#enviar-lead')?.addEventListener('click', enviarAoLead);
    $('#p-cliente').addEventListener('input', e => {
      const antes = p.cliente; p.cliente = e.target.value;
      p.slides.filter(s => s.tipo === 'capa' && (s.cliente || '') === (antes || '')).forEach(s => { s.cliente = p.cliente; });
      $('#titulo').textContent = p.cliente || 'Proposta';
      desenharLista(); desenharPalco(); if (p.slides[sel]?.tipo === 'capa') formulario();
      agendarSalvar();
    });
    $('#p-status').addEventListener('change', e => { p.status = e.target.value; agendarSalvar(); });
    $('#p-padrao')?.addEventListener('change', e => {
      if (e.target.checked) {
        if (!p.link || p.link.revogado || new Date(p.link.validade) < new Date(Date.now() + 300 * 864e5)) p.link = { token: novoToken(), criado_em: new Date().toISOString(), por: eu, validade: new Date(Date.now() + 365 * 864e5).toISOString() };
        p.padrao = { ativo: true, url: linkDe(), modelo: p.modelo || '', desde: new Date().toISOString(), por: eu };
        if (!/padr/i.test(p.cliente || '')) toast('Dica: dê um nome como "Proposta padrão Loja para Delivery" e deixe sem nome de cliente.', 'info');
      } else if (p.padrao) p.padrao = { ...p.padrao, ativo: false };
      salvar(); editor();
    });
    $('#p-negocio').addEventListener('change', e => {
      const neg = negocios.find(d => d.id === e.target.value);
      p.negocio_id = neg?.id || ''; p.negocio_nome = neg ? nomeNegocio(neg) : ''; agendarSalvar();
    });
    desenharLista(); desenharPalco(); formulario();
  }

  function desenharLista() {
    const n = p.slides.length;
    $('#lista').innerHTML = p.slides.map((s, i) => `<div class="pp-item ${i === sel ? 'sel' : ''} ${s.on === false ? 'off' : ''}" data-i="${i}">
        <div class="pp-num">${i + 1}</div>
        <div>${S.moldura(s)}<div class="pp-nome">${esc(S.nome(s))}</div>
          ${canEdit ? `<div class="pp-acoes">
            <button data-a="on" title="${s.on === false ? 'Mostrar na proposta' : 'Ocultar da proposta'}">${s.on === false ? '◌' : '👁'}</button>
            <button data-a="up" title="Mover para cima" ${i ? '' : 'disabled'}>↑</button>
            <button data-a="down" title="Mover para baixo" ${i < n - 1 ? '' : 'disabled'}>↓</button>
            <button data-a="dup" title="Duplicar">⧉</button>
            <button data-a="del" title="Excluir slide">🗑</button></div>` : ''}</div>
      </div>`).join('') + (canEdit ? '<button class="btn small" id="add-slide" style="margin:6px">+ Adicionar slide</button>' : '');
    S.ajustar($('#lista'));
    $$('#lista .pp-item').forEach(el => el.addEventListener('click', e => {
      const i = +el.dataset.i, a = e.target.closest('button[data-a]')?.dataset.a;
      if (a) return acaoSlide(a, i);
      sel = i; desenharLista(); desenharPalco(); formulario();
    }));
    $('#add-slide')?.addEventListener('click', biblioteca);
  }
  function acaoSlide(a, i) {
    const l = p.slides;
    if (a === 'on') l[i].on = l[i].on === false;
    if (a === 'up' && i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; sel = i - 1; }
    if (a === 'down' && i < l.length - 1) { [l[i + 1], l[i]] = [l[i], l[i + 1]]; sel = i + 1; }
    if (a === 'dup') { l.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(l[i])), uid: Store.uid() }); sel = i + 1; }
    if (a === 'del') {
      if (l.length === 1) return toast('A proposta precisa de pelo menos um slide.', 'error');
      l.splice(i, 1); sel = Math.min(sel, l.length - 1);
    }
    desenharLista(); desenharPalco(); formulario(); agendarSalvar();
  }
  function biblioteca() {
    const bt = (s, label) => `<button type="button" data-s='${esc(JSON.stringify(s))}'>${S.moldura(s)}<span>${esc(label)}</span></button>`;
    const vend = vendedorPadrao();
    const dlg = openModal({
      title: 'Adicionar slide', wide: true,
      body: `<p class="muted small" style="margin-top:0">Entra logo depois do slide selecionado (nº ${sel + 1}).</p><div class="pp-biblio">
        <h4>Slides editáveis</h4>
        ${Object.keys(S.TIPOS).map(t => bt({ tipo: t, ...S.NOVO[t](), ...(t === 'contato' ? vend : {}), ...(t === 'capa' ? { cliente: p.cliente } : {}) }, S.TIPOS[t])).join('')}
        ${S.GRUPOS_FIXOS.map(([g, refs]) => `<h4>${esc(g)}</h4>${refs.map(ref => bt({ tipo: 'fixo', ref }, S.FIXOS[ref])).join('')}`).join('')}
      </div>`,
      actions: [{ label: 'Fechar', cls: 'ghost' }],
    });
    S.ajustar(dlg);
    $$('.pp-biblio button', dlg).forEach(b => b.addEventListener('click', () => {
      const s = { ...JSON.parse(b.dataset.s), uid: Store.uid(), on: true };
      p.slides.splice(sel + 1, 0, s); sel += 1;
      dlg.close(); desenharLista(); desenharPalco(); formulario(); agendarSalvar();
      $('#lista .pp-item.sel')?.scrollIntoView({ block: 'nearest' });
    }));
  }

  function desenharPalco() {
    const s = p.slides[sel];
    $('#palco').innerHTML = s ? S.moldura(s) : '';
    S.ajustar($('#palco'));
  }
  // atualiza a prévia grande e a miniatura do slide atual (sem redesenhar o formulário, para não perder o foco)
  function atualizar() {
    desenharPalco();
    const mini = $(`#lista .pp-item[data-i="${sel}"] .ps-frame`);
    if (mini) { mini.outerHTML = S.moldura(p.slides[sel]); S.ajustar($('#lista')); }
    agendarSalvar();
  }

  // ---------- formulário do slide selecionado ----------
  const ro = () => canEdit ? '' : 'disabled';
  const campo = (rot, k, v, o = {}) => `<label class="field ${o.wide ? 'wide' : ''}"><span>${esc(rot)}</span>${o.area
    ? `<textarea class="input" rows="${o.area}" data-k="${k}" ${ro()} placeholder="${esc(o.ph || '')}">${esc(v || '')}</textarea>`
    : o.opcoes ? `<select class="input" data-k="${k}" ${ro()}>${Object.entries(o.opcoes).map(([a, b]) => `<option value="${esc(a)}" ${a === (v || '') ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`
    : `<input class="input" data-k="${k}" value="${esc(v || '')}" ${ro()} placeholder="${esc(o.ph || '')}">`}</label>`;
  const subBloco = (lista, nomeItem, i, conteudo) => `<div class="pp-sub"><div class="pp-sub-head">${esc(nomeItem)} ${i + 1}<span class="spacer"></span>
    ${canEdit ? `<button type="button" class="link-btn" data-sub="up" data-l="${lista}" data-i="${i}" ${i ? '' : 'disabled'}>↑</button>
    <button type="button" class="link-btn" data-sub="down" data-l="${lista}" data-i="${i}">↓</button>
    <button type="button" class="link-btn" data-sub="dup" data-l="${lista}" data-i="${i}">Duplicar</button>
    <button type="button" class="link-btn" data-sub="rm" data-l="${lista}" data-i="${i}">Remover</button>` : ''}</div>${conteudo}</div>`;
  const dicaTexto = '<span class="muted small">Use **negrito** e ==destaque verde==. Enter quebra a linha.</span>';

  const FORM = {
    fixo: () => `<p class="muted" style="margin:0">Slide fixo do modelo. Você pode ocultar (👁), mover, duplicar ou excluir na lista ao lado.
      Para escrever algo diferente, adicione um slide de <b>Texto livre</b> ou <b>Imagem</b>.</p>`,
    capa: s => `<div class="form-grid">${campo('Nome do cliente na capa', 'cliente', s.cliente)}${campo('Linha de baixo', 'linha2', s.linha2, { ph: 'Ex.: Proposta comercial · novembro de 2026' })}</div>
      <span class="muted small">Deixe o nome vazio para usar a capa sem o nome do cliente.</span>`,
    investimento: s => `<div class="form-grid">${campo('Fundo', 'fundo', s.fundo, { opcoes: { escuro: 'Escuro', claro: 'Claro' } })}${campo('Título', 'titulo', s.titulo)}${campo('Observação embaixo (opcional)', 'obs', s.obs, { area: 2, wide: true })}</div>
      ${(s.cards || []).map((c, i) => subBloco('cards', 'Opção', i, `${campo('Topo', `cards.${i}.topo`, c.topo, { ph: '¼, 1m², 15.9m²' })}${campo('Abaixo do topo', `cards.${i}.sub`, c.sub, { ph: 'opcional' })}
        ${campo('Preço', `cards.${i}.preco`, c.preco)}${campo('Rótulo da taxa', `cards.${i}.taxa_label`, c.taxa_label)}${campo('Taxa', `cards.${i}.taxa`, c.taxa)}${campo('Embaixo do cartão', `cards.${i}.rodape`, c.rodape, { ph: 'opcional' })}`)).join('')}
      ${canEdit ? '<button type="button" class="btn small" data-add="cards" style="margin-top:10px">+ Opção de preço</button>' : ''}`,
    condicao: s => `<div class="form-grid">${campo('Título', 'titulo', s.titulo)}${campo('Observação embaixo (opcional)', 'obs', s.obs, { area: 2, wide: true })}</div>
      ${(s.cards || []).map((c, i) => subBloco('cards', 'Condição', i, `${campo('Topo', `cards.${i}.topo`, c.topo)}${campo('De (riscado)', `cards.${i}.de`, c.de, { ph: 'vazio = não mostra' })}
        ${campo('Por', `cards.${i}.por`, c.por)}${campo('Rótulo da taxa', `cards.${i}.taxa_label`, c.taxa_label)}${campo('Taxa', `cards.${i}.taxa`, c.taxa)}${campo('Observação no cartão', `cards.${i}.obs`, c.obs, { ph: 'Ex.: válido até 30/11' })}`)).join('')}
      ${canEdit ? '<button type="button" class="btn small" data-add="cards" style="margin-top:10px">+ Condição</button>' : ''}`,
    adicionais: s => `<div class="form-grid">${campo('Título', 'titulo', s.titulo, { wide: true })}</div>
      ${(s.itens || []).map((c, i) => subBloco('itens', 'Item', i, `${campo('Ícone', `itens.${i}.icone`, c.icone, { opcoes: S.ICONES })}${campo('Nome', `itens.${i}.nome`, c.nome)}
        ${campo('Valor', `itens.${i}.valor`, c.valor)}${campo('Abaixo do valor', `itens.${i}.unidade`, c.unidade)}${campo('Detalhe', `itens.${i}.obs`, c.obs, { ph: 'opcional' })}`)).join('')}
      ${canEdit ? '<button type="button" class="btn small" data-add="itens" style="margin-top:10px">+ Item</button>' : ''}`,
    contato: s => `<div class="form-grid">${campo('Nome', 'nome', s.nome)}${campo('Cargo', 'cargo', s.cargo)}${campo('Telefone / WhatsApp', 'telefone', s.telefone, { ph: '(31) 9 0000-0000' })}
      <div class="field"><span>Foto</span><div class="pp-foto-campo">${s.foto ? `<img src="${esc(s.foto === 'arthur' ? S.A + 'foto-arthur.jpg' : s.foto)}" alt="">` : ''}
        ${canEdit ? `<button type="button" class="btn small" data-foto="enviar">Enviar foto</button>
        <button type="button" class="btn small ghost" data-foto="arthur">Foto do Arthur</button>
        ${s.foto ? '<button type="button" class="btn small ghost" data-foto="">Sem foto</button>' : ''}` : ''}</div></div>
      ${campo('Frase de baixo', 'frase', s.frase, { area: 2, wide: true })}</div>
      <span class="muted small">Seus dados ficam guardados para as próximas propostas que você criar.</span>`,
    texto: s => `<div class="form-grid">${campo('Fundo', 'fundo', s.fundo, { opcoes: { escuro: 'Escuro', claro: 'Claro' } })}${campo('Título', 'titulo', s.titulo)}
      ${campo('Texto', 'texto', s.texto, { area: 6, wide: true })}</div>${dicaTexto}`,
    imagem: s => `<div class="form-grid">${campo('Fundo', 'fundo', s.fundo, { opcoes: { escuro: 'Escuro', claro: 'Claro' } })}
      ${campo('Ajuste', 'ajuste', s.ajuste, { opcoes: { conter: 'Imagem inteira, com fundo', cobrir: 'Ocupar o slide todo' } })}${campo('Título (opcional)', 'titulo', s.titulo)}
      <div class="field"><span>Imagem</span>${canEdit ? '<button type="button" class="btn small" data-img>Escolher imagem…</button>' : ''}</div></div>
      <span class="muted small">Prints de mapa, fotos do espaço, cardápio, gráficos… JPG ou PNG.</span>`,
  };

  function formulario() {
    const s = p.slides[sel];
    if (!s) { $('#form').innerHTML = ''; return; }
    const f = $('#form').cloneNode(false);   // elemento novo a cada vez: não acumula eventos
    $('#form').replaceWith(f);
    f.innerHTML = `<h3>${sel + 1}. ${esc(S.nome(s))}${s.on === false ? ' <span class="badge neutral">oculto</span>' : ''}</h3>${(FORM[s.tipo] || FORM.fixo)(s)}`;
    f.addEventListener('input', e => {
      const k = e.target.dataset.k; if (!k) return;
      definir(s, k, e.target.value);
      if (s.tipo === 'contato') guardarVendedor(s);
      atualizar();
    });
    $$('[data-add]', f).forEach(b => b.addEventListener('click', () => {
      const l = s[b.dataset.add] || (s[b.dataset.add] = []);
      l.push(JSON.parse(JSON.stringify(l[l.length - 1] || S.NOVO[s.tipo]()[b.dataset.add][0])));
      formulario(); atualizar();
    }));
    $$('[data-sub]', f).forEach(b => b.addEventListener('click', () => {
      const l = s[b.dataset.l], i = +b.dataset.i, a = b.dataset.sub;
      if (a === 'rm') { if (l.length === 1) return toast('Deixe pelo menos um. Para tirar o slide, use 🗑 na lista.', 'error'); l.splice(i, 1); }
      if (a === 'dup') l.splice(i + 1, 0, JSON.parse(JSON.stringify(l[i])));
      if (a === 'up' && i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]];
      if (a === 'down' && i < l.length - 1) [l[i + 1], l[i]] = [l[i], l[i + 1]];
      formulario(); atualizar();
    }));
    $$('[data-foto]', f).forEach(b => b.addEventListener('click', async () => {
      if (b.dataset.foto === 'enviar') {
        const file = await escolherArquivo(); if (!file) return;
        try { s.foto = await reduzir(file, 320, true); } catch (e) { return toast(e.message, 'error'); }
      } else s.foto = b.dataset.foto;
      guardarVendedor(s); formulario(); atualizar();
    }));
    $('[data-img]', f)?.addEventListener('click', async () => {
      const file = await escolherArquivo(); if (!file) return;
      try { s.src = await reduzir(file, 1600); } catch (e) { return toast(e.message, 'error'); }
      formulario(); atualizar();
    });
  }
  function definir(obj, caminho, v) {
    const k = caminho.split('.');
    let o = obj;
    k.slice(0, -1).forEach(x => { o = o[x]; });
    o[k[k.length - 1]] = v;
  }

  // ---------- imagens: reduzidas no navegador e guardadas dentro da proposta ----------
  function escolherArquivo() {
    return new Promise(res => {
      const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
      i.addEventListener('change', () => res(i.files[0] || null));
      i.click();
    });
  }
  async function reduzir(file, largura, quadrado = false) {
    if (!/^image\//.test(file.type)) throw new Error('Escolha um arquivo de imagem (JPG ou PNG).');
    let bmp;
    try { bmp = await createImageBitmap(file); }
    catch { throw new Error('Não consegui abrir essa imagem. Se for foto do iPhone (HEIC), salve como JPG antes.'); }
    let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
    if (quadrado) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
    const k = Math.min(1, largura / sw);
    const c = document.createElement('canvas');
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const png = file.type === 'image/png' && !quadrado && c.width * c.height < 700000;
    return c.toDataURL(png ? 'image/png' : 'image/jpeg', .84);
  }

  // ---------- apresentação e PDF ----------
  function apresentar() {
    const visiveis = p.slides.filter(s => s.on !== false);
    const ap = $('#apresentacao');
    ap.innerHTML = `<div class="ap-barra"><b>${esc(p.cliente || 'Proposta')}</b><span class="muted small" style="color:#bbb">${visiveis.length} slides</span>
        <span class="spacer"></span><span class="small" style="color:#bbb">No PDF, escolha “Salvar como PDF” como destino.</span>
        <button class="btn primary" id="ap-pdf">Baixar PDF</button><button class="btn ghost" id="ap-fechar" style="color:#fff">Fechar</button></div>
      <div class="ap-slides">${visiveis.map(s => S.moldura(s)).join('')}</div>`;
    document.body.classList.add('apresentando');
    S.ajustar(ap);
    $('#ap-fechar').addEventListener('click', fecharApresentacao);
    $('#ap-pdf').addEventListener('click', pdf);
  }
  function fecharApresentacao() {
    document.body.classList.remove('apresentando');
    $('#apresentacao').innerHTML = '';
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('apresentando')) fecharApresentacao(); });
  async function pdf() {
    const b = $('#ap-pdf'); b.disabled = true; b.textContent = 'Preparando…';
    try {
      await Promise.all($$('#apresentacao img').map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
      await document.fonts?.ready;
      const titulo = document.title;
      document.title = `Proposta Órion - ${p.cliente || 'cliente'}`;
      window.print();
      setTimeout(() => { document.title = titulo; }, 1000);
    } finally { b.disabled = false; b.textContent = 'Baixar PDF'; }
  }


  // ---------- enviar ao lead ----------
  // Gera um link que o lead abre sem login (vale 30 dias, pode ser cancelado) e abre o WhatsApp ou o e-mail já com a mensagem pronta.
  const novoToken = () => { const b = new Uint8Array(24); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const linkDe = () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}proposta.html?t=${p.link.token}`;
  function enviarAoLead() {
    if (!p.cliente) { toast('Escreva o nome do cliente antes de enviar.', 'error'); return; }
    if (!p.link || p.link.revogado || new Date(p.link.validade) < new Date()) {
      p.link = { token: novoToken(), criado_em: new Date().toISOString(), por: eu, validade: new Date(Date.now() + 30 * 864e5).toISOString() };
      salvar();
    }
    const neg = negocios.find(d => d.id === p.negocio_id);
    const ct = (neg?.contatos || []).find(c => c && (c.telefone || c.email)) || {};
    const dig = String(ct.telefone || '').replace(/\D/g, '');
    const zap = dig.length >= 10 ? (dig.length <= 11 ? '55' + dig : dig) : '';
    const primeiro = String(ct.nome || '').trim().split(/\s+/)[0];
    const msg = `Olá${primeiro ? ', ' + primeiro : ''}! Aqui é ${eu.split(' ')[0]}, da Órion.\nSegue a sua proposta: ${linkDe()}\nEla fica disponível até ${fmt.date(p.link.validade)}. Qualquer dúvida, é só me chamar.`;
    const v = vistas[p.id];
    openModal({
      title: 'Enviar proposta ao lead', wide: true,
      body: `<div class="form-grid">
        <label class="field wide"><span>Link da proposta (o lead abre sem login)</span><input class="input" id="el-link" readonly value="${esc(linkDe())}"></label>
        <label class="field wide"><span>Mensagem (pode editar)</span><textarea class="input" id="el-msg" rows="5">${esc(msg)}</textarea></label>
        <div class="field wide"><span class="muted small">${neg ? `Contato do card: ${esc(ct.nome || 'sem nome')}${zap ? '' : ' · sem telefone no card'}${ct.email ? '' : ' · sem e-mail no card'}` : 'Ligue a proposta a uma negociação do CRM para puxar o telefone e o e-mail do contato.'}
          <br>Válido até ${esc(fmt.date(p.link.validade))} · ${v && v.n ? `aberta ${v.n}×, última em ${esc(fmt.dateTime(v.ultima))}` : 'ainda não aberta pelo lead'}</span></div>
        <div class="field wide" style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn primary" id="el-zap">Abrir no WhatsApp</button>
          <button type="button" class="btn" id="el-google">Enviar pelo meu e-mail</button>
          <button type="button" class="btn ghost" id="el-mail">Abrir no programa de e-mail</button>
          <button type="button" class="btn" id="el-copiar">Copiar mensagem</button>
          <a class="btn ghost" href="${esc(linkDe())}&previa=1" target="_blank" rel="noopener">Ver como o lead vê</a>
          <span class="spacer" style="flex:1"></span>
          <button type="button" class="btn ghost" id="el-cancelar" style="color:#b3261e">Cancelar o link</button>
        </div></div>`,
      actions: [{ label: 'Fechar', cls: 'ghost' }],
    });
    const dlg = $('dialog[open]'), texto = () => $('#el-msg', dlg).value;
    const marcar = como => {
      if ((p.status || 'Rascunho') === 'Rascunho') { p.status = 'Enviada'; const st = $('#p-status'); if (st) st.value = 'Enviada'; }
      (p.envios = p.envios || []).push({ em: new Date().toISOString(), por: eu, como });
      salvar();
      // o envio também fica no card do CRM, como tarefa concluída
      if (neg && Store.podeEditar('crm')) {
        const t = { id: Store.uid(), tipo: /whats/i.test(como) ? 'WhatsApp' : /mail/i.test(como) ? 'E-mail' : 'Outro', titulo: 'Proposta enviada (' + como + ')', data: new Date().toISOString().slice(0, 10), hora: new Date().toTimeString().slice(0, 5),
          responsavel: eu, concluida: true, concluida_em: new Date().toISOString(), concluida_por: eu, criada_em: new Date().toISOString(), criada_por: eu };
        neg.tarefas = [...(neg.tarefas || []), t]; Store.save('crm', neg).catch(() => {});
      }
    };
    async function apiAg(rota, opts = {}) {
      const s = Store.settings(), se = Store.getSession();
      const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/${rota}`, { ...opts, headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}`, 'Content-Type': 'application/json' } });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || ('Erro ' + r.status)); return j;
    }
    $('#el-zap', dlg).addEventListener('click', () => { marcar('WhatsApp'); window.open(`https://wa.me/${zap}?text=${encodeURIComponent(texto())}`, '_blank', 'noopener'); });
    $('#el-google', dlg).addEventListener('click', async () => {
      const para = String(ct.email || '').trim();
      if (!para) { toast('O card do CRM está sem e-mail do contato. Inclua o e-mail no card e tente de novo.', 'error'); return; }
      let st = null; try { st = await apiAg('emailstatus'); } catch {}
      if (!st || !st.conectado) { toast('Conecte o seu Google uma vez no Órion 2027 (Eu › Conexões › Conectar Google) para enviar pelo seu e-mail.', 'error'); if (st && st.orion_url) window.open(st.orion_url + '/#eu/visao', '_blank', 'noopener'); return; }
      const b = $('#el-google', dlg); b.disabled = true; b.textContent = 'Enviando…';
      try { await apiAg('emailenviar', { method: 'POST', body: JSON.stringify({ para, assunto: 'Proposta Órion - ' + p.cliente, corpo: texto(), ref: 'proposta:' + p.id }) });
        marcar('E-mail (Google)'); toast('Proposta enviada para ' + para + '.', 'ok'); b.textContent = 'Enviada ✓'; }
      catch (e) { toast('Não enviou: ' + e.message, 'error'); b.disabled = false; b.textContent = 'Enviar pelo meu e-mail'; }
    });
    $('#el-mail', dlg).addEventListener('click', () => { marcar('E-mail'); location.href = `mailto:${String(ct.email || '').replace(/[^\w.@+-]/g, '')}?subject=${encodeURIComponent('Proposta Órion - ' + p.cliente)}&body=${encodeURIComponent(texto())}`; });
    $('#el-copiar', dlg).addEventListener('click', async () => { try { await navigator.clipboard.writeText(texto()); marcar('Mensagem copiada'); toast('Mensagem copiada.'); } catch { $('#el-msg', dlg).select(); toast('Selecione e copie a mensagem.', 'error'); } });
    $('#el-cancelar', dlg).addEventListener('click', () => { p.link.revogado = new Date().toISOString(); salvar(); dlg.close(); toast('Link cancelado. Quem abrir verá que a proposta não está mais disponível.'); });
  }

  // ---------- início ----------
  main.innerHTML = '<p class="muted" style="padding:20px">Carregando propostas…</p>';
  carregar().then(() => { rota(); const n = new URLSearchParams(location.search).get('novo'); if (n && canEdit) { history.replaceState({}, '', 'propostas.html'); nova(n); } });
})();

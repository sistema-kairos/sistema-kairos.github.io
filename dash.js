// Helpers dos dashboards (Chart.js + filtros + KPIs).
const Dash = (() => {
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const charts = {};

  const HUB_COLORS = () => Object.fromEntries(HUBS.map((h, i) => [h, css(`--series-${(i % 4) + 1}`)]));

  if (window.Chart) { Chart.defaults.font.family = "'Poppins', system-ui, sans-serif"; Chart.defaults.font.size = 12; }

  function bar(id, { labels, datasets, horizontal = false, money = false, stacked = false, suffix = '', afterLabel = null, onClick = null }) {
    charts[id]?.destroy();
    const ctx = document.getElementById(id);
    const tick = v => money ? fmt.moneyShort(v) : fmt.num(v) + suffix;
    const single = datasets.length === 1;
    charts[id] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: datasets.map(d => ({
          backgroundColor: d.color || css('--chart-brand'),
          borderRadius: 6,
          borderSkipped: 'start',
          borderColor: css('--surface'),
          borderWidth: stacked ? { top: 2 } : 0,
          maxBarThickness: 36,
          ...d,
        })),
      },
      options: {
        indexAxis: horizontal ? 'y' : 'x',
        maintainAspectRatio: false,
        animation: { duration: 900, easing: 'easeOutQuart' },
        onClick: onClick ? (ev, els) => { if (els && els.length) onClick(els[0].index, els[0].datasetIndex); } : undefined,
        onHover: onClick ? (ev, els) => { ev.native.target.style.cursor = els && els.length ? 'pointer' : 'default'; } : undefined,
        interaction: { mode: single ? 'nearest' : 'index', intersect: false, axis: horizontal ? 'y' : 'x' },
        plugins: {
          legend: { display: !single, position: 'bottom', labels: { color: css('--text-2'), boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2 } },
          tooltip: {
            backgroundColor: css('--surface'), titleColor: css('--text'), bodyColor: css('--text-2'),
            borderColor: css('--border'), borderWidth: 1, padding: 10,
            callbacks: {
              label: c => `${single ? '' : c.dataset.label + ': '}${money ? fmt.money(c.parsed[horizontal ? 'x' : 'y']) : fmt.num(c.parsed[horizontal ? 'x' : 'y']) + suffix}`,
              ...(afterLabel ? { afterLabel: c => afterLabel(c.parsed[horizontal ? 'x' : 'y'], c) } : {}),
            },
          },
        },
        scales: {
          [horizontal ? 'y' : 'x']: { stacked, grid: { display: false }, border: { color: css('--axis') }, ticks: { color: css('--muted') } },
          [horizontal ? 'x' : 'y']: {
            stacked, beginAtZero: true, border: { display: false }, grid: { color: css('--grid') },
            ticks: { color: css('--muted'), callback: tick, precision: money ? undefined : 0 },
          },
        },
      },
    });
    // a fonte Poppins pode terminar de carregar depois do gráfico: redesenha para os rótulos não ficarem cortados
    const opcoes = arguments[1];
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (charts[id] && charts[id].canvas.isConnected) bar(id, opcoes); });
  }

  // Filtro de período: retorna {from, to} em AAAA-MM
  function periodRange(value, allMonths) {
    const to = dates.today().slice(0, 7);
    const back = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (n - 1)); return dates.toISO(d).slice(0, 7); };
    switch (value) {
      case 'mes': return { from: to, to };
      case '3': return { from: back(3), to };
      case '6': return { from: back(6), to };
      case '12': return { from: back(12), to };
      case 'ano': return { from: `${to.slice(0, 4)}-01`, to };
      default: {
        const valid = allMonths.filter(Boolean).sort();
        return valid.length ? { from: valid[0], to: valid[valid.length - 1] > to ? valid[valid.length - 1] : to } : { from: to, to };
      }
    }
  }

  function filtersHTML() {
    return `
      <select class="input" id="f-hub"><option value="">Todos os hubs</option>${HUBS.map(h => `<option>${esc(h)}</option>`).join('')}</select>
      <select class="input" id="f-periodo">
        <option value="mes">Mês atual</option><option value="3">Últimos 3 meses</option>
        <option value="6">Últimos 6 meses</option><option value="12" selected>Últimos 12 meses</option>
        <option value="ano">Este ano</option><option value="tudo">Todo o período</option>
      </select>
      <span class="spacer"></span>
      <span class="muted small" id="f-info"></span>`;
  }

  function kpis(el, items) {
    $(el).innerHTML = items.map(k => `
      <div class="card kpi ${k.cls || ''}"><div class="label">${esc(k.label)}</div>
      <div class="value">${k.value}</div>${k.sub ? `<div class="sub">${k.sub}</div>` : ''}</div>`).join('');
  }

  const sum = (arr, k) => arr.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const avg = (arr, k) => { const v = arr.map(r => r[k]).filter(x => !isBlank(x)).map(Number); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const countBy = (arr, fn) => arr.reduce((m, r) => { const k = fn(r); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
  const sumBy = (arr, fn, key) => arr.reduce((m, r) => { const k = fn(r); if (k) m[k] = (m[k] || 0) + (Number(r[key]) || 0); return m; }, {});

  function onThemeChange(cb) { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', cb); }


  // ---------- 08/12: dashboards no padrão do Órion 2027 (paleta do Kairos): tudo clicável até o cliente ----------
  // período com os meses um a um, para escolher um mês específico
  function periodoHTML(id = 'f-periodo', padrao = '12') {
    const hoje = new Date(); const meses = [];
    for (let i = 0; i < 18; i++) { const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1); meses.push(dates.toISO(d).slice(0, 7)); }
    return `<select class="input" id="${id}">
        <option value="mes">Mês atual</option><option value="3">Últimos 3 meses</option><option value="6">Últimos 6 meses</option>
        <option value="12" ${padrao === '12' ? 'selected' : ''}>Últimos 12 meses</option><option value="ano">Este ano</option><option value="tudo">Todo o período</option>
        <optgroup label="Um mês">${meses.map(m => `<option value="m:${m}">${fmt.month(m)}</option>`).join('')}</optgroup></select>`;
  }
  function range(value, allMonths) { if (String(value).startsWith('m:')) { const m = value.slice(2); return { from: m, to: m }; } return periodRange(value, allMonths); }
  function contagem(el, alvo, texto) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !isFinite(alvo)) { el.innerHTML = texto; return; }
    const t0 = performance.now(); const dur = 800;
    const passo = t => { const p = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - p, 3);
      el.textContent = texto.replace(/[\d.,]+/, m => { const casas = (m.split(',')[1] || '').length; return (alvo * e).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }); });
      if (p < 1) requestAnimationFrame(passo); else el.innerHTML = texto; };
    requestAnimationFrame(passo);
  }
  // KPIs em vidro: cada um pode abrir a lista de clientes por trás do número
  // ícones de linha (estilo do Orion CRM antigo), para os KPIs compactos
  const sv = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const ICONES = { pessoas: sv('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'), alvo: sv('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>'), subir: sv('<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>'),
    raio: sv('<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>'), dinheiro: sv('<line x1="12" x2="12" y1="2" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'), clique: sv('<path d="m9 9 5 12 1.8-5.2L21 14Z"/><path d="M7.2 2.2 8 5.1M5.1 8l-2.9-.8M14 4.1 12 6M6 12l-1.9 2"/>'),
    olho: sv('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'), coracao: sv('<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>'),
    relogio: sv('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'), camera: sv('<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".5"/>'), grafico: sv('<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>'),
    check: sv('<path d="M20 6 9 17l-5-5"/>'), mensagem: sv('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>') };
  function kpis2(el, items) {
    const box = typeof el === 'string' ? $(el) : el;
    box.innerHTML = items.map((k, i) => `<button type="button" class="dk ${k.cls || ''}" data-k="${i}" ${k.abre ? '' : 'disabled'} style="animation-delay:${i * 60}ms">
      <span class="dk-l">${k.icone ? `<i class="dk-ic" aria-hidden="true">${ICONES[k.icone] || ''}</i>` : ''}${esc(k.label)}</span><b class="dk-v" data-alvo="${k.alvo ?? ''}">${k.value}</b>${k.sub ? `<span class="dk-s">${k.sub}</span>` : ''}${k.abre ? '<span class="dk-go" aria-hidden="true">→</span>' : ''}</button>`).join('');
    $$('.dk', box).forEach(b => { const k = items[+b.dataset.k]; const v = $('.dk-v', b); if (k.alvo != null) contagem(v, Number(k.alvo), k.value); if (k.abre) b.onclick = k.abre; });
  }
  // lista de clientes por trás de um número ou de uma barra; cada linha abre o card do cliente
  function lista(titulo, linhas, { colunas, subtitulo = '', aoAbrir = null, verTxt = 'ver cliente →' } = {}) {
    const cols = colunas || [['Loja', r => esc(r.loja || r.nome_loja || '—')], ['Cliente', r => esc(r.nome_cliente || '—')], ['Hub', r => esc(r.hub || '—')]];
    const dlg = openModal({ title: titulo, wide: true, body: `${subtitulo ? `<p class="muted" style="margin-top:0">${subtitulo}</p>` : ''}
      ${linhas.length ? `<div class="table-wrap"><table class="data dk-tab"><thead><tr>${cols.map(c => `<th class="${c[2] || ''}">${esc(c[0])}</th>`).join('')}<th></th></tr></thead>
      <tbody>${linhas.map((r, i) => `<tr data-i="${i}" tabindex="0">${cols.map(c => `<td class="${c[2] || ''}">${c[1](r)}</td>`).join('')}<td class="num"><span class="dk-ver">${verTxt}</span></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="empty">Nada por aqui com esse filtro.</p>'}`, actions: [{ label: 'Fechar', cls: 'ghost' }] });
    $$('tbody tr', dlg).forEach(tr => { const abrir = () => { dlg.close(); (aoAbrir || cliente)(linhas[+tr.dataset.i]); }; tr.onclick = abrir; tr.onkeydown = e => { if (e.key === 'Enter') abrir(); }; });
  }
  // card do cliente: junta o cadastro do Comercial, a solicitação de saída do CS e o card do CRM, com caminho para cada um
  let _base = null;
  async function bases() {
    if (_base) return _base;
    const pega = t => Store.list(t).catch(() => []);
    const [comercial, cs, crm] = await Promise.all([pega('comercial'), pega('cs'), pega('crm')]);
    return (_base = { comercial, cs, crm });
  }
  async function cliente(r) {
    const B = await bases(); const loja = norm(r.loja || r.nome_loja || ''); const nome = norm(r.nome_cliente || '');
    const com = B.comercial.filter(c => norm(c.nome_loja) === loja || (nome && norm(c.nome_cliente) === nome));
    const cs = B.cs.filter(c => norm(c.loja) === loja);
    const crm = B.crm.filter(d => { const t = norm(((d.empresa && d.empresa.nome) || '') + ' ' + (d.titulo || '')); return loja && t.includes(loja); });
    const c = com[0] || {}; const s = cs[0] || null;
    const hoje = dates.today(); const emAP = s && (!s.data_saida_prevista || s.data_saida_prevista > hoje);
    const sit = s ? (emAP ? ['Em aviso prévio', 'warn'] : ['Saiu', 'down']) : ['Ativo', 'ok'];
    const linha = (l, v) => v ? `<dt>${l}</dt><dd>${v}</dd>` : '';
    const info = { loja: r.loja || r.nome_loja || c.nome_loja, nome_cliente: c.nome_cliente || r.nome_cliente, email: c.email || r.email, telefone: c.telefone || r.telefone, hub: c.hub || r.hub, id_comercial: com[0] && com[0].id };
    const hist = await contatosDe(info.loja);
    const dlg = openModal({ title: r.loja || r.nome_loja || c.nome_loja || 'Cliente', wide: true, body: `${acoesHTML(info)}<div class="dk-card">
      <div class="dk-card-top"><span class="badge ${sit[1]}">${sit[0]}</span><span class="muted">${esc(c.nome_cliente || r.nome_cliente || '')}${(c.hub || r.hub) ? ' · ' + esc(c.hub || r.hub) : ''}${(c.modelo || r.modelo) ? ' · ' + esc(c.modelo || r.modelo) : ''}</span></div>
      <dl>${linha('Mensalidade fixa', c.mensalidade_fixa != null ? fmt.money(c.mensalidade_fixa) : '')}${linha('Taxa variável', c.taxa_variavel_pct ? fmt.pct(c.taxa_variavel_pct) : (c.taxa_variavel_rs ? fmt.money(c.taxa_variavel_rs) : ''))}
        ${linha('Espaço', esc(c.espaco_ocupado || ''))}${linha('Início real', c.data_entrada_real ? fmt.date(c.data_entrada_real) : '')}${linha('Quem fechou', esc(c.fechou || ''))}${linha('Origem', esc(c.origem_venda || ''))}
        ${s ? linha('Pediu para sair em', s.data_solicitacao ? fmt.date(s.data_solicitacao) : '—') + linha('Saída prevista', s.data_saida_prevista ? fmt.date(s.data_saida_prevista) : 'sem data') + linha('Reunião de A.P', esc(s.reuniao_ap || 'Pendente')) : ''}
        ${crm.length ? linha('No CRM', crm.map(d => esc(d.etapa || '—')).join(', ')) : ''}</dl>
      ${!com.length && !cs.length ? '<p class="muted">Não achei este cliente no cadastro do Comercial.</p>' : ''}
      <h3 style="margin:16px 0 6px;font-size:14px">Atendimento (Rôni)</h3><div class="dk-atd" id="dk-atd"><p class="muted small">Carregando as conversas…</p></div>
      <h3 style="margin:16px 0 6px;font-size:14px">Últimos contatos</h3>${hist.length ? `<ul class="dk-hist">${hist.slice(0, 6).map(h => `<li><b>${esc(h.tipo)}</b> · ${new Date(h.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · ${esc(String(h.por || '').split('@')[0])}${h.nota ? `<br><span class="muted">${esc(h.nota)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="muted small">Nenhum contato registrado ainda.</p>'}</div>`,
      actions: [
        ...(com[0] ? [{ label: 'Abrir no cadastro', cls: 'ghost', onClick: () => { location.href = 'onboarding.html?vis=lista&abrir=' + encodeURIComponent(com[0].id); } }] : []),
        ...(s ? [{ label: 'Abrir a saída', cls: 'ghost', onClick: () => { location.href = 'cs.html?abrir=' + encodeURIComponent(s.id); } }] : []),
        { label: 'Faturamento', cls: 'ghost', onClick: () => { location.href = 'cs-faturamento.html?busca=' + encodeURIComponent(r.loja || r.nome_loja || c.nome_loja || ''); } },
        ...(crm[0] ? [{ label: 'Abrir o card no CRM', cls: 'primary', onClick: () => { location.href = 'crm.html?id=' + encodeURIComponent(crm[0].id); } }] : []),
      ] });
    ligarAcoes(dlg, info, () => { dlg.close(); cliente(r); });
    atendimentoNoCard(dlg, com[0], info.loja, () => { dlg.close(); cliente(r); });
  }

  // ---------- 08/12 (Fase 2B): conversas do atendimento no card do cliente, ligadas pelo código do ERP ----------
  async function apiAtd(rota) {
    const s = Store.settings(), se = Store.getSession();
    const r = await fetch(`${s.supabaseUrl}/rest/v1/atendimento/${rota}`, { headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}` } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || j.erro || ('Erro ' + r.status)); return j;
  }
  const SITS = { aberta: ['com o Rôni', 'lilac'], humano: ['com o time', 'warn'], encerrada: ['encerrada', 'neutral'] };
  async function atendimentoNoCard(dlg, cad, loja, aoMudar) {
    const box = dlg.querySelector('#dk-atd'); if (!box) return;
    const idErp = cad && cad.id_erp;
    let j; try { j = await apiAtd(idErp ? `docliente?cliente_id=${encodeURIComponent(idErp)}` : `docliente?nome=${encodeURIComponent(loja || '')}`); }
    catch (e) { box.innerHTML = `<p class="muted small">${esc(e.message)}</p>`; return; }
    const ligar = !idErp && cad && Store.podeEditar('comercial') ? `<button class="btn small ghost" id="dk-erp">Ligar ao cliente do ERP</button>` : '';
    const chave = idErp ? `<span class="badge ok" title="Conversas, card e faturamento ligados pelo código do cliente no ERP">ligado ao ERP · ${esc(idErp)}</span>` : `<span class="badge warn" title="Sem o código do ERP, as conversas são achadas pelo nome">ligado pelo nome</span>`;
    if (!j.achou) box.innerHTML = `<p class="muted small" style="margin:0 0 6px">${chave} Nenhuma conversa com este cliente ainda.</p>${ligar}`;
    else { const R = j.resumo;
      box.innerHTML = `<p class="small" style="margin:0 0 8px">${chave} <b>${R.total}</b> conversa(s) · <b>${R.d30}</b> em 30 dias · ${R.com_time ? `<b style="color:var(--critical-text)">${R.com_time} esperando o time</b>` : 'nenhuma esperando o time'}${R.ultimo_humor ? ' · humor: ' + esc(R.ultimo_humor) : ''}${(R.assuntos || []).length ? '<br><span class="muted">Assuntos: ' + R.assuntos.map(a => esc(a.k) + ' (' + a.n + ')').join(', ') + '</span>' : ''}</p>
        <ul class="dk-hist">${j.conversas.slice(0, 5).map(c => { const st = SITS[c.situacao] || [c.situacao, 'neutral']; return `<li><a href="central.html?conversa=${encodeURIComponent(c.id)}"><b>${esc(c.primeira || '(sem texto)')}</b></a> <span class="badge ${st[1]}">${esc(st[0])}</span><br><span class="muted">${new Date(c.atualizado).toLocaleDateString('pt-BR')} · ${c.canal === 'ensaio' ? 'ensaio' : 'WhatsApp'}${c.categoria ? ' · ' + esc(c.categoria) : ''}${c.passou_motivo ? ' · passou: ' + esc(c.passou_motivo) : ''}</span></li>`; }).join('')}</ul>
        <p style="margin:6px 0 0"><a class="small" href="central.html">Abrir a Central de atendimento →</a></p>${ligar}`; }
    const b = box.querySelector('#dk-erp'); if (b) b.onclick = () => ligarErp(cad, aoMudar);
  }
  async function ligarErp(cad, aoMudar) {
    let L; try { L = await apiAtd('clientes'); } catch (e) { return toast(e.message, 'error'); }
    const alvo = norm(cad.nome_loja || cad.nome_cliente || ''); const pont = c => { const n = norm(c.nome); return n === alvo ? 3 : (alvo.length >= 4 && (n.includes(alvo) || alvo.includes(n))) ? 2 : alvo.split(' ').filter(w => w.length >= 4 && n.includes(w)).length ? 1 : 0; };
    const ord = [...L].sort((a, b) => pont(b) - pont(a) || String(a.nome).localeCompare(b.nome)); const melhor = ord[0] && pont(ord[0]) ? ord[0] : null;
    openModal({ title: 'Ligar ' + (cad.nome_loja || 'o cliente') + ' ao cliente do ERP', body: `<p class="muted small">Com o código do ERP, conversas do atendimento, card e faturamento ficam ligados sem depender do nome.${melhor ? ' Já deixei marcado o mais parecido.' : ''}</p>
      <label class="field"><span>Cliente no ERP (contrato ativo)</span><select class="input" id="erp-sel"><option value="">— escolha —</option>${ord.map(c => `<option value="${c.id}" ${melhor && c.id === melhor.id ? 'selected' : ''}>${esc(c.nome)} · código ${c.id}${c.contratos > 1 ? ' · ' + c.contratos + ' contratos' : ''}</option>`).join('')}</select></label>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Ligar', cls: 'primary', onClick: async () => { const v = $('#erp-sel').value; if (!v) { toast('Escolha o cliente.', 'error'); return false; }
        if (B_comercialDup(v, cad)) { toast('Esse código já está ligado a outra loja do cadastro.', 'error'); return false; }
        await Store.save('comercial', { ...cad, id_erp: v }); _base = null; toast('Cliente ligado ao ERP.', 'ok'); aoMudar && aoMudar(); } }] });
  }
  // 08/12/2026: ligar ao ERP em lote. Para cada loja do cadastro sem código do ERP, sugere o cliente do ERP mais parecido pelo nome;
  // as sugestões fortes (nome igual ou contido) já vêm marcadas. Nada é salvo sem confirmar.
  async function ligarErpLote(aoMudar) {
    let L, C; try { [L, C] = await Promise.all([apiAtd('clientes'), Store.list('comercial')]); } catch (e) { return toast(e.message, 'error'); }
    const usados = new Set(C.map(c => String(c.id_erp || '')).filter(Boolean));
    const sem = C.filter(c => !c.id_erp && (c.nome_loja || c.nome_cliente));
    const pontos = (alvo, c) => { const n = norm(c.nome); return n === alvo ? 3 : (alvo.length >= 4 && (n.includes(alvo) || alvo.includes(n))) ? 2 : alvo.split(' ').filter(w => w.length >= 4 && n.includes(w)).length ? 1 : 0; };
    const linhas = sem.map(cad => { const alvo = norm(cad.nome_loja || cad.nome_cliente); const alvo2 = norm(cad.nome_cliente || '');
      const ord = L.filter(c => !usados.has(String(c.id))).map(c => ({ c, p: Math.max(pontos(alvo, c), alvo2 ? pontos(alvo2, c) : 0) })).sort((a, b) => b.p - a.p);
      return { cad, ord, melhor: ord[0] && ord[0].p ? ord[0] : null }; });
    if (!linhas.length) return toast('Todas as lojas do cadastro já estão ligadas ao ERP.', 'ok');
    const fortes = linhas.filter(l => l.melhor && l.melhor.p >= 2).length;
    openModal({ title: 'Ligar clientes ao ERP em lote', wide: true, body: `<p class="muted small">${linhas.length} ${linhas.length === 1 ? 'loja sem' : 'lojas sem'} código do ERP. ${fortes} com nome igual ou muito parecido já vêm marcadas; confira e marque as outras escolhendo o cliente certo.</p>
      <div style="max-height:60vh;overflow:auto"><table class="table"><thead><tr><th></th><th>Loja no cadastro</th><th>Cliente no ERP</th></tr></thead><tbody>${linhas.map((l, i) => `<tr>
        <td><input type="checkbox" data-ok="${i}" ${l.melhor && l.melhor.p >= 2 ? 'checked' : ''}></td><td><b>${esc(l.cad.nome_loja || '')}</b><br><small class="muted">${esc(l.cad.nome_cliente || '')}</small></td>
        <td><select class="input" data-sel="${i}"><option value="">— escolha —</option>${l.ord.slice(0, 60).map(o => `<option value="${o.c.id}" ${l.melhor && o.c.id === l.melhor.c.id ? 'selected' : ''}>${esc(o.c.nome)} · ${o.c.id}${o.p >= 2 ? ' ★' : ''}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Ligar as marcadas', cls: 'primary', onClick: async dlg => {
        const sel = [...dlg.querySelectorAll('[data-ok]:checked')].map(x => ({ l: linhas[+x.dataset.ok], v: dlg.querySelector(`[data-sel="${x.dataset.ok}"]`).value })).filter(x => x.v);
        const cod = sel.map(x => x.v); if (new Set(cod).size !== cod.length) { toast('O mesmo código do ERP foi escolhido para duas lojas.', 'error'); return false; }
        if (!sel.length) { toast('Marque pelo menos uma loja.', 'error'); return false; }
        await Store.saveMany('comercial', sel.map(x => ({ ...x.l.cad, id_erp: x.v }))); _base = null; toast(`${sel.length} ${sel.length === 1 ? 'loja ligada' : 'lojas ligadas'} ao ERP.`, 'ok'); aoMudar && aoMudar(); } }] });
  }
  const B_comercialDup = (v, cad) => ((_base && _base.comercial) || []).some(c => c.id !== cad.id && String(c.id_erp || '') === String(v) && norm(c.nome_cliente) !== norm(cad.nome_cliente));

  // ---------- 08/12 (Fase 2B): números do atendimento nos dashboards (CS e Comercial) ----------
  async function atendimento(sel, frente) {
    const box = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!box) return;
    box.innerHTML = '<p class="muted small">Carregando o atendimento…</p>';
    let P; try { P = await apiAtd(`painel?frente=${frente}&dias=30`); } catch (e) { box.innerHTML = `<p class="muted small">Atendimento indisponível: ${esc(e.message)}</p>`; return; }
    const g = P.geral || {}, pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '—', vai = q => `central.html?frente=${frente}${q ? '&' + q : ''}`;
    const kp = frente === 'cs' ? [
      { icone: 'mensagem', label: 'Conversas (30 dias)', value: String(g.conversas || 0), sub: 'clientes no atendimento', abre: () => { location.href = vai(''); } },
      { icone: 'check', label: 'Resolvidas pelo Rôni', value: pct(g.so_roni, g.conversas), sub: `${g.so_roni || 0} sem passar para o time`, abre: () => { location.href = vai('sit=aberta'); } },
      { icone: 'relogio', label: 'Esperando o time', value: String(g.com_time || 0), cls: g.com_time ? 'alerta' : '', sub: 'abrir a fila', abre: () => { location.href = vai('sit=humano'); } },
      { icone: 'raio', label: 'Primeira resposta', value: P.primeira_resposta_min == null ? '—' : String(P.primeira_resposta_min).replace('.', ',') + ' min', sub: 'tempo médio até responder' },
      { icone: 'coracao', label: 'Nota do cliente', value: g.nota_media == null ? '—' : String(g.nota_media).replace('.', ',') + ' de 5', sub: g.notas ? `${g.notas} nota(s) · ${pct(g.notas_boas, g.notas)} com 4 ou 5` : (g.notas_pedidas ? `${g.notas_pedidas} pedida(s), nenhuma respondida` : 'pedida ao encerrar como resolvida') },
    ] : [
      { icone: 'pessoas', label: 'Leads atendidos (30 dias)', value: String(g.conversas || 0), sub: 'pelo Rôni SDR', abre: () => { location.href = vai(''); } },
      { icone: 'alvo', label: 'Qualificados', value: pct(g.qualificados, g.conversas), sub: `${g.qualificados || 0} com 150+ pedidos por mês` },
      { icone: 'relogio', label: 'Querem reunião', value: String(g.querem_agenda || 0), sub: `${(P.agenda && P.agenda.n) || 0} marcada(s) · ${(P.agenda && P.agenda.futuros) || 0} pela frente` },
      { icone: 'subir', label: 'Viraram card no CRM', value: pct(g.com_card, g.conversas), sub: `${g.com_card || 0} ligado(s) ao funil`, abre: () => { location.href = 'crm.html'; } },
      { icone: 'relogio', label: 'Esperando o time', value: String(g.com_time || 0), cls: g.com_time ? 'alerta' : '', sub: 'abrir a fila', abre: () => { location.href = vai('sit=humano'); } },
    ];
    const barras = (tit, sub, L, cor, q) => { const max = Math.max(1, ...L.map(x => x.n)); return `<div class="dn-g"><h3>${tit}</h3><p>${sub}</p>${L.length ? `<div class="dk-bh">${L.map(x => `<a class="dk-bh-l" href="${vai('busca=' + encodeURIComponent(q ? x.k : ''))}" title="Ver na Central"><span>${esc(x.k)}</span><i><b style="width:${x.n / max * 100}%;background:${cor}"></b>${x.passadas ? `<b class="p" style="width:${x.passadas / max * 100}%"></b>` : ''}</i><em>${x.n}${x.passadas ? ` <small>${x.passadas} p/ time</small>` : ''}</em></a>`).join('')}</div>` : '<p class="muted small">Sem conversas no período.</p>'}</div>`; };
    box.innerHTML = `<div class="dn-kpis denso" id="${box.id}-k"></div><div class="dn-graficos">${barras('Por caminho', 'Para onde as conversas foram. A parte escura passou para o time.', P.por_caminho || [], '#22b8d4', true)}${frente === 'sdr' ? barras('Por origem do lead', 'Como o lead conheceu a Órion', P.origem || [], '#6d5bd0', false) : P.chatpro ? `<div class="dn-g"><h3>WhatsApp atual (ChatPro)</h3><p>Últimos ${P.dias} dias</p><div class="dk-chp"><div><b>${P.chatpro.media_dia}</b><span>conversas por dia</span></div><div><b>${P.chatpro.espera_media ?? '—'}</b><span>min de espera média</span></div><div><b>${P.chatpro.hora_pico ?? '—'}h</b><span>horário de pico</span></div></div></div>` : ''}</div>`;
    kpis2('#' + box.id + '-k', kp);
  }


  // ---------- 08/12: botões de ação em todo card de cliente (e-mail, ligar, WhatsApp, registrar contato) ----------
  const digitos = t => String(t || '').replace(/\D/g, '');
  const foneBR = t => { const d = digitos(t); return d.length >= 12 && d.startsWith('55') ? d : d.length >= 10 ? '55' + d : ''; };
  async function apiAg(rota, opts = {}) {
    const s = Store.settings(), se = Store.getSession();
    const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/${rota}`, { ...opts, headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}`, 'Content-Type': 'application/json' } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || ('Erro ' + r.status)); return j;
  }
  function acoesHTML(info) {
    const tel = foneBR(info.telefone);
    return `<div class="dk-cta">
      <button type="button" class="dk-cta-b" data-cta="email" ${info.email ? '' : 'title="Sem e-mail no cadastro"'}><span aria-hidden="true">✉</span>E-mail</button>
      ${tel ? `<a class="dk-cta-b" href="tel:+${tel}" data-cta="ligar"><span aria-hidden="true">☏</span>Ligar</a><a class="dk-cta-b" href="https://wa.me/${tel}" target="_blank" rel="noopener" data-cta="whats"><span aria-hidden="true">◉</span>WhatsApp</a>`
        : `<button type="button" class="dk-cta-b" data-cta="semtel" title="Sem telefone no cadastro"><span aria-hidden="true">☏</span>Ligar</button>`}
      <button type="button" class="dk-cta-b" data-cta="registrar"><span aria-hidden="true">✎</span>Registrar contato</button>${info.proposta ? `<button type="button" class="dk-cta-b dk-cta-p" data-cta="proposta"><span aria-hidden="true">➜</span>Mandar proposta</button>` : ''}</div>`;
  }
  // info: { loja, nome_cliente, email, telefone, hub, id_comercial }
  function ligarAcoes(box, info, aoMudar) {
    const b = s => box.querySelector(`[data-cta="${s}"]`);
    if (b('email')) b('email').onclick = e => { e.stopPropagation(); email(info, aoMudar); };
    if (b('semtel')) b('semtel').onclick = e => { e.stopPropagation(); toast('Este cliente está sem telefone no cadastro. Abra o cadastro para incluir.', 'error'); if (info.id_comercial) location.href = 'onboarding.html?vis=lista&abrir=' + encodeURIComponent(info.id_comercial); };
    ['ligar', 'whats'].forEach(k => { if (b(k)) b(k).addEventListener('click', e => { e.stopPropagation(); setTimeout(() => registrar(info, k === 'ligar' ? 'Ligação' : 'WhatsApp', aoMudar, true), 400); }); });
    if (b('registrar')) b('registrar').onclick = e => { e.stopPropagation(); registrar(info, '', aoMudar); };
    if (b('proposta')) b('proposta').onclick = e => { e.stopPropagation(); info.proposta(); };
  }
  async function email(info, aoMudar) {
    let st = null; try { st = await apiAg('emailstatus'); } catch {}
    if (!st || !st.conectado) {
      const link = st && st.orion_url ? `${st.orion_url}/#eu/visao` : null;
      return openModal({ title: 'Conectar o seu e-mail', body: `<p>Para mandar e-mail pelo Kairos, conecte a sua conta Google uma vez. O e-mail sai da sua própria conta.</p>${info.email ? `<p class="muted">Enquanto isso, dá para abrir o seu programa de e-mail com o endereço do cliente já preenchido.</p>` : ''}`,
        actions: [...(info.email ? [{ label: 'Abrir no meu e-mail', cls: 'ghost', onClick: () => { location.href = 'mailto:' + info.email; } }] : []), ...(st && st.google_ligado && window.conectarGoogle ? [{ label: 'Conectar Google', cls: 'primary', onClick: () => { window.conectarGoogle(); return false; } }] : link ? [{ label: 'Conectar no Órion 2027', cls: 'primary', onClick: () => { window.open(link, '_blank', 'noopener'); } }] : [{ label: 'Fechar', cls: 'ghost' }])] });
    }
    openModal({ title: 'E-mail para ' + (info.loja || info.nome_cliente || 'cliente'), wide: true, body: `
      <label class="field"><span>Para</span><input class="input" id="em-para" value="${esc(info.email || '')}" placeholder="email@cliente.com"></label>
      <label class="field" style="margin-top:8px"><span>Assunto</span><input class="input" id="em-ass" value=""></label>
      <label class="field" style="margin-top:8px"><span>Mensagem</span><textarea class="input" id="em-corpo" rows="8">Olá${info.nome_cliente ? ', ' + esc(String(info.nome_cliente).split(' ')[0]) : ''}!\n\n</textarea></label>
      <p class="muted small">Sai da sua conta Google e fica registrado como contato com o cliente.</p>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Enviar', cls: 'primary', onClick: async () => {
        const para = $('#em-para').value.trim(), ass = $('#em-ass').value.trim(), corpo = $('#em-corpo').value;
        if (!para || !ass) { toast('Preencha o destinatário e o assunto.', 'error'); return false; }
        await apiAg('emailenviar', { method: 'POST', body: JSON.stringify({ para, assunto: ass, corpo, ref: info.loja || '' }) });
        await salvarContato(info, 'E-mail', 'Assunto: ' + ass); toast('E-mail enviado e registrado.', 'ok'); aoMudar && aoMudar(); } }] });
  }
  async function salvarContato(info, tipo, nota) {
    if (typeof info.aoRegistrar === 'function') { await info.aoRegistrar(tipo, nota); return; }
    const se = Store.getSession() || {}; const quem = se.email || (se.user && se.user.email) || '';
    const rec = { cliente: info.loja || info.nome_cliente || '', cliente_nome: info.nome_cliente || '', hub: info.hub || '', tipo, nota: String(nota || '').slice(0, 1000), por: quem, em: new Date().toISOString() };
    if (Store.podeEditar('cs_contatos')) await Store.save('cs_contatos', rec);
    // conta também na Rotina do dia do CS (conversas com clientes)
    if (Store.podeEditar('cs_rotina') && quem) { try { const hoje = dates.today(); const id = `${quem}|${hoje}`; const r = (await Store.get('cs_rotina', id)) || { id, usuario: quem, data: hoje, feitos: {}, contatos: {}, obs: '' };
      const k = norm(rec.cliente) || rec.cliente; r.contatos = { ...(r.contatos || {}) }; if (!r.contatos[k]) { r.contatos[k] = { cliente: rec.cliente, hora: new Date().toTimeString().slice(0, 5) }; await Store.save('cs_rotina', r); } } catch {} }
    _contatos = null;
  }
  function registrar(info, tipo, aoMudar, rapido) {
    if (!info.aoRegistrar && !Store.podeEditar('cs_contatos')) return toast('O registro de contato com cliente é do CS. No Comercial, registre no card do CRM.', 'error');
    const TIPOS = ['Ligação', 'WhatsApp', 'E-mail', 'Reunião', 'Visita', 'Outro'];
    openModal({ title: (rapido ? 'Como foi o contato com ' : 'Registrar contato com ') + (info.loja || info.nome_cliente || 'o cliente') + '?', body: `
      <label class="field"><span>Tipo</span><select class="input" id="rc-tipo">${TIPOS.map(t => `<option ${t === tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="field" style="margin-top:8px"><span>O que foi conversado</span><textarea class="input" id="rc-nota" rows="4" placeholder="Resumo em uma ou duas frases e o próximo passo"></textarea></label>`,
      actions: [{ label: rapido ? 'Não registrar' : 'Cancelar', cls: 'ghost' }, { label: 'Registrar', cls: 'primary', onClick: async () => { await salvarContato(info, $('#rc-tipo').value, $('#rc-nota').value); toast('Contato registrado.', 'ok'); aoMudar && aoMudar(); } }] });
  }
  let _contatos = null;
  async function contatosDe(loja) { if (!_contatos) { try { _contatos = Store.podeLer('cs_contatos') ? await Store.list('cs_contatos') : []; } catch { _contatos = []; } } const k = norm(loja); return _contatos.filter(c => norm(c.cliente) === k).sort((a, b) => String(b.em).localeCompare(String(a.em))); }

  // negociações do CRM: a linha abre o card no CRM
  function negocios(titulo, arr, sub) {
    lista(titulo, arr, { subtitulo: sub || `${arr.length} negociação(ões)`, verTxt: 'abrir no CRM →', aoAbrir: d => { location.href = 'crm.html?id=' + encodeURIComponent(d.id); },
      colunas: [['Negociação', d => esc(d.titulo || (d.empresa && d.empresa.nome) || '—')], ['Etapa', d => esc(d.etapa || 'Sem contato')], ['Responsável', d => esc(String(d.responsavel || '—').split('@')[0])], ['Fonte', d => esc(d.fonte || '—')], ['Valor', d => fmt.money(Number(d.valor_total) || 0), 'num']] });
  }
  return { ligarErpLote, atendimento, apiAtd, acoesHTML, ligarAcoes, contatosDe, registrarContato: registrar, email, negocios, periodoHTML, range, kpis2, lista, cliente, bases, bar, periodRange, filtersHTML, kpis, sum, avg, countBy, sumBy, onThemeChange, HUB_COLORS, css };
})();

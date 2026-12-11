// Aquisição (08/12/2026), trazido do "Analytics de Marketing" e da tela "Origem" do Orion CRM antigo, agora com os dados do CRM do Kairos:
// leads por origem, quanto avançam e fecham, tempo até o primeiro contato, leads por dia e hora, e CAC por canal
// (investimento informado pelo MKT por mês e canal; Meta Ads entra sozinho quando a Meta estiver conectada).
(() => {
  if (window.SEM_ACESSO) return;
  const alvo = document.getElementById('sec-aquisicao'); if (!alvo) return;
  const S = { dias: 30 };
  const AVANCOU = ['Identificação de interesse', 'Reunião inicial', 'Visita', 'Em negociação', 'Negócio fechado'];
  const FECHADO = 'Negócio fechado';
  const charts = {};
  const grafico = (id, cfg) => { const c = document.getElementById(id); if (!c || !window.Chart) return; charts[id]?.destroy(); charts[id] = new Chart(c, cfg); };
  const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '—';
  const horas = h => h == null ? '—' : h < 1 ? Math.round(h * 60) + ' min' : h < 48 ? (Math.round(h * 10) / 10).toString().replace('.', ',') + ' h' : Math.round(h / 24) + ' dias';
  const canalDe = d => (d.fonte || 'Sem origem').replace(/^Formulário - /, 'Formulário · ');
  // primeiro contato: primeira saída de "Sem contato" no histórico ou primeira tarefa concluída
  function primeiroContato(d) {
    const t0 = d.criado_em ? new Date(d.criado_em) : null; if (!t0 || isNaN(t0)) return null;
    const ts = [...(d.historico || []).filter(h => h.em && h.etapa && h.etapa !== 'Sem contato').map(h => new Date(h.em)), ...(d.tarefas || []).filter(t => t.concluida && t.concluida_em).map(t => new Date(t.concluida_em))].filter(x => !isNaN(x) && x >= t0);
    if (!ts.length) return null; return (Math.min(...ts) - t0) / 3600e3;
  }
  async function metaGasto() { try { const s = Store.settings(), se = Store.getSession(); const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/metaresumo?dias=${S.dias}`, { headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}` } }); const j = await r.json(); return j.ligado ? (j.campanhas || []).reduce((a, c) => a + c.gasto, 0) : null; } catch { return null; } }

  async function tela() {
    alvo.innerHTML = '<p class="muted small">Carregando a aquisição…</p>';
    let crm = [], inv = []; try { crm = Store.podeLer('crm') ? await Store.list('crm') : []; inv = Store.podeLer('mkt_investimento') ? await Store.list('mkt_investimento').catch(() => []) : []; } catch {}
    const desde = dates.addDays(dates.today(), -S.dias);
    const L = crm.filter(d => d.criado_em && String(d.criado_em).slice(0, 10) >= desde);
    const meses = [...new Set(L.map(d => String(d.criado_em).slice(0, 7)))];
    const metaG = await metaGasto();
    const canais = [...new Set(L.map(canalDe))].sort((a, b) => L.filter(d => canalDe(d) === b).length - L.filter(d => canalDe(d) === a).length);
    const investDe = c => { const v = inv.filter(x => x.canal === c && String(x.mes) >= desde.slice(0, 7)).reduce((s, x) => s + (+x.valor || 0), 0); return v || (metaG && /meta|an[uú]ncio|facebook ads|instagram ads/i.test(c) ? metaG : 0); };
    const linhas = canais.map(c => { const ds = L.filter(d => canalDe(d) === c), av = ds.filter(d => AVANCOU.includes(d.etapa)), f = ds.filter(d => d.etapa === FECHADO); const val = f.map(d => +d.valor_total || 0).filter(Boolean); const i = investDe(c);
      return { c, n: ds.length, av: av.length, f: f.length, ticket: val.length ? val.reduce((a, b) => a + b, 0) / val.length : null, inv: i, cpl: i && ds.length ? i / ds.length : null, cac: i && f.length ? i / f.length : null }; });
    const tempos = L.map(primeiroContato).filter(x => x != null).sort((a, b) => a - b); const med = tempos.length ? tempos[Math.floor(tempos.length / 2)] : null;
    const semContato = L.filter(d => primeiroContato(d) == null && d.etapa === 'Sem contato').length;
    const invTot = linhas.reduce((s, l) => s + l.inv, 0), fTot = L.filter(d => d.etapa === FECHADO).length;
    alvo.innerHTML = `
      <div class="mt-topo"><span class="muted small" style="flex:1">Negociações criadas no CRM no período, por origem (campo Fonte).</span>
        <select class="input" id="aq-dias">${[30, 90, 180].map(d => `<option value="${d}" ${d === S.dias ? 'selected' : ''}>Últimos ${d} dias</option>`).join('')}</select>
        ${Store.podeEditar('mkt_investimento') ? '<button class="btn small ghost" id="aq-inv">Informar investimento por canal</button>' : ''}</div>
      <div class="dn-kpis denso" id="aq-k"></div>
      <div class="dn-graficos tres">
        <div class="dn-g"><h3>Quando os leads chegam</h3><p>Leads por dia da semana e hora (horário de Brasília). Quanto mais escuro, mais leads.</p><div id="aq-heat"></div></div>
        <div class="dn-g"><h3>Quanto cada origem avança</h3><p>Leads, quantos avançaram no funil e quantos fecharam</p><div class="chart-box"><canvas id="aq-c-orig"></canvas></div></div>
        <div class="dn-g"><h3>Tempo até o primeiro contato</h3><p>Da entrada do lead até sair de "Sem contato" ou ter a primeira tarefa feita</p><div class="chart-box"><canvas id="aq-c-vel"></canvas></div></div>
      </div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">CAC por canal</h3><p class="muted small" style="margin-top:0">Investimento: o que o MKT informou para o canal no período${metaG != null ? ' (Meta Ads lido direto do Meta quando o canal tem "Meta" ou "anúncio" no nome)' : ''}. Ticket médio: valor das negociações fechadas.</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Canal</th><th class="num">Leads</th><th class="num">Avançaram</th><th class="num">Fechados</th><th class="num">Conversão</th><th class="num">Ticket médio</th><th class="num">Investimento</th><th class="num">Custo por lead</th><th class="num">CAC</th></tr></thead>
        <tbody>${linhas.map(l => `<tr><td><a href="crm.html" class="aq-canal" data-c="${esc(l.c)}">${esc(l.c)}</a></td><td class="num">${l.n}</td><td class="num">${l.av} <small class="muted">${pct(l.av, l.n)}</small></td><td class="num">${l.f}</td><td class="num">${pct(l.f, l.n)}</td><td class="num">${l.ticket ? fmt.money(l.ticket) : '—'}</td><td class="num">${l.inv ? fmt.money(l.inv) : '<span class="muted">não informado</span>'}</td><td class="num">${l.cpl ? fmt.money(l.cpl) : '—'}</td><td class="num"><b>${l.cac ? fmt.money(l.cac) : '—'}</b></td></tr>`).join('') || '<tr><td colspan="9" class="muted">Nenhuma negociação criada no período.</td></tr>'}</tbody></table></div></div>`;
    Dash.kpis2('#aq-k', [
      { icone: 'pessoas', label: 'Leads no período', value: String(L.length), sub: `${canais.length} origem(ns)`, abre: () => Dash.negocios('Leads do período', L) },
      { icone: 'subir', label: 'Avançaram no funil', value: pct(L.filter(d => AVANCOU.includes(d.etapa)).length, L.length), sub: `${L.filter(d => AVANCOU.includes(d.etapa)).length} passaram de "Contato feito"`, abre: () => Dash.negocios('Avançaram no funil', L.filter(d => AVANCOU.includes(d.etapa))) },
      { icone: 'check', label: 'Fechados', value: String(fTot), sub: pct(fTot, L.length) + ' dos leads', abre: () => Dash.negocios('Fechados no período', L.filter(d => d.etapa === FECHADO)) },
      { icone: 'relogio', label: 'Tempo até o 1º contato', value: horas(med), sub: `mediana de ${tempos.length} lead(s)${semContato ? ` · ${semContato} ainda sem contato` : ''}`, cls: med != null && med > 4 ? 'alerta' : '', abre: semContato ? () => Dash.negocios('Ainda sem contato', L.filter(d => primeiroContato(d) == null && d.etapa === 'Sem contato')) : undefined },
      { icone: 'dinheiro', label: 'Investimento', value: invTot ? fmt.money(invTot) : '—', sub: invTot ? 'informado + Meta Ads' : 'informe por canal' },
      { icone: 'alvo', label: 'CAC geral', value: invTot && fTot ? fmt.money(invTot / fTot) : '—', sub: invTot && fTot ? 'investimento ÷ fechados' : 'precisa de investimento e fechados' },
    ]);
    // mapa de calor dia x hora
    const DS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], H = Array.from({ length: 7 }, () => Array(24).fill(0));
    L.forEach(d => { const t = new Date(d.criado_em); if (isNaN(t)) return; const br = new Date(t.getTime() - 3 * 3600e3); H[br.getUTCDay()][br.getUTCHours()]++; });
    const mx = Math.max(1, ...H.flat());
    document.getElementById('aq-heat').innerHTML = `<div class="aq-heat"><span></span>${Array.from({ length: 24 }, (_, h) => `<small>${h % 3 === 0 ? h + 'h' : ''}</small>`).join('')}${DS.map((dn, i) => `<small>${dn}</small>${H[i].map((n, h) => `<i title="${dn} ${h}h: ${n} lead(s)" style="background:${n ? `rgba(21,151,176,${0.15 + 0.85 * n / mx})` : 'var(--surface-2,#eef3f5)'}"></i>`).join('')}`).join('')}</div>`;
    const top = linhas.slice(0, 8);
    grafico('aq-c-orig', { type: 'bar', data: { labels: top.map(l => l.c), datasets: [{ label: 'Leads', data: top.map(l => l.n), backgroundColor: '#c9eef5', borderRadius: 6 }, { label: 'Avançaram', data: top.map(l => l.av), backgroundColor: '#22b8d4', borderRadius: 6 }, { label: 'Fechados', data: top.map(l => l.f), backgroundColor: '#0b3c52', borderRadius: 6 }] }, options: { indexAxis: 'y', maintainAspectRatio: false, onClick: (e, el) => { if (el[0]) { const c = top[el[0].index].c; Dash.negocios('Origem: ' + c, L.filter(d => canalDe(d) === c)); } } } });
    const B = [['Até 1 h', 0, 1], ['1 a 4 h', 1, 4], ['4 a 24 h', 4, 24], ['1 a 3 dias', 24, 72], ['Mais de 3 dias', 72, 1e9]];
    grafico('aq-c-vel', { type: 'bar', data: { labels: [...B.map(b => b[0]), 'Sem contato'], datasets: [{ label: 'Leads', data: [...B.map(([, a, z]) => tempos.filter(t => t >= a && t < z).length), semContato], backgroundColor: ['#1a9e5c', '#7cc68f', '#f2c14e', '#f08a3c', '#d03b3b', '#7b8a95'], borderRadius: 8 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } } } });
    document.getElementById('aq-dias').onchange = e => { S.dias = +e.target.value; tela(); };
    alvo.querySelectorAll('.aq-canal').forEach(a => a.onclick = e => { e.preventDefault(); const c = a.dataset.c; Dash.negocios('Origem: ' + c, L.filter(d => canalDe(d) === c)); });
    const bi = document.getElementById('aq-inv'); if (bi) bi.onclick = () => investimento(canais, inv);
  }
  function investimento(canais, inv) {
    const mes = dates.today().slice(0, 7); const val = c => (inv.find(x => x.canal === c && x.mes === mes) || {}).valor || '';
    const lista = [...new Set([...canais, 'Meta Ads', 'Google Ads', 'Eventos', 'Indicação'])];
    const dlg = openModal({ title: 'Investimento por canal', wide: true, body: `<label class="field"><span>Mês</span><input class="input" type="month" id="iv-mes" value="${mes}"></label>
      <p class="muted small">Quanto foi investido em cada canal no mês (mídia, evento, brinde, comissão de indicação). Use o mesmo nome do campo Fonte das negociações. Meta Ads entra sozinho quando a Meta estiver conectada; preencha só se quiser substituir.</p>
      <div class="form-grid">${lista.map(c => `<label class="field"><span>${esc(c)}</span><input class="input" inputmode="decimal" data-canal="${esc(c)}" value="${val(c)}" placeholder="R$ 0,00"></label>`).join('')}</div>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Salvar', cls: 'primary', onClick: async () => {
        const m = dlg.querySelector('#iv-mes').value || mes;
        for (const i of dlg.querySelectorAll('[data-canal]')) { const v = parse.num(i.value); const id = `${m}|${i.dataset.canal}`; if (v || inv.some(x => x.id === id)) await Store.save('mkt_investimento', { id, mes: m, canal: i.dataset.canal, valor: v || 0 }); }
        toast('Investimento salvo.', 'ok'); tela(); } }] });
  }
  tela();
})();

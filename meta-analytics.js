// Meta Analytics no Dashboard de MKT (08/12/2026): Instagram, página do Facebook e anúncios, lidos pelo Órion 2027 (só leitura).
// Cruza as campanhas com o CRM (campo Campanha da negociação) para chegar ao custo por cliente fechado (CAC).
(() => {
  if (window.SEM_ACESSO) return;
  const PIG = document.getElementById('sec-meta-ig'), PADS = document.getElementById('sec-meta-ads'); if (!PIG || !PADS) return; const alvo = { set innerHTML(v) { PIG.innerHTML = v; PADS.innerHTML = v; } };
  const S = { dias: 30 };
  const n0 = v => (v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR');
  const dm = d => String(d).slice(8, 10) + '/' + String(d).slice(5, 7);
  const charts = {};
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  async function api(rota, opts = {}) {
    const s = Store.settings(), se = Store.getSession();
    const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/${rota}`, { ...opts, headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}`, 'Content-Type': 'application/json' } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || ('Erro ' + r.status)); return j;
  }
  function grafico(id, cfg) { const c = document.getElementById(id); if (!c || !window.Chart) return; charts[id]?.destroy(); charts[id] = new Chart(c, cfg); }

  async function tela() {
    alvo.innerHTML = '<p class="muted small">Carregando os números da Meta…</p>';
    let M; try { M = await api('metaresumo?dias=' + S.dias); } catch (e) { alvo.innerHTML = `<div class="card"><p class="muted">${esc(e.message)}</p></div>`; return; }
    if (!M.ligado) {
      alvo.innerHTML = `<div class="card mt-vazio"><h3 style="margin-top:0">A Meta ainda não está conectada</h3><p class="muted">Quando o token do usuário do sistema "Órion 2027" estiver no Railway do Órion 2027 (variável META_TOKEN), esta parte mostra todo dia: seguidores, alcance e visualizações do Instagram, os posts e reels que mais funcionaram, a página do Facebook e, dos anúncios, gasto, cliques, leads, custo por lead e custo por cliente fechado.</p></div>`; return; }
    let crm = []; try { crm = Store.podeLer('crm') ? await Store.list('crm') : []; } catch {}
    const IG = M.instagram || [], ult = [...IG].reverse().find(x => x.dados && x.dados.seguidores != null), pri = IG.find(x => x.dados && x.dados.seguidores != null);
    const soma = k => IG.reduce((s, x) => s + (+((x.dados || {})[k]) || 0), 0);
    const C = M.campanhas || [], gasto = C.reduce((s, c) => s + c.gasto, 0), leads = C.reduce((s, c) => s + c.leads + c.conversas, 0);
    const doCrm = nome => crm.filter(d => norm(d.campanha || '') && (norm(d.campanha) === norm(nome) || norm(nome).includes(norm(d.campanha))));
    const fechados = C.reduce((s, c) => s + doCrm(c.nome).filter(d => d.etapa === 'Negócio fechado').length, 0);
    const FB = [...(M.facebook || [])].reverse().find(x => x.dados && x.dados.seguidores != null);
    const topo = k => `<div class="mt-topo"><div class="mt-ativos">${[['Instagram', M.ativos.instagram ? '@' + M.ativos.instagram : null], ['Página', M.ativos.pagina], ['Anúncios', M.ativos.anuncios]].map(([k2, v]) => `<span class="badge ${v ? 'ok' : 'neutral'}">${k2}: ${esc(v || 'não encontrado')}</span>`).join('')}</div>
        <span class="muted small">${M.ultima ? 'Lido em ' + new Date(M.ultima).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Primeira leitura em andamento'}</span>
        <select class="input mt-dias">${[7, 30, 90].map(d => `<option value="${d}" ${d === S.dias ? 'selected' : ''}>Últimos ${d} dias</option>`).join('')}</select>
        <button class="btn small ghost mt-ler">Ler agora</button></div>
      ${M.permissoes && M.permissoes.faltam && M.permissoes.faltam.length ? `<div class="card" style="border-color:#f3c9c9;background:#fffafa;margin-bottom:10px"><b>O token está sem ${M.permissoes.faltam.length} permissão(ões):</b> ${M.permissoes.faltam.map(p => `<code>${esc(p)}</code>`).join(', ')}. Gere um token novo para o usuário do sistema "ORION-CRM" marcando essas permissões e troque o META_TOKEN no Railway do Órion 2027.</div>` : ''}
      ${(M.erros || []).length ? `<details class="mt-erros"><summary>${M.erros.length} aviso(s) da última leitura</summary><ul>${M.erros.map(e => `<li><b>${esc(e.onde)}</b>: ${esc(e.msg)}</li>`).join('')}</ul></details>` : ''}`;
    PIG.innerHTML = topo() + `<div class="dn-kpis denso" id="mt-k-ig"></div>
      <div class="dn-graficos">
        <div class="dn-g"><h3>Alcance e visualizações</h3><p>Por dia. Contas únicas alcançadas e vezes que o conteúdo foi visto.</p><div class="chart-box"><canvas id="mt-c-alc"></canvas></div></div>
        <div class="dn-g"><h3>Seguidores ganhos e perdidos</h3><p>Por dia</p><div class="chart-box"><canvas id="mt-c-seg"></canvas></div></div>
        <div class="dn-g"><h3>Melhor dia para postar</h3><p>Interações médias por post, pelo dia da semana da publicação</p><div class="chart-box"><canvas id="mt-c-sem"></canvas></div></div>
        <div class="dn-g"><h3>Qual formato funciona</h3><p>Visualizações médias por tipo de conteúdo</p><div class="chart-box"><canvas id="mt-c-tipo"></canvas></div></div>
      </div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">Posts e reels que mais funcionaram</h3><div class="mt-posts">${(M.posts || []).slice().sort((a, b) => ((b.dados.views || b.dados.reach || 0) - (a.dados.views || a.dados.reach || 0))).slice(0, 8).map(p => `<a class="mt-post" href="${esc(p.link || '#')}" target="_blank" rel="noopener"><span class="badge lilac">${esc(p.tipo)}</span><p>${esc(String(p.legenda || '(sem legenda)').slice(0, 110))}</p><dl><div><dt>Visualizações</dt><dd>${n0(p.dados.views)}</dd></div><div><dt>Alcance</dt><dd>${n0(p.dados.reach)}</dd></div><div><dt>Interações</dt><dd>${n0(p.dados.total_interactions)}</dd></div><div><dt>Salvos</dt><dd>${n0(p.dados.saved)}</dd></div></dl><small>${new Date(p.publicado).toLocaleDateString('pt-BR')}</small></a>`).join('') || '<p class="muted small">Nenhum post no período.</p>'}</div></div>`;
    PADS.innerHTML = topo() + (C.length ? '' : `<div class="card" style="margin-bottom:12px"><p class="muted" style="margin:0">Nenhuma campanha com gasto no período. Quando os anúncios voltarem, gasto, cliques, leads, custo por lead, público e posicionamento aparecem aqui.</p></div>`) + `<div class="dn-kpis denso" id="mt-k-ads"></div>
      <div class="dn-graficos">
        <div class="dn-g"><h3>Gasto e leads</h3><p>Barras: gasto por dia. Linha: leads e conversas iniciadas.</p><div class="chart-box"><canvas id="mt-c-ads"></canvas></div></div>
        <div class="dn-g"><h3>Para onde foi o gasto</h3><p>Por campanha no período</p><div class="chart-box"><canvas id="mt-c-pizza"></canvas></div></div>
        <div class="dn-g"><h3>CTR e custo por clique</h3><p>Por dia. CTR = cliques ÷ impressões.</p><div class="chart-box"><canvas id="mt-c-ctr"></canvas></div></div>
        <div class="dn-g"><h3>Onde o anúncio rende</h3><p>Posicionamento (Feed, Stories, Reels…), últimos 30 dias</p><div class="chart-box"><canvas id="mt-c-pos"></canvas></div></div>
        <div class="dn-g"><h3>Quem vê os anúncios</h3><p>Impressões por idade e gênero, últimos 30 dias</p><div class="chart-box"><canvas id="mt-c-pub"></canvas></div></div>
      </div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">Campanhas</h3><p class="muted small" style="margin-top:0">Clientes fechados vêm do CRM: a negociação precisa ter a Campanha preenchida com o nome da campanha.</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Campanha</th><th class="num">Gasto</th><th class="num">Cliques</th><th class="num">Leads + conversas</th><th class="num">Custo por lead</th><th class="num">No CRM</th><th class="num">Fechados</th><th class="num">CAC</th></tr></thead>
        <tbody>${C.map(c => { const L2 = c.leads + c.conversas, cr = doCrm(c.nome), f = cr.filter(d => d.etapa === 'Negócio fechado').length;
          return `<tr><td>${esc(c.nome || c.campanha_id)}</td><td class="num">${fmt.money(c.gasto)}</td><td class="num">${n0(c.cliques)}</td><td class="num">${n0(L2)}</td><td class="num">${L2 ? fmt.money(c.gasto / L2) : '—'}</td><td class="num">${cr.length ? `<a href="crm.html">${cr.length}</a>` : '0'}</td><td class="num">${f}</td><td class="num">${f ? fmt.money(c.gasto / f) : '—'}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Nenhuma campanha com gasto no período.</td></tr>'}</tbody></table></div></div>`;
    const CDx = M.campanhas_dia || [], cli = CDx.reduce((a2, x) => a2 + x.cliques, 0), imp = CDx.reduce((a2, x) => a2 + (x.impressoes || 0), 0);
    Dash.kpis2('#mt-k-ig', [
      { icone: 'pessoas', label: 'Seguidores', value: ult ? n0(ult.dados.seguidores) : '—', sub: ult && pri && pri !== ult ? `${(ult.dados.seguidores - pri.dados.seguidores) >= 0 ? '+' : ''}${n0(ult.dados.seguidores - pri.dados.seguidores)} no período` : `+${n0(soma('novos_seguidores'))} novos no período` },
      { icone: 'olho', label: 'Alcance', value: n0(soma('reach')), sub: `${n0(soma('views'))} visualizações` },
      { icone: 'coracao', label: 'Interações', value: n0(soma('total_interactions')), sub: `${n0(soma('saves'))} salvos · ${n0(soma('shares'))} compartilhamentos` },
      { icone: 'clique', label: 'Visitas e cliques', value: n0(soma('profile_views')), sub: `visitas ao perfil · ${n0(soma('website_clicks') || soma('profile_links_taps'))} cliques no link` },
      { icone: 'camera', label: 'Posts no período', value: String((M.posts || []).length), sub: `${(M.posts || []).filter(p => p.tipo === 'Reels').length} reels` },
      { icone: 'pessoas', label: 'Página do Facebook', value: FB ? n0(FB.dados.seguidores) : '—', sub: 'seguidores' },
    ]);
    Dash.kpis2('#mt-k-ads', [
      { icone: 'dinheiro', label: 'Investimento', value: fmt.money(gasto), sub: `${C.length} campanha(s)` },
      { icone: 'olho', label: 'Impressões', value: n0(imp), sub: `CTR ${imp ? (100 * cli / imp).toFixed(2).replace('.', ',') + '%' : '—'}` },
      { icone: 'clique', label: 'Cliques', value: n0(cli), sub: `custo por clique ${cli ? fmt.money(gasto / cli) : '—'}` },
      { icone: 'mensagem', label: 'Leads e conversas', value: n0(leads), sub: leads ? fmt.money(gasto / leads) + ' por lead' : 'sem leads' },
      { icone: 'alvo', label: 'CAC', value: fechados ? fmt.money(gasto / fechados) : '—', sub: fechados ? `${fechados} fechado(s) ligados às campanhas` : 'preencha a Campanha nas negociações' },
    ]);
    const cor = css('--accent') || '#22b8d4', escuro = '#0b3c52', roxo = '#6d5bd0';
    const dIG = IG.filter(x => x.dados && (x.dados.reach != null || x.dados.views != null));
    grafico('mt-c-alc', { type: 'line', data: { labels: dIG.map(x => dm(x.dia)), datasets: [{ label: 'Alcance', data: dIG.map(x => x.dados.reach || 0), borderColor: cor, backgroundColor: cor + '33', fill: true, tension: .35, pointRadius: 0 }, { label: 'Visualizações', data: dIG.map(x => x.dados.views || 0), borderColor: escuro, borderDash: [5, 4], tension: .35, pointRadius: 0 }] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, animation: { duration: 900 } } });
    grafico('mt-c-seg', { type: 'bar', data: { labels: dIG.map(x => dm(x.dia)), datasets: [{ label: 'Ganhos', data: dIG.map(x => x.dados.novos_seguidores || 0), backgroundColor: '#1a9e5c', borderRadius: 4 }, { label: 'Perdidos', data: dIG.map(x => -(x.dados.deixaram_de_seguir || 0)), backgroundColor: '#d03b3b', borderRadius: 4 }] }, options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } } });
    const CD = M.campanhas_dia || [];
    grafico('mt-c-ads', { data: { labels: CD.map(x => dm(x.dia)), datasets: [{ type: 'bar', label: 'Gasto (R$)', data: CD.map(x => x.gasto), backgroundColor: cor + 'aa', borderRadius: 5, yAxisID: 'y' }, { type: 'line', label: 'Leads e conversas', data: CD.map(x => x.leads + x.conversas), borderColor: roxo, tension: .3, yAxisID: 'y1' }] }, options: { maintainAspectRatio: false, scales: { y: { position: 'left' }, y1: { position: 'right', grid: { drawOnChartArea: false } } } } });
    grafico('mt-c-pizza', { type: 'doughnut', data: { labels: C.map(c => c.nome), datasets: [{ data: C.map(c => Math.round(c.gasto * 100) / 100), backgroundColor: [cor, escuro, roxo, '#f08a3c', '#2da66e', '#7b8a95', '#8fd6e6'] }] }, options: { maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'right' } } } });
    const CDi = CD.filter(x => x.impressoes);
    grafico('mt-c-ctr', { type: 'line', data: { labels: CDi.map(x => dm(x.dia)), datasets: [{ label: 'CTR (%)', data: CDi.map(x => +(100 * x.cliques / x.impressoes).toFixed(2)), borderColor: cor, tension: .35, pointRadius: 2, yAxisID: 'y' }, { label: 'Custo por clique (R$)', data: CDi.map(x => x.cliques ? +(x.gasto / x.cliques).toFixed(2) : null), borderColor: '#f08a3c', borderDash: [4, 4], tension: .35, pointRadius: 2, yAxisID: 'y1' }] }, options: { maintainAspectRatio: false, scales: { y: { position: 'left' }, y1: { position: 'right', grid: { drawOnChartArea: false } } } } });
    const POS = {}; (M.posicao || []).forEach(r => { const k = `${r.plataforma || ''} · ${String(r.posicao || '').replace(/_/g, ' ')}`; POS[k] = POS[k] || { g: 0, l: 0, c: 0 }; POS[k].g += r.gasto; POS[k].l += r.leads; POS[k].c += r.cliques; });
    const posK = Object.keys(POS).sort((a, b) => POS[b].g - POS[a].g).slice(0, 8);
    grafico('mt-c-pos', { type: 'bar', data: { labels: posK, datasets: [{ label: 'Gasto (R$)', data: posK.map(k => +POS[k].g.toFixed(2)), backgroundColor: escuro, borderRadius: 6 }, { label: 'Cliques', data: posK.map(k => POS[k].c), backgroundColor: cor, borderRadius: 6 }] }, options: { indexAxis: 'y', maintainAspectRatio: false } });
    const idades = [...new Set((M.publico || []).map(r => r.idade))].sort(); const gen = g2 => idades.map(i => (M.publico || []).filter(r => r.idade === i && r.genero === g2).reduce((s, r) => s + r.impressoes, 0));
    grafico('mt-c-pub', { type: 'bar', data: { labels: idades, datasets: [{ label: 'Mulheres', data: gen('female'), backgroundColor: roxo, borderRadius: 4 }, { label: 'Homens', data: gen('male'), backgroundColor: cor, borderRadius: 4 }, { label: 'Não informado', data: gen('unknown'), backgroundColor: '#c5ced4', borderRadius: 4 }] }, options: { maintainAspectRatio: false } });
    const DS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], porDia = DS.map(() => ({ s: 0, n: 0 })); (M.posts || []).forEach(p => { const d = new Date(p.publicado).getDay(); porDia[d].s += +(p.dados.total_interactions || 0); porDia[d].n++; });
    grafico('mt-c-sem', { type: 'polarArea', data: { labels: DS, datasets: [{ data: porDia.map(x => x.n ? Math.round(x.s / x.n) : 0), backgroundColor: DS.map((_, i) => [cor, escuro, roxo, '#f08a3c', '#2da66e', '#8fd6e6', '#7b8a95'][i] + 'cc') }] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'right' } } } });
    const TIP = {}; (M.posts || []).forEach(p => { TIP[p.tipo] = TIP[p.tipo] || { s: 0, n: 0 }; TIP[p.tipo].s += +(p.dados.views || p.dados.reach || 0); TIP[p.tipo].n++; }); const tk = Object.keys(TIP);
    grafico('mt-c-tipo', { type: 'bar', data: { labels: tk.map(k => `${k} (${TIP[k].n})`), datasets: [{ label: 'Visualizações médias', data: tk.map(k => Math.round(TIP[k].s / TIP[k].n)), backgroundColor: [cor, roxo, '#f08a3c', escuro], borderRadius: 10 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } } } });
    document.querySelectorAll('.mt-dias').forEach(x => x.onchange = e => { S.dias = +e.target.value; tela(); });
    document.querySelectorAll('.mt-ler').forEach(x => x.onclick = async () => { try { const r = await api('metasincronizar', { method: 'POST', body: '{}' }); toast(r.ok ? 'Números da Meta atualizados.' : (r.motivo || 'Não foi possível ler agora.'), r.ok ? 'ok' : 'error'); tela(); } catch (e) { toast(e.message, 'error'); } });
  }
  tela();
})();

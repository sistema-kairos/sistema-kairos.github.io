// CS › Performance dos clientes — o coração do CS (09/12/2026).
// Base: ERP financeiro (pedidos da AWFood em R$ por loja e por dia, loja ligada ao cliente, contrato e faturas), lido pelo Órion 2027.
// "Hoje ao vivo" vem do sistema da operação. Contatos, recomendações e agendamentos ficam no Kairos (tabela cs_contatos).
// A tela é pautada em ação: fila do dia com o motivo em números e os botões; registrar recomendação por pilar e conferir o efeito
// uma semana depois; ficha completa do cliente; agenda; métricas do CS. Tudo clicável.
(() => {
  if (window.SEM_ACESSO) return;
  const alvo = document.getElementById('perf'); if (!alvo) return;
  if (!document.getElementById('cpCss')) { const st = document.createElement('style'); st.id = 'cpCss'; st.textContent = `
    .cp-k-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:4px 0 16px}
    .cp-k{all:unset;box-sizing:border-box;cursor:pointer;display:grid;gap:2px;padding:14px 16px;border-radius:18px;background:linear-gradient(165deg,rgba(255,255,255,.92),rgba(236,246,249,.6));border:1px solid rgba(255,255,255,.9);box-shadow:0 10px 24px rgba(11,60,82,.08);transition:transform .15s,box-shadow .15s}
    .cp-k:hover{transform:translateY(-2px);box-shadow:0 14px 30px rgba(11,60,82,.13)}.cp-k.on{box-shadow:0 0 0 2px var(--accent),0 14px 30px rgba(11,60,82,.13)}
    .cp-k b{font-size:24px;color:var(--brand);line-height:1.1}.cp-k span{font-size:13px;font-weight:600;color:var(--text-2)}.cp-k small{font-size:11.5px;color:var(--muted)}.cp-k.alerta b{color:var(--critical-text,#b42318)}.cp-k.bom b{color:#2a9d5c}
    .cp-k.est{cursor:default}.cp-k.est:hover{transform:none}
    .cp-sec{margin:0 0 18px;padding:16px;border-radius:22px;background:rgba(255,255,255,.75);border:1px solid rgba(255,255,255,.9);box-shadow:0 10px 26px rgba(11,60,82,.07)}
    .cp-h{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}.cp-h h2{margin:0;font-size:17px}.cp-h .sp{flex:1}
    .cp-acoes{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:10px}
    .cp-acao{padding:13px 14px;border-radius:16px;background:#fff;border:1px solid var(--border);border-left:4px solid #c2410c;display:grid;gap:6px;font-size:13px;align-content:start}
    .cp-acao.c-verde{border-left-color:#2a9d5c}.cp-acao.c-azul{border-left-color:#1aa6b7}.cp-acao.c-amar{border-left-color:#d4a017}.cp-acao.c-roxo{border-left-color:#7c3aed}
    .cp-acao p{margin:0;color:var(--text-2)}.cp-acao .cp-sug{color:var(--brand);font-weight:600}
    .cp-a-top{display:flex;align-items:center;gap:8px}.cp-a-top b{flex:1;min-width:0;font-size:13.5px;cursor:pointer}.cp-a-top b:hover{text-decoration:underline}
    .cp-a-bt{display:flex;flex-wrap:wrap;gap:6px}
    .cp-tag{font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--surface-2);color:var(--text-2);text-transform:uppercase;white-space:nowrap}
    .cp-tag.rd{background:#fde4e4;color:#b42318}.cp-tag.ok{background:var(--good-bg,#e3f6ea);color:var(--good-text,#1d7a45)}.cp-tag.az{background:#dff3f6;color:#0b6b78}.cp-tag.am{background:#fdf3d7;color:#8a6200}.cp-tag.rx{background:#efe7fd;color:#5b21b6}
    .cp-chips{display:inline-flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:999px;background:rgba(11,60,82,.06)}.cp-chips button{all:unset;cursor:pointer;padding:6px 13px;border-radius:999px;font-size:12.5px;font-weight:600;color:var(--text-2)}.cp-chips button.on{background:var(--brand);color:#fff}
    .cp-t td.neg{color:#b42318;font-weight:700}.cp-t td.pos{color:#2a9d5c;font-weight:700}.cp-t tr:hover td{background:rgba(26,166,183,.05)}
    .cp-bar{height:7px;border-radius:9px;background:rgba(11,60,82,.08);overflow:hidden;min-width:70px}.cp-bar i{display:block;height:100%;border-radius:9px;background:#1aa6b7}.cp-bar i.cheio{background:#7c3aed}
    .cp-ag{display:grid;gap:6px}.cp-ag-i{display:flex;gap:10px;align-items:center;padding:9px 12px;border-radius:14px;background:#fff;border:1px solid var(--border);font-size:13px}.cp-ag-i .d{font-weight:700;min-width:62px;color:var(--brand)}.cp-ag-i .d.atr{color:#b42318}.cp-ag-i .t{flex:1;min-width:0}
    .cp-grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:800px){.cp-grid2{grid-template-columns:1fr}}
    .cp-box{padding:12px 14px;border-radius:16px;background:var(--surface-2,#f4f8fa);font-size:13px}.cp-box h3{margin:0 0 8px;font-size:13.5px}.cp-box dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0}.cp-box dt{color:var(--muted)}.cp-box dd{margin:0;font-weight:600}
    .cp-tl{list-style:none;margin:0;padding:0;display:grid;gap:8px}.cp-tl li{padding:9px 12px;border-radius:12px;background:#fff;border:1px solid var(--border);font-size:12.5px}.cp-tl li b{color:var(--brand)}
    .cp-ef{font-weight:700}.cp-ef.pos{color:#2a9d5c}.cp-ef.neg{color:#b42318}
    .cp-cmp{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}.cp-cmp div{padding:10px;border-radius:12px;background:var(--surface-2,#f4f8fa);text-align:center}.cp-cmp b{display:block;font-size:18px;color:var(--brand)}
    .cp-pil{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}.cp-pil button{all:unset;cursor:pointer;padding:7px 12px;border-radius:999px;border:1px solid var(--border);font-size:12.5px;font-weight:600;background:#fff}.cp-pil button.on{background:var(--brand);color:#fff;border-color:var(--brand)}`; document.head.appendChild(st); }

  // ---------- utilidades ----------
  const nz = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const n0 = v => v == null || isNaN(v) ? '—' : Math.round(v).toLocaleString('pt-BR');
  const rs = v => v == null || isNaN(v) ? '—' : 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  const rsK = v => v == null || isNaN(v) ? '—' : Math.abs(v) >= 1000 ? 'R$ ' + (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace('.', ',') + ' mil' : rs(v);
  const pct = v => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
  const dm = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—';
  const addD = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const difD = (a, b) => Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
  const HOJE = dates.today();
  const PILARES = ['Pré-clique (capa, nome, avaliação)', 'Organização do cardápio', 'Promoção', 'Combos', 'Fotos', 'Descrição dos produtos', 'Entrega e preço', 'Estoque e operação', 'Outro'];
  const LIMITE = a => !a || a <= 0 ? null : a <= 0.25 ? 8000 : a <= 0.5 ? 14000 : a <= 1 ? 40000 : 40000 * a; // Processo de Upsell
  const CAD = { A: 7, B: 15, C: 30 }; // cadência de contato por faixa (dias)
  async function api(rota) { const s = Store.settings(), se = Store.getSession(); const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/${rota}`, { headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}` } }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || j.erro || ('Erro ' + r.status)); return j; }
  async function apiPost(rota, corpo) { const s = Store.settings(), se = Store.getSession(); const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/${rota}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}` }, body: JSON.stringify(corpo) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || j.erro || ('Erro ' + r.status)); return j; }
  const spark = (v, w = 120, h = 30, cor = '#1aa6b7') => { const m = Math.max(1, ...v); const p = v.map((x, i) => `${(i / Math.max(1, v.length - 1) * w).toFixed(1)},${(h - 2 - x / m * (h - 4)).toFixed(1)}`).join(' ');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" points="${p}"/><polygon fill="${cor}" opacity=".12" points="0,${h} ${p} ${w},${h}"/></svg>`; };
  const PODE = () => Store.podeEditar('cs_contatos');
  const NAO_CONTATO = ['Agendado', 'Funil iFood'];

  const S = { filtro: '', faixa: '', unidade: '', busca: '', ord: 'g30', dir: -1, aba: 'fila', per: 30 };
  let P = null, cad = [], contatos = [], hojeOp = {}, CL = [], FECH = '', DIAS = [], ATD = {};

  // ---------- montar os clientes ----------
  function casarCad(nomes) { // cliente do ERP → cadastro do Kairos (contatos: telefone, e-mail)
    const alvos = nomes.map(nz).filter(Boolean); let best = null, bp = 0;
    for (const c of cad) { const b = nz(c.nome_loja) + ' | ' + nz(c.nome_cliente); for (const a of alvos) { const pa = a.split(' ').filter(w => w.length >= 4);
      const p = (nz(c.nome_loja) && (a.includes(nz(c.nome_loja)) || nz(c.nome_loja).includes(a))) ? 3 : pa.filter(w => b.includes(w)).length / Math.max(1, pa.length) * 2; if (p > bp) { bp = p; best = c; } } }
    return bp >= 1.3 ? best : null;
  }
  function montar() {
    const ult = P.ultimo_pedido ? String(P.ultimo_pedido).slice(0, 10) : addD(HOJE, -1);
    const hU = P.ultimo_pedido ? new Date(P.ultimo_pedido).getUTCHours() : 0; // o ERP guarda a hora local sem fuso
    FECH = hU >= 23 ? ult : addD(ult, -1); // último dia completo
    DIAS = []; for (let i = 97; i >= 0; i--) DIAS.push(addD(FECH, -i));
    const grupos = {};
    for (const l of P.lojas) { const k = l.cliente_id || ('loja:' + l.loja); (grupos[k] = grupos[k] || []).push(l); }
    for (const [id, c] of Object.entries(P.clientes || {})) if (!grupos[id]) grupos[id] = [];
    CL = Object.entries(grupos).map(([id, lojas]) => {
      const erp = P.clientes[id] || null, nome = erp ? erp.nome : lojas[0].loja;
      const serie = DIAS.map(d => { let n = 0, g = 0, ds = 0, pp = 0, pn = 0; for (const l of lojas) { const x = l.dias[d]; if (x) { n += x[0]; g += x[1]; ds += x[2]; if (x[3]) { pp += x[3] * x[0]; pn += x[0]; } } } return { d, n, g, ds, prep: pn ? pp / pn : null }; });
      const jan = (a, b) => serie.slice(serie.length - a, serie.length - b), sm = (arr, k) => arr.reduce((s, x) => s + x[k], 0);
      const u7 = jan(7, 0), p7 = jan(14, 7), u30 = jan(30, 0), u28a = jan(35, 7);
      const g7 = sm(u7, 'g'), gb7 = sm(p7, 'g'), g30 = sm(u30, 'g'), n30 = sm(u30, 'n'), n7 = sm(u7, 'n'), ds30 = sm(u30, 'ds'), med4 = sm(u28a, 'g') / 4;
      const v = gb7 >= 500 ? g7 / gb7 - 1 : null, v4 = med4 >= 500 ? g7 / med4 - 1 : null;
      const ultDia = [...serie].reverse().find(x => x.n > 0);
      const parada = n30 > 0 && jan(2, 0).every(x => !x.n) && sm(jan(16, 2), 'n') / 14 >= 1.5;
      const ctr = erp && erp.contratos && erp.contratos.length ? erp.contratos.slice().sort((a, b) => (b.mensalidade || 0) - (a.mensalidade || 0))[0] : null;
      const ehDS = ctr && /D\.?\s?S/i.test(ctr.plano || '') && !/D\.?\s?K/i.test(ctr.plano || '');
      const area = erp ? erp.contratos.filter(x => /D\.?\s?S/i.test(x.plano || '')).reduce((s, x) => s + (x.area || 0), 0) : 0;
      const limite = ehDS ? LIMITE(area) : null;
      const prepArr = u30.filter(x => x.prep), prep = prepArr.length ? prepArr.reduce((s, x) => s + x.prep * x.n, 0) / prepArr.reduce((s, x) => s + x.n, 0) : null;
      const nomes = [nome, ...lojas.map(l => l.loja)], k = casarCad(nomes);
      const chaves = new Set([...nomes, k && k.nome_loja, k && k.nome_cliente].filter(Boolean).map(nz));
      const hist = contatos.filter(x => chaves.has(nz(x.cliente)) || chaves.has(nz(x.cliente_nome))).sort((a, b) => String(b.em).localeCompare(String(a.em)));
      const reais = hist.filter(x => !NAO_CONTATO.includes(x.tipo)), ultC = reais[0]; const funil = hist.find(x => x.tipo === 'Funil iFood');
      const unidade = (lojas.find(l => l.unidade) || {}).unidade || (ctr && ctr.hub ? 'HUB' + ctr.hub : '');
      const hoje = lojas.reduce((s, l) => s + (hojeOp[nz(l.loja)] || 0), 0);
      return { id, erp, nome, lojas, serie, g7, gb7, g30, n30, n7, ds30, ticket: n30 ? g30 / n30 : null, desc: g30 ? ds30 / (g30 + ds30) : null, v, v4, med4, parada, ultimo: ultDia && ultDia.d,
        ctr, ehDS, area, limite, uso: limite ? g30 / limite : null, prep, cad: k, hist, ultC, diasSemContato: ultC ? difD(HOJE, String(ultC.em).slice(0, 10)) : null, unidade, hoje, funil,
        semCliente: !erp, ligacao: lojas.some(l => l.ligacao === 'sugerida') ? 'sugerida' : 'revisada', ativo: g30 > 0 || !!ctr };
    }).filter(c => c.ativo);
    // faixa por faturamento de 30 dias (define a cadência)
    for (const c of CL) c.faixa = c.g30 >= 30000 ? 'A' : c.g30 >= 10000 ? 'B' : 'C';
    for (const c of CL) c.estado = c.parada ? 'parada' : c.v !== null && c.v <= -0.25 ? 'queda' : c.v !== null && c.v >= 0.3 && c.g7 >= 1500 ? 'alta' : c.g30 === 0 ? 'sem vendas' : 'estável';
    for (const c of CL) saude(c);
  }
  // ---------- saúde do cliente (0 a 100): verde a partir de 70, amarelo de 40 a 69, vermelho abaixo de 40 ----------
  function saude(c) {
    const P_ = [], add = (nome, pts, max, txt, dica) => P_.push({ nome, pts: Math.max(0, Math.min(max, Math.round(pts))), max, txt, dica });
    const v4 = c.parada ? -1 : c.v4;
    add('Vendas da semana', v4 == null ? 20 : 35 + v4 * 87, 35, v4 == null ? 'sem histórico suficiente' : c.parada ? 'loja parada' : `${pct(v4)} contra a média das 4 semanas anteriores`, 'Ache a causa na ficha (ticket, desconto, dia, horário) e registre 1 recomendação.');
    const g30b = c.serie.slice(-60, -30).reduce((a, x) => a + x.g, 0), cr = g30b >= 1000 ? c.g30 / g30b - 1 : null; c.cresc = cr;
    add('Crescimento do mês', cr == null ? 10 : 15 + cr * 50, 15, cr == null ? 'sem o mês anterior' : `${pct(cr)} em 30 dias contra os 30 anteriores`, 'Combine uma meta de vendas para o mês e acompanhe toda semana.');
    const cad = CAD[c.faixa], d = c.diasSemContato;
    add('Contato em dia', d == null ? 0 : d <= cad ? 20 : d <= cad * 2 ? 10 : 0, 20, d == null ? 'nenhum contato registrado' : `último contato há ${d} dias (faixa ${c.faixa}: a cada ${cad})`, 'Faça o contato da cadência e registre.');
    const r14 = c.hist.filter(h => h.tipo === 'Recomendação' && String(h.em).slice(0, 10) >= addD(HOJE, -14)), okR = c.hist.some(h => h.resultado === 'funcionou' && String(h.conferido_em || '').slice(0, 10) >= addD(HOJE, -45));
    add('Recomendação recente', (r14.length ? 12 : 0) + (okR ? 3 : 0), 15, r14.length ? `${r14.length} nas últimas 2 semanas${okR ? ' · uma funcionou' : ''}` : 'nenhuma nas últimas 2 semanas', 'Registre a recomendação da semana (meta: 100% da carteira).');
    const a = ATD[c.id]; let pa = 15, ta = 'sem conversas com o Rôni';
    if (a) { pa = 15 - (a.ruins || 0) * 5 - (a.com_time || 0) * 3 - (a.nota && a.nota < 4 ? (4 - a.nota) * 5 : 0); ta = `${a.c30 || 0} conversa(s) em 30 dias${a.ruins ? ` · ${a.ruins} com cliente frustrado` : ''}${a.com_time ? ` · ${a.com_time} esperando o time` : ''}${a.nota ? ' · nota ' + String(a.nota).replace('.', ',') : ''}`; }
    add('Atendimento', pa, 15, ta, 'Abra as conversas na Central de atendimento e resolva o que está pendente.');
    let total = P_.reduce((s, x) => s + x.pts, 0); const av = c.ctr && c.ctr.aviso && (!c.ctr.saida || c.ctr.saida >= HOJE);
    if (av) { total = Math.min(total, 30); P_.push({ nome: 'Aviso prévio', pts: 0, max: 0, txt: 'pediu aviso prévio em ' + dm(c.ctr.aviso) + ' (a saúde fica no vermelho)', dica: 'Conversa de retenção com plano e números.' }); }
    if (c.g30 === 0 && !c.parada) total = Math.min(total, 35);
    c.saude = total; c.cor = total >= 70 ? 'verde' : total >= 40 ? 'amarelo' : 'vermelho'; c.saudeP = P_;
    // recuperado: há 4 semanas estava 25% ou mais abaixo da média e hoje está no máximo 10% abaixo, com contato do CS no meio
    const s = c.serie, w = (a, b) => s.slice(s.length - a, s.length - b).reduce((x, y) => x + y.g, 0), antes = w(35, 28), base = w(63, 35) / 4;
    c.recuperado = base >= 1000 && antes / base - 1 <= -0.25 && c.v4 != null && c.v4 >= -0.1 && c.hist.some(h => !NAO_CONTATO.includes(h.tipo) && String(h.em).slice(0, 10) >= addD(FECH, -34));
  }
  const BOLA = { verde: '#2a9d5c', amarelo: '#d4a017', vermelho: '#c2410c' };
  const bola = c => `<span title="Saúde ${c.saude}: ${c.cor}" style="display:inline-flex;align-items:center;gap:5px;font-weight:700;font-size:12.5px"><i style="width:10px;height:10px;border-radius:50%;background:${BOLA[c.cor]};display:inline-block"></i>${c.saude}</span>`;

  // ---------- fila de ações ----------
  const COR = { nota: 'c-verm', funil: 'c-azul', parada: 'c-verm', queda: 'c-verm', aviso: 'c-verm', upsell: 'c-roxo', alta: 'c-verde', reajuste: 'c-amar', onboarding: 'c-azul', conferir: 'c-azul', contato: 'c-amar', agenda: 'c-azul' };
  const TAG = { nota: ['Nota iFood', 'rd'], funil: ['Funil iFood', 'az'], parada: ['Parada', 'rd'], queda: ['Em queda', 'rd'], aviso: ['Aviso prévio', 'rd'], upsell: ['Upsell', 'rx'], alta: ['Em alta', 'ok'], reajuste: ['Reajuste', 'am'], onboarding: ['Onboarding', 'az'], conferir: ['Conferir efeito', 'az'], contato: ['Sem contato', 'am'], agenda: ['Agendado', 'az'] };
  function acoes() {
    const out = [], ate = addD(HOJE, 1);
    for (const c of CL) {
      const recente = c.ultC && difD(HOJE, String(c.ultC.em).slice(0, 10)) < 3;
      const add = (tipo, pri, motivo, sug, extra) => out.push({ c, tipo, pri, motivo, sug, recente: recente && !['conferir', 'agenda', 'reajuste', 'aviso'].includes(tipo), ...extra });
      if (c.estado === 'parada') add('parada', 0, `Sem pedidos desde ${dm(c.ultimo)}; vendia ${rs(c.gb7 / 7 || c.g30 / 30)} por dia.`, 'Ligue hoje: confira se a loja está aberta no iFood, se falta estoque ou se houve problema na operação.');
      else if (c.estado === 'queda') add('queda', 1, `Vendeu ${rs(c.g7)} na semana, ${pct(c.v).replace('-', '')} a menos que a anterior (${rs(c.gb7)}).${c.v4 != null ? ` Contra a média de 4 semanas: ${pct(c.v4)}.` : ''}`, 'Abra a ficha, ache a causa (ticket, desconto, dia da semana, horário) e registre 1 recomendação.');
      const av = c.ctr && c.ctr.aviso && (!c.ctr.saida || c.ctr.saida >= HOJE);
      if (av) add('aviso', 0, `Pediu aviso prévio em ${dm(c.ctr.aviso)}${c.ctr.saida ? `; saída em ${dm(c.ctr.saida)}` : ''}. Vendas 30 dias: ${rs(c.g30)}.`, 'Marque uma conversa de retenção: entenda o motivo e leve um plano com números.');
      if (c.limite && c.g30 >= c.limite * 0.9) add('upsell', 2, `Vendeu ${rs(c.g30)} em 30 dias, ${Math.round(c.uso * 100)}% do limite do espaço (${c.area <= 0.25 ? '¼' : c.area <= 0.5 ? '½' : c.area} freezer: ${rs(c.limite)}).`, 'Proponha mais espaço, outro hub, Abastecimento Parceiro ou placa na porta.', { proposta: true });
      else if (c.estado === 'alta') add('alta', 4, `Vendeu ${rs(c.g7)} na semana, ${pct(c.v)} contra a anterior.`, 'Parabenize e registre o que funcionou; bom momento para falar do próximo passo.');
      if (c.ctr && c.ctr.reajuste) { const d = difD(c.ctr.reajuste, HOJE); if (d <= 45 && d >= -30) add('reajuste', 3, d >= 0 ? `Reajuste do contrato ${c.ctr.numero_contrato || ''} em ${dm(c.ctr.reajuste)} (${d} dias).` : `Reajuste venceu em ${dm(c.ctr.reajuste)} (${-d} dias).`, 'Prepare a conversa com os resultados do cliente antes de comunicar o reajuste (meta: 100% dos contratos).'); }
      if (c.ctr && c.ctr.inicio) { const d = difD(HOJE, c.ctr.inicio); const fez = s => c.hist.some(h => h.tipo === 'Recomendação' && String(h.em).slice(0, 10) >= addD(c.ctr.inicio, s));
        if (d >= 5 && d <= 12 && !fez(5)) add('onboarding', 2, `Começou em ${dm(c.ctr.inicio)}: hora da análise da 1ª semana. Vendeu ${rs(c.g7)} em 7 dias.`, 'Faça a análise da 1ª semana e registre a primeira recomendação.');
        if (d >= 26 && d <= 35 && !fez(26)) add('onboarding', 2, `Completa 1 mês em ${dm(addD(c.ctr.inicio, 30))}: análise da 4ª semana. Vendas 30 dias: ${rs(c.g30)}.`, 'Mostre a evolução do 1º mês e combine a meta do mês seguinte.'); }
      for (const h of c.hist) { if (h.tipo === 'Recomendação' && !h.resultado && h.conferir_em && h.conferir_em <= HOJE) add('conferir', 1, `Recomendação de ${dm(String(h.em).slice(0, 10))} (${h.pilar || 'sem pilar'}): "${String(h.nota || '').slice(0, 90)}".`, 'Compare a semana antes e a semana depois e marque se funcionou.', { rec: h });
        if (h.tipo === 'Agendado' && !h.feito && h.para_em && h.para_em <= ate) add('agenda', h.para_em < HOJE ? 1 : 2, `${h.para_em < HOJE ? 'Atrasado: era para ' : 'Para '}${dm(h.para_em)}: ${String(h.nota || '').slice(0, 100)}`, 'Faça o contato e marque como feito.', { ag: h }); }
      if (c.funil && c.funil.nota && +c.funil.nota < 4.7) add('nota', 1, `Nota da loja no iFood: ${String(c.funil.nota).replace('.', ',')} (meta 4,7), lida em ${dm(String(c.funil.em).slice(0, 10))}.`, 'Veja as últimas avaliações com o cliente: atraso, item errado, embalagem. Responda as avaliações e corrija a causa.');
      else if (c.funil) { const F = funilCalc(c.funil); if (F.gargalo && F.gargalo.ganhoN >= 20 && difD(HOJE, String(c.funil.em).slice(0, 10)) <= 30) add('funil', 3, `Funil do iFood: o gargalo é ${F.gargalo.nome.toLowerCase()} (${pctS(F.gargalo.seq)} contra ${pctS(F.gargalo.ref)} do cardápio perfeito). Chegando na referência: +${n0(F.gargalo.ganhoN)} pedidos no período.`, F.gargalo.dica, { pilar: F.gargalo.pilar }); }
      if (!c.funil && ['A', 'B'].includes(c.faixa) && c.g30 > 0 && !c.semCliente) add('funil', 6, 'Sem leitura do funil do iFood (visitas, visualizações, sacola, revisão, concluídos).', 'Peça ao cliente o print do funil do Portal do Parceiro e lance na ficha.');
      const cadD = CAD[c.faixa]; if (c.g30 > 0 && (c.diasSemContato == null || c.diasSemContato > cadD) && !out.some(a => a.c === c && ['parada', 'queda', 'aviso'].includes(a.tipo)))
        add('contato', 5, c.diasSemContato == null ? `Nenhum contato registrado. Faixa ${c.faixa}: contato a cada ${cadD} dias.` : `Último contato há ${c.diasSemContato} dias (faixa ${c.faixa}: a cada ${cadD}).`, 'Mande uma leitura curta da semana e uma recomendação.');
    }
    return out.sort((a, b) => a.pri - b.pri || a.c.saude - b.c.saude || b.c.g30 - a.c.g30);
  }

  // ---------- carregar ----------
  async function carregar(forcar) {
    if (!P) alvo.innerHTML = '<p class="muted small">Lendo as vendas dos clientes no ERP financeiro…</p>';
    try {
      const [p, c, k, op, sa] = await Promise.all([api('clientesperformance' + (forcar ? '?atualizar=1' : '')), Store.list('comercial').catch(() => []), Store.podeLer('cs_contatos') ? Store.list('cs_contatos').catch(() => []) : [], api('clientespedidos?dias=7').catch(() => null), Dash.apiAtd('saude').catch(() => null)]);
      P = p; cad = c; contatos = k; hojeOp = {}; ATD = {}; ((sa && sa.clientes) || []).forEach(x => { ATD[String(x.cliente_id)] = x; });
      const dh = op && (op.dias || []).find(d => d.dia === HOJE); if (dh) for (const [loja, n] of Object.entries(dh.unidades || {})) { const kk = nz(loja.split(' - ')[0]); hojeOp[nz(loja)] = n; for (const l of P.lojas) if (nz(l.loja) !== nz(loja) && nz(l.loja).startsWith(kk) && kk.length > 4) hojeOp[nz(l.loja)] = (hojeOp[nz(l.loja)] || 0) || n; }
    } catch (e) { alvo.innerHTML = `<div class="card"><p class="muted" style="margin:0">${esc(e.message)}. Se aparecer "rota não encontrada" ou "versão sem os agentes", faça o deploy do Órion 2027 e do Kairos.</p></div>`; return; }
    montar(); desenhar();
  }

  // ---------- desenho ----------
  function cardAcao(a, i) {
    const c = a.c, info = infoDe(c);
    return `<div class="cp-acao ${COR[a.tipo] || ''}" data-ai="${i}">
      <div class="cp-a-top"><span class="cp-tag ${TAG[a.tipo][1]}">${TAG[a.tipo][0]}</span><b data-ficha="${esc(c.id)}">${esc(c.nome)}</b>${bola(c)}<span class="cp-tag">${c.faixa}</span>${spark(c.serie.slice(-30).map(x => x.g), 90, 26, a.tipo === 'alta' || a.tipo === 'upsell' ? '#2a9d5c' : '#c2410c')}</div>
      <p>${esc(a.motivo)}</p><p class="cp-sug">${esc(a.sug)}</p>
      ${a.recente ? `<p class="small" style="color:#2a9d5c;font-weight:600">✓ Contato em ${new Date(a.c.ultC.em).toLocaleDateString('pt-BR')}: ${esc(String(a.c.ultC.nota || a.c.ultC.tipo).slice(0, 70))}</p>` : ''}
      <div class="cp-a-bt">${a.tipo === 'conferir' ? `<button class="btn small primary" data-conf="${i}">Conferir efeito</button>` : a.tipo === 'agenda' ? `<button class="btn small primary" data-feito="${i}">Fiz o contato</button>` : `<button class="btn small primary" data-rec="${esc(c.id)}" ${a.pilar ? `data-pil="${esc(a.pilar)}"` : ''}>Registrar recomendação</button>`}
        ${a.tipo === 'upsell' ? `<button class="btn small ghost" data-up="${esc(c.id)}">Abrir upsell no CRM</button>` : ''}${['queda', 'onboarding', 'contato', 'funil'].includes(a.tipo) ? `<button class="btn small ghost" data-card="${esc(c.id)}">Analisar cardápio (IA)</button>` : ''}${a.tipo === 'funil' || a.tipo === 'nota' ? `<button class="btn small ghost" data-fn="${esc(c.id)}">Lançar funil do iFood</button>` : ''}<button class="btn small ghost" data-ag="${esc(c.id)}">Agendar</button><button class="btn small ghost" data-ficha="${esc(c.id)}">Ficha</button></div>
      ${info ? `<div class="cp-cta" data-ctac="${esc(c.id)}">${Dash.acoesHTML(info)}</div>` : `<p class="small muted">Sem telefone e e-mail: cliente não encontrado no cadastro do Kairos. <a href="onboarding.html?vis=lista">Abrir o cadastro →</a></p>`}</div>`;
  }
  const infoDe = c => c.cad ? { loja: c.cad.nome_loja || c.nome, nome_cliente: c.cad.nome_cliente || c.nome, email: c.cad.email, telefone: c.cad.telefone, hub: c.cad.hub || c.unidade, id_comercial: c.cad.id } : null;
  const chaveC = c => (c.cad && c.cad.nome_loja) || c.nome;

  function metricas() {
    const ini = addD(HOJE, -((new Date(HOJE + 'T12:00:00').getDay() + 6) % 7)); // segunda-feira desta semana
    const ativos = CL.filter(c => c.g30 > 0 && !c.semCliente);
    const comRec = ativos.filter(c => c.hist.some(h => h.tipo === 'Recomendação' && String(h.em).slice(0, 10) >= ini));
    const c7 = contatos.filter(h => !NAO_CONTATO.includes(h.tipo) && String(h.em).slice(0, 10) >= addD(HOJE, -6));
    const conf = contatos.filter(h => h.tipo === 'Recomendação' && h.resultado);
    const ef = conf.filter(h => h.efeito != null); const efM = ef.length ? ef.reduce((s, h) => s + h.efeito, 0) / ef.length : null;
    const emDia = ativos.filter(c => c.diasSemContato != null && c.diasSemContato <= CAD[c.faixa]);
    return { ini, ativos, comRec, c7, conf, efM, emDia, funcionou: conf.filter(h => h.resultado === 'funcionou').length };
  }

  function desenhar() {
    const A = acoes(), M = metricas();
    const pend = A.filter(a => !a.recente), feitos = A.filter(a => a.recente);
    const tot = arr => arr.reduce((s, c) => s + c.g7, 0), g7 = tot(CL), gb7 = CL.reduce((s, c) => s + c.gb7, 0), g30 = CL.reduce((s, c) => s + c.g30, 0), n30 = CL.reduce((s, c) => s + c.n30, 0);
    const hojeTot = CL.reduce((s, c) => s + c.hoje, 0);
    const k = (f, v, l, sub, cls = '') => `<button class="cp-k ${cls} ${f && S.filtro === f ? 'on' : ''}" ${f ? `data-f="${f}"` : 'data-nada'}><b>${v}</b><span>${l}</span><small>${sub}</small></button>`;
    const conta = t => CL.filter(c => c.estado === t).length;
    const UN = [...new Set(CL.map(c => c.unidade).filter(Boolean))].sort();
    let lista = CL.filter(c => (!S.filtro || (S.filtro === 'upsell' ? c.limite && c.g30 >= c.limite * 0.9 : S.filtro === 'semcontato' ? (c.diasSemContato == null || c.diasSemContato > CAD[c.faixa]) && c.g30 > 0 : S.filtro === 'semrec' ? c.g30 > 0 && !c.semCliente && !M.comRec.includes(c) : ['vermelho', 'amarelo', 'verde'].includes(S.filtro) ? c.cor === S.filtro : S.filtro === 'recuperado' ? c.recuperado : c.estado === S.filtro))
      && (!S.faixa || c.faixa === S.faixa) && (!S.unidade || c.unidade === S.unidade) && (!S.busca || nz(c.nome + ' ' + c.lojas.map(l => l.loja).join(' ')).includes(nz(S.busca))));
    const val = (c, o) => o === 'nome' ? c.nome : o === 'contato' ? (c.diasSemContato == null ? 9999 : c.diasSemContato) : c[o];
    lista.sort((a, b) => { const x = val(a, S.ord), y = val(b, S.ord); return S.dir * ((x ?? -1e12) > (y ?? -1e12) ? 1 : (x ?? -1e12) < (y ?? -1e12) ? -1 : 0); });
    // agenda dos próximos 7 dias
    const ag = []; for (const c of CL) for (const h of c.hist) { if (h.tipo === 'Agendado' && !h.feito && h.para_em && h.para_em <= addD(HOJE, 7)) ag.push({ d: h.para_em, c, h, t: 'Contato: ' + (h.nota || '') }); if (h.tipo === 'Recomendação' && !h.resultado && h.conferir_em && h.conferir_em <= addD(HOJE, 7)) ag.push({ d: h.conferir_em, c, h, t: `Conferir recomendação (${h.pilar || ''})` }); if (c.ctr && c.ctr.reajuste === h.para_em) {} }
    for (const c of CL) if (c.ctr && c.ctr.reajuste && c.ctr.reajuste >= HOJE && c.ctr.reajuste <= addD(HOJE, 7)) ag.push({ d: c.ctr.reajuste, c, t: 'Reajuste do contrato' });
    ag.sort((a, b) => a.d.localeCompare(b.d));
    alvo.innerHTML = `
      <div class="cp-k-row">
        ${k('', rsK(g7), 'Vendas em 7 dias', `${pct(gb7 ? g7 / gb7 - 1 : null)} contra a semana anterior · até ${dm(FECH)}`, gb7 && g7 < gb7 * 0.9 ? 'alerta' : 'est')}
        ${k('', rsK(g30), 'Vendas em 30 dias', `${n0(n30)} pedidos · ticket ${rs(n30 ? g30 / n30 : null)}`, 'est')}
        ${hojeTot ? k('', n0(hojeTot), 'Pedidos hoje', 'ao vivo, pelo sistema da operação', 'est') : ''}
        ${k('parada', conta('parada'), 'Paradas', 'sem pedido há 2 dias', conta('parada') ? 'alerta' : '')}
        ${k('queda', conta('queda'), 'Em queda', 'caíram 25% ou mais na semana', conta('queda') ? 'alerta' : '')}
        ${k('upsell', CL.filter(c => c.limite && c.g30 >= c.limite * 0.9).length, 'Prontos para upsell', 'vendas perto ou acima do limite do espaço', 'bom')}
        ${k('alta', conta('alta'), 'Em alta', 'subiram 30% ou mais')}
      </div>
      <div class="cp-k-row">
        ${k('semrec', M.ativos.length ? Math.round(M.comRec.length / M.ativos.length * 100) + '%' : '—', 'Com recomendação na semana', `${M.comRec.length} de ${M.ativos.length} clientes · meta 100%`, M.comRec.length < M.ativos.length ? 'alerta' : 'bom')}
        ${k('semcontato', M.ativos.length ? Math.round(M.emDia.length / M.ativos.length * 100) + '%' : '—', 'Contato em dia', `pela cadência: A a cada 7 dias, B 15, C 30`, M.emDia.length < M.ativos.length * 0.8 ? 'alerta' : 'bom')}
        ${k('vermelho', `<span style="font-size:24px;color:${BOLA.vermelho}">${CL.filter(c => c.cor === 'vermelho' && c.ativo).length}</span> · <span style="font-size:24px;color:${BOLA.amarelo}">${CL.filter(c => c.cor === 'amarelo').length}</span> · <span style="font-size:24px;color:${BOLA.verde}">${CL.filter(c => c.cor === 'verde').length}</span>`, 'Saúde da carteira', 'vermelho · amarelo · verde · clique para ver os vermelhos')}
        ${k('', n0(M.c7.length), 'Contatos em 7 dias', 'ligações, WhatsApp, e-mails, reuniões e recomendações', 'est')}
        ${k('', M.conf.length ? Math.round(M.funcionou / M.conf.length * 100) + '%' : '—', 'Recomendações que funcionaram', `${M.funcionou} de ${M.conf.length} conferidas · efeito médio ${M.efM == null ? '—' : pct(M.efM)}`, 'est')}
      </div>
      <section class="cp-sec"><div class="cp-h"><h2>O que fazer hoje</h2><span class="muted small">${pend.length ? pend.length + ' ações · registre o contato e o card sai da fila por 3 dias' : 'Nenhuma ação pendente agora.'}</span><span class="sp"></span>
        <span class="cp-chips" id="cp-tipos">${[['', 'Todas'], ['risco', 'Risco'], ['upsell', 'Upsell'], ['conferir', 'Conferir'], ['contato', 'Contato'], ['outros', 'Contrato e onboarding']].map(([f, t]) => `<button data-tp="${f}" class="${(S.tipo || '') === f ? 'on' : ''}">${t}</button>`).join('')}</span></div>
        <div class="cp-acoes">${pend.filter(a => filtraTipo(a)).slice(0, S.todas ? 999 : 12).map(a => cardAcao(a, A.indexOf(a))).join('') || '<p class="muted small">Tudo em dia aqui. 👏</p>'}</div>
        ${pend.filter(a => filtraTipo(a)).length > 12 && !S.todas ? `<button class="btn small ghost" id="cp-mais" style="margin-top:10px">Ver todas as ${pend.filter(a => filtraTipo(a)).length} ações</button>` : ''}
        ${feitos.length ? `<details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">Já contatados nos últimos 3 dias (${feitos.length})</summary><div class="cp-acoes" style="margin-top:8px">${feitos.map(a => cardAcao(a, A.indexOf(a))).join('')}</div></details>` : ''}</section>
      <div class="cp-grid2">
        <section class="cp-sec"><div class="cp-h"><h2>Agenda dos próximos 7 dias</h2></div>
          <div class="cp-ag">${ag.length ? ag.map(x => `<div class="cp-ag-i"><span class="d ${x.d < HOJE ? 'atr' : ''}">${x.d === HOJE ? 'Hoje' : dm(x.d)}</span><span class="t"><b>${esc(x.c.nome)}</b> · ${esc(x.t.slice(0, 90))}</span><button class="btn small ghost" data-ficha="${esc(x.c.id)}">Abrir</button></div>`).join('') : '<p class="muted small">Nada agendado. Use "Agendar" num card ou na ficha do cliente.</p>'}</div></section>
        <section class="cp-sec"><div class="cp-h"><h2>Vendas por dia</h2><span class="muted small">carteira toda · ERP financeiro · completo até ${dm(FECH)}</span></div><div style="height:200px"><canvas id="cp-graf"></canvas></div></section>
      </div>
      <section class="cp-sec"><div class="cp-h"><h2>Carteira</h2>
        <span class="cp-chips">${[['', 'Todos'], ['vermelho', '● Vermelhos'], ['amarelo', '● Amarelos'], ['verde', '● Verdes'], ['queda', 'Em queda'], ['parada', 'Paradas'], ['alta', 'Em alta'], ['upsell', 'Upsell'], ['semcontato', 'Contato atrasado'], ['semrec', 'Sem recomendação']].map(([f, t]) => `<button data-f="${f}" class="${S.filtro === f ? 'on' : ''}">${t}</button>`).join('')}</span>
        <span class="cp-chips">${[['', 'A, B e C'], ['A', 'A'], ['B', 'B'], ['C', 'C']].map(([f, t]) => `<button data-fx="${f}" class="${S.faixa === f ? 'on' : ''}">${t}</button>`).join('')}</span>
        <select class="input" id="cp-un" style="max-width:190px"><option value="">Todos os hubs</option>${UN.map(u => `<option ${S.unidade === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>
        <input class="input" id="cp-busca" placeholder="Buscar cliente ou loja" value="${esc(S.busca)}" style="max-width:220px"><span class="sp"></span>
        <button class="btn small ghost" id="cp-atual" title="Lê o ERP de novo">Atualizar</button></div>
        <div style="overflow:auto"><table class="table cp-t"><thead><tr>${[['nome', 'Cliente'], ['saude', 'Saúde'], ['faixa', 'Faixa'], ['estado', 'Situação'], ['g7', '7 dias'], ['v', 'Semana'], ['g30', '30 dias'], ['ticket', 'Ticket'], ['desc', 'Desconto'], ['uso', 'Uso do espaço'], ['contato', 'Último contato'], ['', '30 dias']].map(([c, t]) => `<th ${c ? `data-o="${c}" style="cursor:pointer"` : ''}>${t}${S.ord === c ? (S.dir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead>
        <tbody>${lista.map(c => `<tr data-ficha="${esc(c.id)}" style="cursor:pointer"><td><b>${esc(c.nome)}</b><br><small class="muted">${c.semCliente ? 'loja sem cliente ligado no ERP' : esc(c.lojas.length > 1 ? c.lojas.length + ' lojas' : c.lojas[0] ? c.lojas[0].loja : 'sem pedidos na AWFood')}${c.unidade ? ' · ' + esc(c.unidade) : ''}</small></td>
          <td>${bola(c)}</td><td><span class="cp-tag">${c.faixa}</span></td><td><span class="cp-tag ${c.estado === 'parada' || c.estado === 'queda' ? 'rd' : c.estado === 'alta' ? 'ok' : ''}">${c.estado}</span></td>
          <td class="num">${rs(c.g7)}</td><td class="num ${c.v != null && c.v < -0.1 ? 'neg' : c.v > 0.1 ? 'pos' : ''}">${pct(c.v)}</td><td class="num">${rs(c.g30)}</td><td class="num">${rs(c.ticket)}</td><td class="num">${c.desc == null ? '—' : Math.round(c.desc * 100) + '%'}</td>
          <td>${c.uso != null ? `<div class="cp-bar" title="${Math.round(c.uso * 100)}% de ${rs(c.limite)}"><i class="${c.uso >= 0.9 ? 'cheio' : ''}" style="width:${Math.min(100, Math.round(c.uso * 100))}%"></i></div><small class="muted">${Math.round(c.uso * 100)}%</small>` : '<small class="muted">—</small>'}</td>
          <td>${c.diasSemContato == null ? '<small class="muted">nunca</small>' : `<small class="${c.diasSemContato > CAD[c.faixa] ? 'neg' : ''}" style="${c.diasSemContato > CAD[c.faixa] ? 'color:#b42318;font-weight:700' : ''}">há ${c.diasSemContato} d</small>`}</td>
          <td>${spark(c.serie.slice(-30).map(x => x.g), 100, 24)}</td></tr>`).join('') || '<tr><td colspan="12" class="muted">Nenhum cliente neste filtro.</td></tr>'}</tbody></table></div>
        <p class="muted small">Faixa pela venda de 30 dias: A a partir de R$ 30 mil, B de R$ 10 a 30 mil, C abaixo. Uso do espaço: venda de 30 dias contra o limite do Processo de Upsell (¼ freezer R$ 8 mil, ½ R$ 14 mil, 1 freezer R$ 40 mil). Pedidos importados do AWFood até ${P.ultimo_pedido ? new Date(P.ultimo_pedido).toLocaleString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}. Saúde (0 a 100): vendas da semana 35, crescimento do mês 15, contato em dia 20, recomendação recente 15, atendimento do Rôni 15; aviso prévio deixa no vermelho.</p></section>
      ${secMetricas()}`;
    ligar(A); graficoSemanas();
    if (window.Chart) { const ds = DIAS.slice(-60).map(d => CL.reduce((s, c) => s + (c.serie.find(x => x.d === d) || { g: 0 }).g, 0));
      new Chart(alvo.querySelector('#cp-graf'), { type: 'bar', data: { labels: DIAS.slice(-60).map(dm), datasets: [{ data: ds, backgroundColor: '#1aa6b7', borderRadius: 3 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => rs(x.raw) } } }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } }, y: { beginAtZero: true, ticks: { callback: v => rsK(v) } } } } }); }
  }
  function filtraTipo(a) { const t = S.tipo || ''; return !t || (t === 'risco' ? ['parada', 'queda', 'aviso', 'nota'].includes(a.tipo) : t === 'outros' ? ['reajuste', 'onboarding', 'agenda', 'funil'].includes(a.tipo) : t === 'upsell' ? ['upsell', 'alta'].includes(a.tipo) : a.tipo === t); }
  const porId = id => CL.find(c => c.id === id);
  function ligar(A) {
    alvo.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const f = b.dataset.f; S.filtro = S.filtro === f && b.classList.contains('cp-k') ? '' : f; desenhar(); if (b.classList.contains('cp-k')) alvo.querySelector('.cp-t').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    alvo.querySelectorAll('[data-per]').forEach(b => b.onclick = () => { S.per = +b.dataset.per; desenhar(); alvo.querySelector('#cp-met').scrollIntoView({ block: 'start' }); });
    alvo.querySelectorAll('[data-fx]').forEach(b => b.onclick = () => { S.faixa = b.dataset.fx; desenhar(); });
    alvo.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { S.tipo = b.dataset.tp; desenhar(); });
    alvo.querySelectorAll('[data-o]').forEach(th => th.onclick = () => { const c = th.dataset.o; S.dir = S.ord === c ? -S.dir : -1; S.ord = c; desenhar(); });
    const un = alvo.querySelector('#cp-un'); un.onchange = () => { S.unidade = un.value; desenhar(); };
    const bu = alvo.querySelector('#cp-busca'); bu.oninput = () => { S.busca = bu.value; const p = bu.selectionStart; desenhar(); const nb = alvo.querySelector('#cp-busca'); nb.focus(); nb.setSelectionRange(p, p); };
    alvo.querySelector('#cp-atual').onclick = () => { toast('Lendo o ERP de novo…'); carregar(true); };
    const mais = alvo.querySelector('#cp-mais'); if (mais) mais.onclick = () => { S.todas = true; desenhar(); };
    alvo.querySelectorAll('[data-ficha]').forEach(b => b.onclick = e => { if (e.target.closest('.cp-cta') || (e.target.closest('button') && e.target.closest('button') !== b)) return; e.stopPropagation(); ficha(porId(b.dataset.ficha)); });
    alvo.querySelectorAll('[data-rec]').forEach(b => b.onclick = e => { e.stopPropagation(); recomendar(porId(b.dataset.rec), b.dataset.pil ? { pilar: b.dataset.pil } : null); });
    alvo.querySelectorAll('[data-fn]').forEach(b => b.onclick = e => { e.stopPropagation(); lancarFunil(porId(b.dataset.fn)); });
    alvo.querySelectorAll('[data-card]').forEach(b => b.onclick = e => { e.stopPropagation(); cardapio(porId(b.dataset.card)); });
    alvo.querySelectorAll('[data-up]').forEach(b => b.onclick = e => { e.stopPropagation(); upsell(porId(b.dataset.up)); });
    alvo.querySelectorAll('[data-ag]').forEach(b => b.onclick = e => { e.stopPropagation(); agendar(porId(b.dataset.ag)); });
    alvo.querySelectorAll('[data-conf]').forEach(b => b.onclick = e => { e.stopPropagation(); const a = A[+b.dataset.conf]; conferir(a.c, a.rec); });
    alvo.querySelectorAll('[data-feito]').forEach(b => b.onclick = e => { e.stopPropagation(); const a = A[+b.dataset.feito]; feitoAgenda(a.c, a.ag); });
    alvo.querySelectorAll("[data-ctac]").forEach(box => { const c = porId(box.dataset.ctac); const info = infoDe(c); if (!info) return;
      Dash.ligarAcoes(box, info, () => carregar()); });
  }


  // ---------- métricas do CS (por pessoa) ----------
  const quem = e => String(e || 'sem nome').split('@')[0];
  function secMetricas() {
    const de = addD(HOJE, -(S.per - 1)), R = contatos.filter(h => String(h.tipo === 'Agendado' ? h.para_em : String(h.em).slice(0, 10)) >= de);
    const vermelhos = CL.filter(c => c.cor === 'vermelho' && c.g30 > 0), recup = CL.filter(c => c.recuperado);
    const chaveDe = h => nz(h.cliente_nome || h.cliente);
    const pess = {}; for (const h of R) { const k = quem(h.por); const x = pess[k] || (pess[k] = { k, cont: 0, lig: 0, wa: 0, reu: 0, rec: 0, conf: 0, ok: 0, ef: [], ag: 0, agf: 0, atr: 0, cli: new Set(), verm: new Set() });
      if (h.tipo === 'Agendado') { x.ag++; if (h.feito) x.agf++; else if (h.para_em < HOJE) x.atr++; continue; } if (h.tipo === 'Funil iFood') continue;
      x.cont++; x.cli.add(chaveDe(h)); if (h.tipo === 'Ligação') x.lig++; if (h.tipo === 'WhatsApp') x.wa++; if (h.tipo === 'Reunião' || h.tipo === 'Visita') x.reu++;
      if (h.tipo === 'Recomendação') { x.rec++; if (h.resultado) { x.conf++; if (h.resultado === 'funcionou') x.ok++; if (h.efeito != null) x.ef.push(h.efeito); } }
      const c = CL.find(c => c.hist.includes(h)); if (c && c.cor === 'vermelho') x.verm.add(c.id); }
    const L = Object.values(pess).sort((a, b) => b.cont - a.cont), med = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
    const vermCont = vermelhos.filter(c => c.hist.some(h => !NAO_CONTATO.includes(h.tipo) && String(h.em).slice(0, 10) >= addD(HOJE, -6))).length;
    return `<section class="cp-sec" id="cp-met"><div class="cp-h"><h2>Métricas do CS</h2><span class="muted small">quem fez o quê · contatos, recomendações e efeito</span><span class="sp"></span>
        <span class="cp-chips">${[[7, '7 dias'], [30, '30 dias'], [90, '90 dias']].map(([d, t]) => `<button data-per="${d}" class="${S.per === d ? 'on' : ''}">${t}</button>`).join('')}</span></div>
      <div class="cp-k-row">
        <button class="cp-k ${vermCont < vermelhos.length ? 'alerta' : 'bom'}" data-f="vermelho"><b>${vermelhos.length ? vermCont + ' de ' + vermelhos.length : '—'}</b><span>Vermelhos com contato na semana</span><small>clientes em risco que receberam contato em 7 dias</small></button>
        <button class="cp-k bom" data-f="recuperado"><b>${recup.length}</b><span>Recuperados</span><small>estavam 25% abaixo há 4 semanas, hoje no máximo 10% abaixo, com contato do CS</small></button>
        <div class="cp-k est"><b>${n0(R.filter(h => !NAO_CONTATO.includes(h.tipo)).length)}</b><span>Contatos em ${S.per} dias</span><small>${new Set(R.filter(h => !NAO_CONTATO.includes(h.tipo)).map(chaveDe)).size} clientes diferentes</small></div>
        <div class="cp-k est"><b>${n0(R.filter(h => h.tipo === 'Recomendação').length)}</b><span>Recomendações</span><small>${((n) => n === 1 ? '1 funcionou' : n + ' funcionaram')(R.filter(h => h.resultado === 'funcionou').length)} · efeito médio ${pct(med(R.filter(h => h.efeito != null && h.resultado).map(h => h.efeito)))}</small></div>
      </div>
      <div style="overflow:auto;margin-bottom:14px"><table class="table cp-t"><thead><tr><th>Pessoa</th><th class="num">Contatos</th><th class="num">Clientes</th><th class="num">Ligações</th><th class="num">WhatsApp</th><th class="num">Reuniões</th><th class="num">Recomendações</th><th class="num">Funcionaram</th><th class="num">Efeito médio</th><th class="num">Agenda</th></tr></thead>
        <tbody>${L.map(x => `<tr><td><b>${esc(x.k)}</b></td><td class="num">${x.cont}</td><td class="num">${x.cli.size}</td><td class="num">${x.lig}</td><td class="num">${x.wa}</td><td class="num">${x.reu}</td><td class="num">${x.rec}</td><td class="num">${x.conf ? x.ok + ' de ' + x.conf : '—'}</td><td class="num ${med(x.ef) > 0 ? 'pos' : med(x.ef) < 0 ? 'neg' : ''}">${pct(med(x.ef))}</td><td class="num">${x.ag ? `${x.agf} de ${x.ag}${x.atr ? ` <span style="color:#b42318">(${x.atr} atrasado${x.atr > 1 ? 's' : ''})</span>` : ''}` : '—'}</td></tr>`).join('') || '<tr><td colspan="10" class="muted">Nenhum registro no período. Registre contatos e recomendações pelos cards.</td></tr>'}</tbody></table></div>
        <p class="small" style="margin:0 0 6px;font-weight:600">Carteira com recomendação, por semana (meta 100%)</p><div style="height:200px"><canvas id="cp-sem"></canvas></div></section>`;
  }
  function graficoSemanas() {
    const cv = alvo.querySelector('#cp-sem'); if (!cv || !window.Chart) return;
    const seg = addD(HOJE, -((new Date(HOJE + 'T12:00:00').getDay() + 6) % 7)), sem = []; for (let i = 7; i >= 0; i--) sem.push(addD(seg, -7 * i));
    const ativos = CL.filter(c => c.g30 > 0 && !c.semCliente);
    const val = sem.map(w => ativos.length ? Math.round(ativos.filter(c => c.hist.some(h => h.tipo === 'Recomendação' && String(h.em).slice(0, 10) >= w && String(h.em).slice(0, 10) < addD(w, 7))).length / ativos.length * 100) : 0);
    new Chart(cv, { type: 'bar', data: { labels: sem.map(w => dm(w)), datasets: [{ data: val, backgroundColor: val.map(v => v >= 100 ? '#2a9d5c' : v >= 60 ? '#1aa6b7' : '#d4a017'), borderRadius: 5 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => x.raw + '% dos clientes' } } }, scales: { y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } } } } });
  }

  // ---------- relatório mensal para o cliente (Fase 3) ----------
  // Só os números do próprio cliente: vendas, pedidos, ticket, dias e horários, e as recomendações dele. Nada da nota de saúde,
  // da faixa, do uso do espaço nem de outros clientes.
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function dadosMes(c, ym) {
    const s = c.serie.filter(x => x.d.slice(0, 7) === ym), [y, m] = ym.split('-').map(Number), ant = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    const sa = c.serie.filter(x => x.d.slice(0, 7) === ant), soma = (a, k) => a.reduce((t, x) => t + x[k], 0);
    const dm_ = new Date(y, m, 0).getDate(), completo = s.length >= dm_ && s[s.length - 1].d <= FECH, antCompleto = sa.length >= new Date(...ant.split('-').map(Number), 0).getDate();
    const g = soma(s, 'g'), n = soma(s, 'n'), ga = antCompleto ? soma(sa, 'g') : null, na = antCompleto ? soma(sa, 'n') : null;
    const sem = [0, 0, 0, 0, 0, 0, 0], q = [0, 0, 0, 0, 0, 0, 0]; s.forEach(x => { const w = new Date(x.d + 'T12:00:00').getDay(); sem[w] += x.g; q[w]++; });
    const semM = sem.map((v, i) => q[i] ? v / q[i] : 0), melhorD = semM.indexOf(Math.max(...semM)), piorD = semM.indexOf(Math.min(...semM.filter((v, i) => q[i])));
    const horas = Array(24).fill(0); c.lojas.forEach(l => (l.horas || []).forEach((v, h) => { horas[h] += v; })); const pico = horas.indexOf(Math.max(...horas));
    const melhorDia = s.reduce((a, x) => x.g > (a ? a.g : -1) ? x : a, null);
    const recs = c.hist.filter(h => h.tipo === 'Recomendação' && String(h.em).slice(0, 7) === ym);
    return { ym, s, g, n, t: n ? g / n : null, ga, na, ta: na ? ga / na : null, ds: soma(s, 'ds'), semM, melhorD, piorD, horas, pico, melhorDia, recs, completo, ate: s.length ? s[s.length - 1].d : null };
  }
  const DIAS_N = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  function svgBarras(vals, labels, w, h, cor, fmtV) {
    const m = Math.max(1, ...vals), bw = w / vals.length, ph = h - 22;
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px" role="img">${vals.map((v, i) => { const bh = Math.max(v ? 2 : 0, v / m * (ph - 14)); return `<rect x="${(i * bw + bw * 0.15).toFixed(1)}" y="${(ph - bh).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${cor}"><title>${labels[i]}: ${fmtV(v)}</title></rect>${labels[i] ? `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${h - 6}" font-size="10" text-anchor="middle" fill="#5b6b75">${labels[i]}</text>` : ''}`; }).join('')}</svg>`;
  }
  function htmlRelatorio(c, R, passos, msg) {
    const nm = MESES[+R.ym.slice(5) - 1] + ' de ' + R.ym.slice(0, 4), vg = R.ga ? R.g / R.ga - 1 : null;
    const card = (v, l, sub) => `<div class="k"><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(c.nome)} · Resultados de ${nm}</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:#0b2a38;margin:0;background:#f3f7f9}main{max-width:820px;margin:0 auto;padding:32px 28px;background:#fff}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #1aa6b7;padding-bottom:14px;margin-bottom:22px}h1{margin:0;font-size:26px}h2{font-size:16px;margin:26px 0 10px;color:#0b3c52}.marca{font-weight:800;color:#0b3c52;letter-spacing:.04em}.sub{color:#5b6b75;font-size:13px}
.ks{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.k{border-radius:14px;background:#eef6f8;padding:12px 14px;display:grid;gap:2px}.k b{font-size:22px;color:#0b3c52}.k span{font-size:12.5px;font-weight:600}.k small{font-size:11.5px;color:#5b6b75}
.pos{color:#1d7a45}.neg{color:#b42318}.dest{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.dest div{border:1px solid #dbe7ec;border-radius:12px;padding:10px 12px;font-size:13px}.dest b{display:block;font-size:15px;color:#0b3c52}
ul{padding-left:18px}li{margin:4px 0;font-size:13.5px}.rec{border-left:3px solid #1aa6b7;padding:6px 12px;margin:8px 0;background:#f7fbfc;font-size:13px}.msg{font-size:14px;line-height:1.55;white-space:pre-wrap}
.bar{position:sticky;top:0;background:#0b3c52;padding:10px;text-align:center}.bar button{font:600 14px Inter,system-ui;padding:9px 18px;border-radius:999px;border:0;background:#1aa6b7;color:#fff;cursor:pointer}
footer{margin-top:28px;font-size:11.5px;color:#5b6b75;border-top:1px solid #dbe7ec;padding-top:10px}@media print{.bar{display:none}body{background:#fff}main{padding:0}}@media(max-width:640px){.ks,.dest{grid-template-columns:1fr 1fr}}</style></head>
<body><div class="bar"><button onclick="print()">Imprimir ou salvar em PDF</button></div><main>
<header><div><div class="marca">ÓRION CLOUD KITCHENS</div><h1>${esc(c.nome)}</h1><div class="sub">Resultados de ${nm}${R.completo ? '' : ' (até ' + dm(R.ate) + ')'}</div></div><div class="sub">${new Date().toLocaleDateString('pt-BR')}</div></header>
${msg ? `<p class="msg">${esc(msg)}</p>` : ''}
<div class="ks">${card(rs(R.g), 'Vendas no mês', vg == null ? '' : `<span class="${vg >= 0 ? 'pos' : 'neg'}">${pct(vg)}</span> contra o mês anterior`)}${card(n0(R.n), 'Pedidos', R.na ? `${pct(R.n / R.na - 1)} contra o mês anterior` : '')}${card(rs(R.t), 'Ticket médio', R.ta ? `${pct(R.t / R.ta - 1)} contra o mês anterior` : '')}${card(R.g + R.ds ? Math.round(R.ds / (R.g + R.ds) * 100) + '%' : '—', 'Em desconto', rs(R.ds) + ' no mês')}</div>
<h2>Vendas por dia</h2>${svgBarras(R.s.map(x => x.g), R.s.map((x, i) => i % 3 === 0 ? x.d.slice(8) : ''), 760, 170, '#1aa6b7', rs)}
<div class="dest"><div>Melhor dia do mês<b>${R.melhorDia ? dm(R.melhorDia.d) + ' · ' + rs(R.melhorDia.g) : '—'}</b></div><div>Dia da semana mais forte<b>${DIAS_N[R.melhorD]}</b>${R.piorD >= 0 ? `<span class="sub">mais fraco: ${DIAS_N[R.piorD]}</span>` : ''}</div><div>Horário de pico<b>${R.pico}h às ${R.pico + 1}h</b><span class="sub">últimas 4 semanas</span></div></div>
<h2>Venda média por dia da semana</h2>${svgBarras(R.semM, ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], 520, 150, '#0b3c52', rs)}
${(() => { const f = c.hist.find(h => h.tipo === 'Funil iFood' && String(h.ate || '').slice(0, 7) === R.ym); if (!f) return ''; const F = funilCalc(f);
  return `<h2>Seu funil no iFood (${dm(f.de)} a ${dm(f.ate)})</h2><table style="width:100%;border-collapse:collapse;font-size:13px">${F.etapas.map((e, i) => `<tr style="border-bottom:1px solid #e3edf1"><td style="padding:6px 0"><b>${e.nome}</b></td><td style="text-align:right">${n0(e.q)}</td><td style="text-align:right;color:#5b6b75">${i ? pctS(e.seq) + ' da etapa anterior' : ''}</td><td style="text-align:right;color:#5b6b75">${i ? 'referência ' + pctS(e.ref) : ''}</td></tr>`).join('')}</table>${F.gargalo ? `<p style="font-size:13.5px">Maior oportunidade: <b>${F.gargalo.nome.toLowerCase()}</b>. Chegando na referência, seriam cerca de <b>${n0(F.gargalo.ganhoN)} pedidos a mais</b> no mesmo período.</p>` : ''}`; })()}
${R.recs.length ? `<h2>O que trabalhamos juntos no mês</h2>${R.recs.map(h => `<div class="rec"><b>${esc(String(h.pilar || '').split(' (')[0])}</b> · ${new Date(h.em).toLocaleDateString('pt-BR')}<br>${esc(h.nota || '')}${h.resultado === 'funcionou' && h.efeito != null ? `<br><span class="pos">Resultado: vendas ${pct(h.efeito)} na semana seguinte</span>` : ''}</div>`).join('')}` : ''}
${passos.length ? `<h2>Próximos passos</h2><ul>${passos.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
<footer>Dados de vendas registrados nos pedidos operados pela Órion. Qualquer dúvida, fale com o seu CS.</footer></main></body></html>`;
  }
  function relatorio(c) {
    const meses = [...new Set(c.serie.map(x => x.d.slice(0, 7)))].filter(m => c.serie.filter(x => x.d.slice(0, 7) === m).length >= 10).reverse();
    if (!meses.length) return toast('Ainda não há vendas suficientes para um relatório.', 'error');
    const padrao = meses.find(m => dadosMes(c, m).completo) || meses[0];
    const sugest = R => { const L = []; if (R.piorD >= 0) L.push(`Trabalhar a ${DIAS_N[R.piorD]}, o dia mais fraco: uma promoção ou combo só nesse dia.`); if (R.ds && R.g && R.ds / (R.g + R.ds) > 0.15) L.push('Revisar os descontos: mais de 15% das vendas foi em desconto.'); L.push('Manter o cardápio com fotos e descrições revisadas e 4 produtos na categoria Queridinhos.'); return L.join('\n'); };
    const dlg = openModal({ title: 'Relatório do mês · ' + c.nome, wide: true, body: `
      <div class="cp-grid2"><label class="field"><span>Mês</span><select class="input" id="rl-m">${meses.map(m => `<option value="${m}" ${m === padrao ? 'selected' : ''}>${MESES[+m.slice(5) - 1]} de ${m.slice(0, 4)}${dadosMes(c, m).completo ? '' : ' (parcial)'}</option>`).join('')}</select></label><div id="rl-res" class="small" style="align-self:end"></div></div>
      <label class="field" style="margin-top:8px"><span>Mensagem de abertura (opcional)</span><textarea class="input" id="rl-msg" rows="2" placeholder="Ex.: Oi, Marcos! Segue o resumo do mês. Foi um mês de crescimento, parabéns!"></textarea></label>
      <label class="field" style="margin-top:8px"><span>Próximos passos (um por linha)</span><textarea class="input" id="rl-p" rows="4"></textarea></label>
      <p class="small muted">O relatório mostra só os números deste cliente (vendas, pedidos, ticket, desconto, dias e horários) e as recomendações dele. Não aparecem nota de saúde, faixa, uso do espaço nem dados de outros clientes.</p>`,
      actions: [{ label: 'Fechar', cls: 'ghost' }, { label: 'Copiar resumo para WhatsApp', cls: 'ghost', onClick: async () => { const R = dadosMes(c, $('#rl-m', dlg).value), vg = R.ga ? R.g / R.ga - 1 : null, P_ = $('#rl-p', dlg).value.split('\n').map(x => x.trim()).filter(Boolean);
          const t = `${$('#rl-msg', dlg).value.trim() ? $('#rl-msg', dlg).value.trim() + '\n\n' : ''}*${c.nome} · ${MESES[+R.ym.slice(5) - 1]}${R.completo ? '' : ' (até ' + dm(R.ate) + ')'}*\nVendas: ${rs(R.g)}${vg == null ? '' : ` (${pct(vg)} vs mês anterior)`}\nPedidos: ${n0(R.n)} · Ticket médio: ${rs(R.t)}\nDia mais forte: ${DIAS_N[R.melhorD]} · Pico: ${R.pico}h${P_.length ? '\n\n*Próximos passos*\n' + P_.map(x => '• ' + x).join('\n') : ''}`;
          try { await navigator.clipboard.writeText(t); toast('Resumo copiado. Cole no WhatsApp do cliente.', 'ok'); } catch (e) { toast('Não consegui copiar automaticamente.', 'error'); }
          await salvar({ cliente: chaveC(c), cliente_nome: c.nome, cliente_erp: c.id, hub: c.unidade, tipo: 'Relatório', nota: 'Resumo do mês ' + R.ym + ' enviado por WhatsApp.' }).catch(() => {}); return false; } },
        { label: 'Abrir relatório', cls: 'primary', onClick: async () => { const R = dadosMes(c, $('#rl-m', dlg).value), P_ = $('#rl-p', dlg).value.split('\n').map(x => x.trim()).filter(Boolean);
          const w = window.open('', '_blank'); if (!w) { toast('O navegador bloqueou a janela. Libere pop-ups para o Kairos.', 'error'); return false; }
          w.document.open(); w.document.write(htmlRelatorio(c, R, P_, $('#rl-msg', dlg).value.trim())); w.document.close();
          await salvar({ cliente: chaveC(c), cliente_nome: c.nome, cliente_erp: c.id, hub: c.unidade, tipo: 'Relatório', nota: 'Relatório de resultados de ' + R.ym + ' gerado.' }).catch(() => {}); carregar(); } }] });
    const atual = () => { const R = dadosMes(c, $('#rl-m', dlg).value); $('#rl-res', dlg).innerHTML = `<b>${rs(R.g)}</b> · ${n0(R.n)} pedidos · ticket ${rs(R.t)}${R.ga ? ` · ${pct(R.g / R.ga - 1)} vs mês anterior` : ''}`; $('#rl-p', dlg).value = sugest(R); };
    $('#rl-m', dlg).onchange = atual; atual();
  }

  // ---------- análise de cardápio pela IA ----------
  function comprimir(file) { return new Promise((ok, erro) => { const fr = new FileReader(); fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1100 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/jpeg', 0.78)); }; im.onerror = erro; im.src = fr.result; }; fr.onerror = erro; fr.readAsDataURL(file); }); }
  function cardapio(c) {
    let imgs = [];
    const R = dadosMes(c, FECH.slice(0, 7)), sem = c.serie.slice(-56), sm = [0, 0, 0, 0, 0, 0, 0], q = [0, 0, 0, 0, 0, 0, 0]; sem.forEach(x => { const w = new Date(x.d + 'T12:00:00').getDay(); sm[w] += x.g; q[w]++; });
    const med = sm.map((v, i) => q[i] ? v / q[i] : 0), hs = Array(24).fill(0); c.lojas.forEach(l => (l.horas || []).forEach((v, h) => { hs[h] += v; }));
    const numeros = { g30: rs(c.g30), n30: n0(c.n30), ticket: rs(c.ticket), desc: c.desc == null ? '—' : Math.round(c.desc * 100) + '%', var: pct(c.v), forte: DIAS_N[med.indexOf(Math.max(...med))], fraco: DIAS_N[med.indexOf(Math.min(...med.filter((v, i) => q[i])))], pico: hs.indexOf(Math.max(...hs)) + 'h' };
    const dlg = openModal({ title: 'Análise de cardápio com IA · ' + c.nome, wide: true, body: `<div id="ca-in">
      <p class="small muted" style="margin-top:0">Abra a loja no iFood, copie o cardápio (categorias, itens, descrições e preços) e cole aqui. Se quiser, anexe até 3 prints (capa, vitrine, categorias). Vão junto só os números deste cliente: ${esc(numeros.g30)} em 30 dias, ticket ${esc(numeros.ticket)}, desconto ${esc(numeros.desc)}, dia mais forte ${esc(numeros.forte)}, mais fraco ${esc(numeros.fraco)}.</p>
      <label class="field"><span>Cardápio</span><textarea class="input" id="ca-txt" rows="9" placeholder="Cole aqui o cardápio copiado do iFood"></textarea></label>
      <label class="field" style="margin-top:8px"><span>Prints (opcional, até 3)</span><input class="input" type="file" id="ca-img" accept="image/png,image/jpeg,image/webp" multiple></label><div id="ca-prev" class="small muted"></div>
      <label class="field" style="margin-top:8px"><span>Algo que a IA deve saber (opcional)</span><input class="input" id="ca-obs" placeholder="Ex.: o cliente não quer dar desconto; o forte é encomenda de bolo inteiro"></label></div>
      <div id="ca-out"></div>`,
      actions: [{ label: 'Fechar', cls: 'ghost' }, { label: 'Analisar', cls: 'primary', onClick: async (d) => {
        const txt = $('#ca-txt', dlg).value.trim(); if (!txt && !imgs.length) { toast('Cole o cardápio ou anexe um print.', 'error'); return false; }
        const out = $('#ca-out', dlg); out.innerHTML = '<p class="small muted">Analisando o cardápio… leva de 20 a 60 segundos.</p>';
        let j; try { j = await apiPost('cscardapio', { cliente: c.nome, cardapio: txt, imagens: imgs, obs: $('#ca-obs', dlg).value.trim(), numeros }); } catch (e) { out.innerHTML = `<p class="small" style="color:#b42318">${esc(e.message)}</p>`; return false; }
        $('#ca-in', dlg).hidden = true; mostrar(j); return false; } }] });
    $('#ca-img', dlg).onchange = async e => { imgs = []; for (const f of [...e.target.files].slice(0, 3)) { try { imgs.push(await comprimir(f)); } catch (er) { } } $('#ca-prev', dlg).innerHTML = imgs.map(u => `<img src="${u}" style="height:70px;border-radius:8px;margin:6px 6px 0 0">`).join('') + (e.target.files.length > 3 ? '<br>Só os 3 primeiros vão para a análise.' : ''); };
    function mostrar(j) {
      const btPrim = dlg.querySelector('.modal-foot .btn.primary'); if (btPrim) btPrim.hidden = true;
      const P_ = j.pontos || [], cor = { 1: 'rd', 2: 'am', 3: '' }, nome = { 1: 'fazer já', 2: 'em seguida', 3: 'depois' };
      $('#ca-out', dlg).innerHTML = `<div class="cp-box" style="margin-bottom:12px"><h3>Resumo</h3><p style="margin:0">${esc(j.resumo || '')}</p></div>
        ${j.recomendacao_da_semana ? `<div class="cp-box" style="border-left:4px solid #1aa6b7;margin-bottom:12px"><h3>Recomendação da semana · ${esc(j.recomendacao_da_semana.pilar)}</h3><p style="margin:0 0 8px">${esc(j.recomendacao_da_semana.texto)}</p><button class="btn small primary" data-reg="s">Registrar esta recomendação</button></div>` : ''}
        <h3 style="font-size:14px;margin:12px 0 8px">Todos os pontos</h3><ul class="cp-tl">${P_.map((p, i) => `<li><span class="cp-tag ${cor[p.prioridade]}">${nome[p.prioridade]}</span> <b>${esc(p.pilar)}</b><br><span class="muted">${esc(p.o_que_vi)}</span><br>${esc(p.recomendacao)}<br><button class="btn small ghost" data-reg="${i}" style="margin-top:6px">Registrar como recomendação</button></li>`).join('')}</ul>
        ${(j.conferir || []).length ? `<h3 style="font-size:14px;margin:12px 0 6px">Conferir no iFood</h3><ul>${j.conferir.map(x => `<li class="small">${esc(x)}</li>`).join('')}</ul>` : ''}
        <div class="cp-a-bt" style="margin-top:10px"><button class="btn small ghost" id="ca-copia">Copiar a análise</button><button class="btn small ghost" id="ca-nova">Nova análise</button></div>
        <p class="small muted">Análise feita pela IA a partir do que foi colado: confira antes de mandar ao cliente.</p>`;
      dlg.querySelectorAll('[data-reg]').forEach(b => b.onclick = () => { const x = b.dataset.reg === 's' ? j.recomendacao_da_semana : { pilar: P_[+b.dataset.reg].pilar, texto: P_[+b.dataset.reg].recomendacao }; dlg.close(); recomendar(c, x); });
      $('#ca-copia', dlg).onclick = async () => { const t = `Análise do cardápio · ${c.nome}\n\n${j.resumo || ''}\n\n${j.recomendacao_da_semana ? 'Principal agora (' + j.recomendacao_da_semana.pilar + '): ' + j.recomendacao_da_semana.texto + '\n\n' : ''}${P_.map(p => `• ${p.pilar}: ${p.recomendacao}`).join('\n')}`; try { await navigator.clipboard.writeText(t); toast('Análise copiada.', 'ok'); } catch (e) { toast('Não consegui copiar.', 'error'); } };
      $('#ca-nova', dlg).onclick = () => { $('#ca-in', dlg).hidden = false; $('#ca-out', dlg).innerHTML = ''; if (btPrim) btPrim.hidden = false; };
    }
  }

  // ---------- funil do iFood (método da Calculadora de Funil da Órion: referência "cardápio perfeito") ----------
  const ETAPAS = [
    { k: 'visitas', nome: 'Visitas' },
    { k: 'visualizacoes', nome: 'Visualizações', ref: 0.45, pilar: 'Pré-clique (capa, nome, avaliação)', dica: 'Quem vê a loja na lista não entra: trabalhe capa, logo, nome, nota, tempo e taxa de entrega (entrega grátis até 3 km).' },
    { k: 'sacola', nome: 'Sacola', ref: 0.40, pilar: 'Fotos', dica: 'Quem entra não põe na sacola: fotos, descrições, organização do cardápio, combos e a categoria Queridinhos.' },
    { k: 'revisao', nome: 'Revisão', ref: 0.8889, pilar: 'Entrega e preço', dica: 'Quem põe na sacola desiste antes de revisar: confira pedido mínimo, taxa de entrega e preço total.' },
    { k: 'concluidos', nome: 'Concluídos', ref: 0.75, pilar: 'Promoção', dica: 'Quem revisa não conclui: taxa e tempo de entrega no fechamento, cupom ou desconto no checkout.' }];
  const pctS = v => v == null || !isFinite(v) ? '—' : (v * 100).toFixed(1).replace('.', ',') + '%';
  function funilCalc(f) {
    const q = ETAPAS.map(e => +f[e.k] || 0), seq = q.map((v, i) => i ? (q[i - 1] ? v / q[i - 1] : null) : 1);
    const conv = r => r.reduce((a, x) => a * x, q[0]);
    const etapas = ETAPAS.map((e, i) => ({ ...e, q: q[i], seq: seq[i], tot: q[0] ? q[i] / q[0] : null }));
    let gargalo = null;
    for (let i = 1; i < 5; i++) { if (seq[i] == null || seq[i] >= ETAPAS[i].ref) continue; const sim = seq.slice(1).map((x, j) => j + 1 === i ? ETAPAS[i].ref : (x || 0)); const ganhoN = conv(sim) - q[4];
      if (!gargalo || ganhoN > gargalo.ganhoN) gargalo = { ...etapas[i], ganhoN, potencial: ETAPAS[i].ref / seq[i] }; }
    return { etapas, gargalo, convTotal: q[0] ? q[4] / q[0] : null };
  }
  function boxFunil(c) {
    if (!c.funil) return `<div class="cp-box"><h3>Funil do iFood</h3><p class="small muted" style="margin:0 0 8px">Sem leitura ainda. Peça ao cliente o print do funil do Portal do Parceiro (Desempenho) e lance aqui.</p><button class="btn small primary" id="fc-fn">Lançar funil do iFood</button></div>`;
    const f = c.funil, F = funilCalc(f), mx = Math.max(1, F.etapas[0].q);
    return `<div class="cp-box"><h3>Funil do iFood · ${dm(f.de)} a ${dm(f.ate)}${f.nota ? ` · nota ${String(f.nota).replace('.', ',')}` : ''}</h3>
      <div style="display:grid;gap:5px">${F.etapas.map((e, i) => `<div style="display:grid;grid-template-columns:100px 1fr 150px;gap:8px;align-items:center;font-size:12.5px"><b>${e.nome}</b><div class="cp-bar" style="height:12px"><i style="width:${Math.max(2, e.q / mx * 100)}%;background:${i && e.seq < e.ref ? (F.gargalo && F.gargalo.k === e.k ? BOLA.vermelho : BOLA.amarelo) : '#1aa6b7'}"></i></div><span>${n0(e.q)}${i ? ` · ${pctS(e.seq)} <span class="muted">(ref. ${pctS(e.ref)})</span>` : ''}</span></div>`).join('')}</div>
      <p class="small" style="margin:8px 0 4px">Conversão total: <b>${pctS(F.convTotal)}</b> (cardápio perfeito: 12%).${F.gargalo ? ` Gargalo: <b>${F.gargalo.nome.toLowerCase()}</b>. Chegando na referência: <b>+${n0(F.gargalo.ganhoN)} pedidos</b> no período${c.ticket ? ` (≈ ${rs(F.gargalo.ganhoN * c.ticket)})` : ''}.` : ' Todas as etapas na referência ou acima. 👏'}</p>
      ${F.gargalo ? `<p class="small muted" style="margin:0 0 8px">${esc(F.gargalo.dica)}</p>` : ''}
      <div class="cp-a-bt">${F.gargalo ? `<button class="btn small primary" id="fc-fn-rec">Registrar recomendação (${esc(F.gargalo.pilar.split(' (')[0])})</button>` : ''}<button class="btn small ghost" id="fc-fn">Lançar nova leitura</button></div></div>`;
  }
  function lancarFunil(c) {
    const ult = c.funil || {};
    const dlg = openModal({ title: 'Funil do iFood · ' + c.nome, wide: true, body: `
      <p class="small muted" style="margin-top:0">No Portal do Parceiro do iFood, em Desempenho, copie os números do funil do período. Comparamos com a referência da Calculadora de Funil da Órion (cardápio perfeito).</p>
      <div class="cp-grid2"><label class="field"><span>De</span><input class="input" type="date" id="fn-de" value="${addD(FECH, -29)}"></label><label class="field"><span>Até</span><input class="input" type="date" id="fn-ate" value="${FECH}"></label></div>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:8px">${ETAPAS.map(e => `<label class="field"><span>${e.nome}</span><input class="input" type="number" min="0" id="fn-${e.k}" placeholder="${ult[e.k] || ''}"></label>`).join('')}</div>
      <div class="cp-grid2" style="margin-top:8px"><label class="field"><span>Nota da loja (opcional)</span><input class="input" type="number" step="0.1" min="1" max="5" id="fn-nota" placeholder="4,8"></label><label class="field"><span>Observação (opcional)</span><input class="input" id="fn-obs" placeholder="Ex.: loja ficou fechada 2 dias"></label></div>
      <div id="fn-prev" style="margin-top:10px"></div>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Salvar leitura', cls: 'primary', onClick: async () => {
        const v = Object.fromEntries(ETAPAS.map(e => [e.k, +$('#fn-' + e.k, dlg).value || 0])); if (!v.visitas || !v.concluidos) { toast('Preencha pelo menos visitas e concluídos.', 'error'); return false; }
        if (ETAPAS.some((e, i) => i && v[e.k] > v[ETAPAS[i - 1].k])) { toast('Cada etapa precisa ser menor ou igual à anterior.', 'error'); return false; }
        const nota = parseFloat(String($('#fn-nota', dlg).value).replace(',', '.'));
        if (await salvar({ cliente: chaveC(c), cliente_nome: c.nome, cliente_erp: c.id, hub: c.unidade, tipo: 'Funil iFood', de: $('#fn-de', dlg).value, ate: $('#fn-ate', dlg).value, ...v, nota: isFinite(nota) ? nota : null, obs: $('#fn-obs', dlg).value.trim() }) === false) return false;
        toast('Funil salvo.', 'ok'); await carregar(); ficha(porId(c.id)); } }] });
    const prev = () => { const v = Object.fromEntries(ETAPAS.map(e => [e.k, +$('#fn-' + e.k, dlg).value || 0])); if (!v.visitas || !v.concluidos) { $('#fn-prev', dlg).innerHTML = ''; return; } const F = funilCalc(v);
      $('#fn-prev', dlg).innerHTML = `<p class="small" style="margin:0">Conversão ${pctS(F.convTotal)} · ${F.etapas.slice(1).map(e => `${e.nome} ${pctS(e.seq)}${e.seq < e.ref ? ' ⚠' : ''}`).join(' · ')}${F.gargalo ? `<br><b>Gargalo: ${F.gargalo.nome.toLowerCase()}</b> (+${n0(F.gargalo.ganhoN)} pedidos chegando na referência)` : ''}</p>`; };
    dlg.querySelectorAll('input[type=number]').forEach(i => i.oninput = prev);
  }
  // ---------- registros (Kairos: cs_contatos) ----------
  async function salvar(rec) { if (!PODE()) { toast('Registrar é do CS. Peça acesso de edição ao CS no Kairos.', 'error'); return false; } const se = Store.getSession() || {}; await Store.save('cs_contatos', { por: se.email || (se.user && se.user.email) || '', em: new Date().toISOString(), ...rec }); return true; }
  function janela(c, de, dias) { const s = c.serie.filter(x => x.d >= de && x.d < addD(de, dias)); const g = s.reduce((a, x) => a + x.g, 0), n = s.reduce((a, x) => a + x.n, 0); return { g, n, t: n ? g / n : null, dias: s.length }; }
  function recomendar(c, pre) {
    pre = pre || {}; let pil = pre.pilar || '';
    const dlg = openModal({ title: 'Recomendação para ' + c.nome, wide: true, body: `
      <p class="small muted" style="margin-top:0">1 ponto de melhoria por semana (Processo de Performance de vendas). Últimos 7 dias: <b>${rs(c.g7)}</b> · ${n0(c.n7)} pedidos · ticket ${rs(c.n7 ? c.g7 / c.n7 : null)} · ${pct(c.v)} na semana.</p>
      <span class="small" style="font-weight:600">Pilar</span><div class="cp-pil">${PILARES.map(p => `<button type="button" data-p="${esc(p)}" class="${p === pil ? 'on' : ''}">${esc(p)}</button>`).join('')}</div>
      <label class="field"><span>O que foi recomendado</span><textarea class="input" id="rc-txt" rows="4" placeholder="Ex.: criar combo de 2 brownies + bebida a R$ 29,90 e destacar na categoria Queridinhos">${esc(pre.texto || '')}</textarea></label>
      <div class="cp-grid2" style="margin-top:8px"><label class="field"><span>Como foi passada</span><select class="input" id="rc-canal">${['WhatsApp', 'Ligação', 'Reunião', 'E-mail', 'Visita'].map(t => `<option>${t}</option>`).join('')}</select></label>
      <label class="field"><span>Conferir o efeito em</span><input class="input" type="date" id="rc-conf" value="${addD(HOJE, 7)}"></label></div>
      <p class="small muted">No dia marcado a recomendação volta para a fila com a comparação da semana antes e da semana depois.</p>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Registrar', cls: 'primary', onClick: async () => {
        const txt = $('#rc-txt', dlg).value.trim(); if (!pil || !txt) { toast('Escolha o pilar e escreva a recomendação.', 'error'); return false; }
        const ok = await salvar({ cliente: chaveC(c), cliente_nome: c.nome, cliente_erp: c.id, hub: c.unidade, tipo: 'Recomendação', pilar: pil, canal: $('#rc-canal', dlg).value, nota: txt.slice(0, 1000), conferir_em: $('#rc-conf', dlg).value || addD(HOJE, 7),
          base: { de: addD(FECH, -6), g: c.g7, n: c.n7 } });
        if (ok === false) return false; toast('Recomendação registrada. Volta para conferir em ' + dm($('#rc-conf', dlg).value) + '.', 'ok'); carregar(); } }] });
    dlg.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { pil = b.dataset.p; dlg.querySelectorAll('[data-p]').forEach(x => x.classList.toggle('on', x === b)); });
  }
  function conferir(c, h) {
    const ini = String(h.em).slice(0, 10), antes = h.base && h.base.g != null ? { g: h.base.g, n: h.base.n, t: h.base.n ? h.base.g / h.base.n : null } : janela(c, addD(ini, -7), 7), depois = janela(c, addD(ini, 1), 7);
    const ef = antes.g ? depois.g / antes.g - 1 : null, incompleto = depois.dias < 7;
    const dlg = openModal({ title: 'Funcionou? ' + c.nome, wide: true, body: `
      <p class="small"><b>${esc(h.pilar || '')}</b> · ${new Date(h.em).toLocaleDateString('pt-BR')} · ${esc(h.canal || '')}<br>${esc(h.nota || '')}</p>
      <div class="cp-cmp"><div><small>Vendas</small><b>${rs(antes.g)} → ${rs(depois.g)}</b><span class="cp-ef ${ef > 0 ? 'pos' : ef < 0 ? 'neg' : ''}">${pct(ef)}</span></div>
        <div><small>Pedidos</small><b>${n0(antes.n)} → ${n0(depois.n)}</b><span class="cp-ef">${pct(antes.n ? depois.n / antes.n - 1 : null)}</span></div>
        <div><small>Ticket</small><b>${rs(antes.t)} → ${rs(depois.t)}</b><span class="cp-ef">${pct(antes.t && depois.t ? depois.t / antes.t - 1 : null)}</span></div></div>
      <p class="small muted">Semana antes da recomendação contra os 7 dias seguintes${incompleto ? ` (só ${depois.dias} dias completos até agora)` : ''}. Venda de fora (sazonalidade, feriado) também pesa: use o seu julgamento.</p>
      <label class="field"><span>Observação (opcional)</span><input class="input" id="cf-obs" placeholder="Ex.: cliente aplicou só no fim de semana"></label>`,
      actions: [{ label: 'Ainda não aplicou', cls: 'ghost', onClick: async () => { await Store.save('cs_contatos', { ...h, conferir_em: addD(HOJE, 7) }); toast('Volta para conferir em 7 dias.'); carregar(); } },
        ...[['Não mudou', 'nao_mudou'], ['Piorou', 'piorou'], ['Funcionou', 'funcionou']].map(([l, r]) => ({ label: l, cls: r === 'funcionou' ? 'primary' : 'ghost', onClick: async () => {
          if (!PODE()) { toast('Só o CS registra.', 'error'); return false; }
          await Store.save('cs_contatos', { ...h, resultado: r, efeito: ef, depois: { g: depois.g, n: depois.n }, conferido_em: new Date().toISOString(), obs_resultado: $('#cf-obs', dlg).value.trim() });
          toast('Resultado registrado.', 'ok'); carregar(); } }))] });
  }
  function agendar(c) {
    const dlg = openModal({ title: 'Agendar contato · ' + c.nome, body: `
      <label class="field"><span>Quando</span><input class="input" type="date" id="ag-d" value="${addD(HOJE, Math.min(7, CAD[c.faixa]))}"></label>
      <label class="field" style="margin-top:8px"><span>Para quê</span><input class="input" id="ag-t" placeholder="Ex.: reunião de resultados do mês; levar proposta de mais espaço"></label>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Agendar', cls: 'primary', onClick: async () => { const d = $('#ag-d', dlg).value, t = $('#ag-t', dlg).value.trim(); if (!d || !t) { toast('Preencha a data e o motivo.', 'error'); return false; }
        if (await salvar({ cliente: chaveC(c), cliente_nome: c.nome, cliente_erp: c.id, hub: c.unidade, tipo: 'Agendado', para_em: d, nota: t, feito: false }) === false) return false; toast('Agendado para ' + dm(d) + '.', 'ok'); carregar(); } }] });
  }
  function feitoAgenda(c, h) {
    const dlg = openModal({ title: 'Como foi? ' + c.nome, body: `<p class="small muted" style="margin-top:0">${esc(h.nota || '')}</p>
      <label class="field"><span>Tipo</span><select class="input" id="fa-t">${['Ligação', 'WhatsApp', 'Reunião', 'E-mail', 'Visita'].map(t => `<option>${t}</option>`).join('')}</select></label>
      <label class="field" style="margin-top:8px"><span>O que foi conversado</span><textarea class="input" id="fa-n" rows="3"></textarea></label>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Registrar', cls: 'primary', onClick: async () => { if (await salvar({ cliente: chaveC(c), cliente_nome: c.nome, cliente_erp: c.id, hub: c.unidade, tipo: $('#fa-t', dlg).value, nota: $('#fa-n', dlg).value.trim() || h.nota }) === false) return false;
        await Store.save('cs_contatos', { ...h, feito: true, feito_em: new Date().toISOString() }); toast('Contato registrado.', 'ok'); carregar(); } }] });
  }

  async function upsell(c) { // abre (ou reabre) a oportunidade de upsell no CRM, com o motivo em números
    if (!Store.podeEditar('crm')) return toast('Criar oportunidade no CRM pede acesso de edição ao CRM.', 'error');
    const id = 'upsell-' + c.id.replace(/[^a-z0-9]/gi, '').slice(0, 24) + '-' + HOJE.slice(0, 7).replace('-', '');
    const ja = await Store.get('crm', id).catch(() => null); if (ja) { location.href = 'crm.html?id=' + encodeURIComponent(id); return; }
    const se = Store.getSession() || {}, eu = se.email || (se.user && se.user.email) || '';
    await Store.save('crm', { id, titulo: 'Upsell · ' + c.nome, empresa: { nome: c.nome }, contatos: c.cad ? [{ nome: c.cad.nome_cliente || '', telefone: c.cad.telefone || '', email: c.cad.email || '' }] : [], etapa: 'Sem contato', fonte: 'Upsell (CS)', criado_em: new Date().toISOString(), responsavel: eu,
      historico: [{ etapa: 'Sem contato', em: new Date().toISOString(), por: eu }], observacoes: `Vendas 30 dias: ${rs(c.g30)} (${c.uso != null ? Math.round(c.uso * 100) + '% do limite de ' + rs(c.limite) : 'sem limite'}). Plano: ${c.ctr ? c.ctr.plano : '—'}${c.area ? ', ' + c.area + ' freezer' : ''}. Sugestões: mais espaço, novo hub, Abastecimento Parceiro, placa na porta.` });
    await salvar({ cliente: chaveC(c), cliente_nome: c.nome, cliente_erp: c.id, hub: c.unidade, tipo: 'Outro', nota: 'Oportunidade de upsell aberta no CRM.' }).catch(() => {});
    toast('Oportunidade de upsell criada no CRM.', 'ok'); location.href = 'crm.html?id=' + encodeURIComponent(id);
  }
  // ---------- ficha do cliente ----------
  function ficha(c) {
    if (!c) return;
    const u = c.serie.filter(x => x.d >= addD(FECH, -55)), sem = [0, 0, 0, 0, 0, 0, 0], qtd = [0, 0, 0, 0, 0, 0, 0];
    u.forEach(x => { const w = new Date(x.d + 'T12:00:00').getDay(); sem[w] += x.g; qtd[w]++; });
    const horas = Array(24).fill(0); c.lojas.forEach(l => (l.horas || []).forEach((n, h) => { horas[h] += n; }));
    const mm7 = c.serie.map((x, i) => { const a = c.serie.slice(Math.max(0, i - 6), i + 1); return a.reduce((s, y) => s + y.g, 0) / a.length; });
    const meses = c.erp ? Object.entries(c.erp.fat || {}).sort() : [];
    const info = infoDe(c), ct = c.ctr;
    const tl = c.hist.slice(0, 25).map(h => `<li><b>${esc(h.tipo)}</b>${h.pilar ? ' · ' + esc(h.pilar) : ''} · ${h.tipo === 'Agendado' ? 'para ' + dm(h.para_em) + (h.feito ? ' ✓' : '') : new Date(h.em).toLocaleDateString('pt-BR')} · ${esc(String(h.por || '').split('@')[0])}
      ${h.tipo === 'Funil iFood' ? `<br>${dm(h.de)} a ${dm(h.ate)}: ${n0(h.visitas)} visitas → ${n0(h.concluidos)} concluídos${h.nota ? ' · nota ' + String(h.nota).replace('.', ',') : ''}` : h.nota ? `<br>${esc(String(h.nota).slice(0, 220))}` : ''}${h.tipo === 'Recomendação' ? `<br>${h.resultado ? `Resultado: <span class="cp-ef ${h.resultado === 'funcionou' ? 'pos' : h.resultado === 'piorou' ? 'neg' : ''}">${h.resultado.replace('_', ' ')}</span> · vendas ${pct(h.efeito)}` : `<span class="muted">conferir em ${dm(h.conferir_em)}</span> <button class="btn small ghost" data-cf="${esc(h.id)}">Conferir agora</button>`}` : ''}</li>`).join('');
    const dlg = openModal({ title: c.nome, wide: true, body: `
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px"><span class="cp-tag">Faixa ${c.faixa}</span><span class="cp-tag ${c.estado === 'parada' || c.estado === 'queda' ? 'rd' : c.estado === 'alta' ? 'ok' : ''}">${c.estado}</span>${ct ? `<span class="cp-tag az">${esc(ct.plano || '')}</span>` : ''}${c.unidade ? `<span class="cp-tag">${esc(c.unidade)}</span>` : ''}${c.ligacao === 'sugerida' ? '<span class="cp-tag am" title="Loja ligada ao cliente pelo nome; confirme no ERP (apelidos da AWFood)">ligação pelo nome</span>' : ''}${c.semCliente ? '<span class="cp-tag am">sem cliente no ERP</span>' : ''}</div>
      <div class="cp-box" style="margin-bottom:12px;border-left:4px solid ${BOLA[c.cor]}"><h3>Saúde ${c.saude} de 100 · ${c.cor}${c.recuperado ? ' · recuperado' : ''}</h3>
        <div style="display:grid;gap:6px">${c.saudeP.map(x => `<div style="display:grid;grid-template-columns:170px 90px 1fr;gap:10px;align-items:center;font-size:12.5px"><b>${esc(x.nome)}</b>${x.max ? `<div class="cp-bar" title="${x.pts} de ${x.max}"><i style="width:${Math.round(x.pts / x.max * 100)}%;background:${x.pts / x.max >= 0.7 ? BOLA.verde : x.pts / x.max >= 0.4 ? BOLA.amarelo : BOLA.vermelho}"></i></div>` : '<span></span>'}<span>${esc(x.txt)}${x.max && x.pts / x.max < 0.7 ? ` <span class="muted">→ ${esc(x.dica)}</span>` : ''}</span></div>`).join('')}</div></div>
      <div class="cp-a-bt" style="margin-bottom:12px"><button class="btn small primary" id="fc-rec">Registrar recomendação</button><button class="btn small ghost" id="fc-ag">Agendar</button><button class="btn small ghost" id="fc-rel">Relatório do mês</button><button class="btn small ghost" id="fc-card">Analisar cardápio (IA)</button>${c.limite ? '<button class="btn small ghost" id="fc-up">Abrir upsell no CRM</button>' : ''}${info ? `<span id="fc-cta">${Dash.acoesHTML(info)}</span>` : ''}</div>
      <div class="cp-k-row">${[['Vendas 7 dias', rs(c.g7), pct(c.v) + ' na semana'], ['Vendas 30 dias', rs(c.g30), n0(c.n30) + ' pedidos'], ['Ticket médio', rs(c.ticket), '30 dias'], ['Desconto', c.desc == null ? '—' : Math.round(c.desc * 100) + '%', rs(c.ds30) + ' em 30 dias'], ['Preparo', c.prep ? c.prep.toFixed(0) + ' min' : '—', 'do pedido até pronto'], ['Uso do espaço', c.uso != null ? Math.round(c.uso * 100) + '%' : '—', c.limite ? 'limite ' + rs(c.limite) : 'sem limite (DK ou sem área)'], ...(c.hoje ? [['Hoje', n0(c.hoje), 'pedidos ao vivo']] : [])].map(([a, b, s]) => `<div class="cp-k est"><b style="font-size:20px">${b}</b><span>${a}</span><small>${s}</small></div>`).join('')}</div>
      <div style="height:230px;margin:6px 0 14px"><canvas id="fc-1"></canvas></div>
      <div class="cp-grid2"><div style="height:170px"><canvas id="fc-2"></canvas></div><div style="height:170px"><canvas id="fc-3"></canvas></div></div>
      <div class="cp-grid2" style="margin-top:14px">
        <div class="cp-box"><h3>Contrato</h3>${ct ? `<dl><dt>Contrato</dt><dd>${esc(ct.numero_contrato || '—')} · ${esc(ct.status || '')}</dd><dt>Plano</dt><dd>${esc(ct.plano || '—')}</dd><dt>Espaço</dt><dd>${c.area ? c.area + ' freezer' : '—'}</dd><dt>Mensalidade</dt><dd>${rs(ct.mensalidade)}</dd><dt>Início</dt><dd>${dm(ct.inicio)}${ct.inicio ? '/' + ct.inicio.slice(0, 4) : ''}</dd><dt>Vencimento</dt><dd>${ct.vencimento ? dm(ct.vencimento) + '/' + ct.vencimento.slice(0, 4) : '—'}</dd><dt>Reajuste</dt><dd>${ct.reajuste ? dm(ct.reajuste) + '/' + ct.reajuste.slice(0, 4) : '—'}</dd><dt>Aviso prévio</dt><dd>${ct.aviso ? 'pedido em ' + dm(ct.aviso) : 'não'}</dd></dl>${c.erp.contratos.length > 1 ? `<p class="small muted">+ ${c.erp.contratos.length - 1} outro(s) contrato(s)</p>` : ''}` : '<p class="small muted">Sem contrato ativo no ERP.</p>'}</div>
        <div class="cp-box"><h3>Faturamento por mês (faturas)</h3>${meses.length ? `<dl>${meses.map(([m, v]) => `<dt>${m.slice(5)}/${m.slice(0, 4)}</dt><dd>${rs(v)}</dd>`).join('')}</dl>` : '<p class="small muted">Sem faturas nos últimos meses.</p>'}
          <h3 style="margin-top:10px">Lojas</h3>${c.lojas.map(l => `<p class="small" style="margin:2px 0">${esc(l.loja)} <span class="muted">· ${esc(l.unidade || '')}${l.ligacao === 'sugerida' ? ' · ligada pelo nome' : ''}</span></p>`).join('') || '<p class="small muted">Nenhuma loja com pedidos na AWFood.</p>'}</div></div>
      <div style="margin-top:14px">${boxFunil(c)}</div>
      <h3 style="margin:16px 0 8px;font-size:14px">Histórico de contatos e recomendações</h3>${tl ? `<ul class="cp-tl">${tl}</ul>` : '<p class="small muted">Nenhum registro ainda. Comece por uma recomendação.</p>'}`,
      actions: [{ label: 'Fechar', cls: 'primary' }] });
    dlg.querySelector('#fc-rec').onclick = () => { dlg.close(); recomendar(c); };
    dlg.querySelector('#fc-ag').onclick = () => { dlg.close(); agendar(c); };
    dlg.querySelector('#fc-rel').onclick = () => { dlg.close(); relatorio(c); };
    dlg.querySelector('#fc-card').onclick = () => { dlg.close(); cardapio(c); };
    const ffn = dlg.querySelector('#fc-fn'); if (ffn) ffn.onclick = () => { dlg.close(); lancarFunil(c); };
    const ffr = dlg.querySelector('#fc-fn-rec'); if (ffr) ffr.onclick = () => { const F = funilCalc(c.funil); dlg.close(); recomendar(c, { pilar: F.gargalo.pilar, texto: '' }); };
    const fu = dlg.querySelector('#fc-up'); if (fu) fu.onclick = () => upsell(c);
    if (info) Dash.ligarAcoes(dlg.querySelector('#fc-cta'), info, () => carregar());
    dlg.querySelectorAll('[data-cf]').forEach(b => b.onclick = () => { dlg.close(); conferir(c, c.hist.find(h => h.id === b.dataset.cf)); });
    if (window.Chart) {
      new Chart(dlg.querySelector('#fc-1'), { data: { labels: c.serie.map(x => dm(x.d)), datasets: [{ type: 'bar', label: 'Vendas do dia', data: c.serie.map(x => Math.round(x.g)), backgroundColor: 'rgba(26,166,183,.35)', borderRadius: 2 }, { type: 'line', label: 'Média de 7 dias', data: mm7.map(Math.round), borderColor: '#0b3c52', borderWidth: 2, pointRadius: 0, tension: .3 }] },
        options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: x => x.dataset.label + ': ' + rs(x.raw) } } }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } }, y: { beginAtZero: true, ticks: { callback: v => rsK(v) } } } } });
      new Chart(dlg.querySelector('#fc-2'), { type: 'bar', data: { labels: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], datasets: [{ data: sem.map((s, i) => qtd[i] ? Math.round(s / qtd[i]) : 0), backgroundColor: '#0b3c52', borderRadius: 6 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, title: { display: true, text: 'Venda média por dia da semana (8 semanas)' }, tooltip: { callbacks: { label: x => rs(x.raw) } } }, scales: { y: { beginAtZero: true, ticks: { callback: v => rsK(v) } } } } });
      new Chart(dlg.querySelector('#fc-3'), { type: 'bar', data: { labels: horas.map((_, h) => h + 'h'), datasets: [{ data: horas, backgroundColor: '#1aa6b7', borderRadius: 3 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, title: { display: true, text: 'Pedidos por hora (28 dias)' } }, scales: { x: { ticks: { maxTicksLimit: 12 } }, y: { beginAtZero: true } } } });
    }
  }
  window.CSPerf = { ficha: id => ficha(porId(id)), recarregar: () => carregar(true) };
  carregar();
})();

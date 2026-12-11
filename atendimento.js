// Atendimento (Rôni de atendimento ao cliente) dentro do Kairos.
// Esta página só mostra e envia ações: quem decide, guarda e aplica as regras é o Órion 2027.
// O servidor do Kairos repassa cada chamada com o e-mail de quem está logado; nada de configuração passa por aqui.
(() => {
  if (window.SEM_ACESSO) return;
  const FR = document.body.dataset.frente === 'sdr' ? 'sdr' : 'cs';   // cs = clientes · sdr = leads do Comercial
  const A = { tab: 'conversas', conv: null };
  let cards = null;   // negociações do CRM, para ligar a conversa a um card
  const el = s => document.querySelector(s);
  const erro = e => { const m = String(e && e.message || e); const j = m.match(/\{.*\}/s); try { return j ? (JSON.parse(j[0]).message || m) : m; } catch { return m; } };
  const get = p => Store_api('atendimento/' + p);
  const post = (p, b) => Store_api('atendimento/' + p, { method: 'POST', body: JSON.stringify(b) });
  async function Store_api(path, opts = {}, de_novo = true) {
    const s = Store.settings(); const sess = Store.getSession();
    const r = await fetch(`${s.supabaseUrl}/rest/v1/${path}`, { ...opts, headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${sess?.access_token || ''}`, 'Content-Type': 'application/json' } });
    // sessão de 1 hora vencida: o Kairos renova sozinho quando carrega o perfil; aí tenta mais uma vez
    if (r.status === 401 && de_novo) { try { await Store.carregarPerfil(); } catch {} return Store_api(path, opts, false); }
    if (r.status === 401) { location.href = 'login.html'; throw new Error('Sessão expirada'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || ('Erro ' + r.status)); return j;
  }
  const hora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const tel = t => { const d = String(t || '').replace(/^55/, ''); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : t; };
  const SIT = { aberta: ['Com o Rôni', 'ok'], humano: ['Com o time', 'down'], encerrada: ['Encerrada', 'neutral'] };
  const aviso = (m, t) => (typeof toast === 'function' ? toast(m, t || 'info') : alert(m));

  async function tela() {
    document.querySelectorAll('[data-tab]').forEach(b => { b.className = 'btn small ' + (b.dataset.tab === A.tab ? 'primary' : 'ghost'); });
    let e;
    try { e = await get('estado?frente=' + FR); } catch (x) { el('#st').innerHTML = ''; el('#corpo').innerHTML = `<div class="card"><h2>Atendimento indisponível</h2><p class="muted">${esc(erro(x))}</p></div>`; return; }
    el('#st').innerHTML = [[e.humano, 'esperando o time', 'humano'], [e.rascunhos, 'rascunhos para aprovar', 'rasc'], [e.abertas, 'com o Rôni', 'aberta'], [e.base, 'respostas aprovadas', 'base']].map(([n, l, k]) => `<button type="button" class="card at-kpi" data-st="${k}"><b>${n}</b><span class="muted small">${l} →</span></button>`).join('')
      + `<div class="card"><b style="font-size:14px;line-height:28px">${e.modo === 'envio' ? 'Modo envio' : 'Modo rascunho'}</b><span class="muted small">${e.modo === 'envio' ? 'o Rôni responde direto' : 'você aprova cada resposta'}</span></div>`;
    el('#st').querySelectorAll('[data-st]').forEach(b => b.onclick = () => { const k = b.dataset.st;
      if (k === 'base') { A.tab = 'perguntas'; A.filtro = null; return tela(); }
      if (k === 'humano') return verConversas('esperando o time', c => c.situacao === 'humano');
      if (k === 'rasc') return verConversas('com rascunho para aprovar', c => c.rascunhos > 0);
      if (k === 'aberta') return verConversas('com o Rôni', c => c.situacao === 'aberta'); });
    if (A.tab !== 'conversas') A.filtro = null;
    ({ conversas, perguntas, caminhos, dados, ensaio })[A.tab]();
  }

  async function conversas() {
    const C = el('#corpo'); let L;
    try { L = await get('conversas?frente=' + FR); } catch (x) { C.innerHTML = `<div class="card"><p class="muted">${esc(erro(x))}</p></div>`; return; }
    if (!L.length) { C.innerHTML = `<div class="card"><h2 style="margin-top:0">Nenhuma conversa ainda</h2><p class="muted">${FR === 'sdr' ? 'As conversas com leads aparecem aqui quando alguém de um número que não é de cliente escrever. Enquanto o WhatsApp oficial não está ligado, dá para testar aqui mesmo, na aba Ensaio.' : 'As conversas dos clientes aparecem aqui. Enquanto o WhatsApp oficial não está ligado, dá para testar aqui mesmo, na aba Ensaio.'}</p><p><button class="btn small primary" data-ir="ensaio">Fazer um ensaio</button> <button class="btn small" data-ir="caminhos">Ver os caminhos</button> <button class="btn small" data-ir="perguntas">Ver as perguntas e respostas</button></p></div>`; C.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => { A.tab = b.dataset.ir; tela(); }); return; }
    // 08/12: filtro vindo da aba Dados (cada número abre as conversas dele)
    const tudo = L; if (A.filtro) L = L.filter(A.filtro.f);
    const barraF = A.filtro ? `<div class="at-bt" style="margin:0 0 10px"><span class="badge neutral">Filtro: ${esc(A.filtro.nome)} · ${L.length}</span><button class="btn small ghost" id="limpa-f">Ver todas (${tudo.length})</button><button class="btn small ghost" id="volta-d">Voltar aos dados</button></div>` : '';
    if (!L.length) { C.innerHTML = barraF + `<div class="card"><p class="muted">Nenhuma conversa com esse filtro entre as ${tudo.length} mais recentes.</p></div>`; ligaF(); return; }
    if (!A.conv || !L.find(c => c.id === A.conv)) A.conv = L[0].id;
    C.innerHTML = barraF + `<div class="at-grid"><div class="at-list">${L.map(c => { const s = SIT[c.situacao] || [c.situacao, 'neutral']; return `<button class="at-ci ${c.id === A.conv ? 'on' : ''}" data-c="${esc(c.id)}"><span class="t"><b>${esc(c.cliente_nome || 'Contato não cadastrado')}</b><span class="badge ${s[1]}">${s[0]}</span></span><small>${esc(tel(c.telefone))} · ${c.canal === 'ensaio' ? 'ensaio' : 'WhatsApp'} · ${hora(c.atualizado)}${c.rascunhos ? ` · ${c.rascunhos} rascunho${c.rascunhos > 1 ? 's' : ''}` : ''}</small><small>${esc(c.ultima || '')}</small></button>`; }).join('')}</div><div class="card" id="conv"><p class="muted">Carregando…</p></div></div>`;
    C.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { A.conv = b.dataset.c; conversas(); });
    ligaF();
    conversa();
  }
  function ligaF() { const l = el('#limpa-f'); if (l) l.onclick = () => { A.filtro = null; conversas(); }; const v = el('#volta-d'); if (v) v.onclick = () => { A.filtro = null; A.tab = 'dados'; tela(); }; }
  // abre a aba Conversas já filtrada
  function verConversas(nome, f) { A.filtro = f ? { nome, f } : null; A.conv = null; A.tab = 'conversas'; tela(); }

  async function conversa() {
    const H = el('#conv'); if (!H) return; let j;
    try { j = await get('conversa?id=' + encodeURIComponent(A.conv)); } catch (x) { H.innerHTML = `<p class="muted">${esc(erro(x))}</p>`; return; }
    const c = j.conversa; const s = SIT[c.situacao] || [c.situacao, 'neutral'];
    H.innerHTML = `<div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px"><div><h2 style="margin:0">${esc(c.cliente_nome || 'Contato não cadastrado')}</h2><p class="muted small" style="margin:4px 0 0">${esc(tel(c.telefone))} · ${c.canal === 'ensaio' ? 'ensaio interno' : 'WhatsApp'} · ${c.rodadas_ia} resposta${c.rodadas_ia === 1 ? '' : 's'} do Rôni${c.humor ? ' · humor ' + esc(c.humor) : ''}${c.categoria ? ' · ' + esc(c.categoria) : ''}</p>${c.passou_motivo ? `<p class="small" style="margin:4px 0 0"><b>Passou para o time:</b> ${esc(c.passou_motivo)}</p>` : ''}</div><span class="badge ${s[1]}">${s[0]}</span></div>
      <div class="at-chat">${j.mensagens.map(m => { const k = m.de === 'cliente' ? 'cl' : m.de === 'cs' ? 'cs' : 'ro'; const mt = m.meta || {}; return `<div class="at-m ${k} ${m.estado === 'rascunho' ? 'rasc' : ''} ${m.estado === 'descartada' ? 'desc' : ''}" data-m="${esc(m.id)}">${esc(m.texto)}<small>${m.de === 'cliente' ? 'cliente' : m.de === 'cs' ? 'time' + (m.por ? ' · ' + esc(String(m.por).split('@')[0]) : '') : 'Rôni'} · ${hora(m.ts)}${m.estado === 'rascunho' ? ' · <b>rascunho, ainda não enviado</b>' : ''}${mt.editada ? ' · editada' : ''}${mt.bloqueio ? ' · <b>bloqueado: ' + esc(mt.bloqueio) + '</b>' : ''}</small>${(mt.evidencia || []).length ? `<div class="at-ev">${mt.evidencia.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}${m.estado === 'rascunho' ? `<div class="at-bt"><button class="btn small primary" data-ok="${esc(m.id)}">Aprovar e enviar</button><button class="btn small ghost" data-ed="${esc(m.id)}">Editar</button><button class="btn small ghost" data-no="${esc(m.id)}">Descartar</button></div>` : ''}</div>`; }).join('')}</div>
      ${c.situacao === 'encerrada' ? `<p class="muted small">Encerrada em ${hora(c.encerrada_em)} · ${esc(c.motivo_fim || '')}</p>` : `<textarea class="input at-resp" id="resp" placeholder="Responder como time (a partir daqui o Rôni se cala nesta conversa)"></textarea><div class="at-bt"><button class="btn primary" id="enviar">Responder</button>${c.situacao === 'aberta' ? '<button class="btn ghost" data-a="assumir">Assumir a conversa</button>' : '<button class="btn ghost" data-a="devolver">Devolver ao Rôni</button>'}<button class="btn ghost" data-a="encerrar">Encerrar</button></div>`}`;
    const dd = c.dados || {};
    if (cards === null) { try { cards = Store.podeLer('crm') ? await Store.list('crm') : []; } catch { cards = []; } }
    const nomeCard = d => d.titulo || d.empresa?.nome || 'Negociação sem nome';
    H.insertAdjacentHTML('beforeend', `<details class="at-q" open style="margin-top:12px"><summary><span>Dados deste atendimento</span><span class="badge ${dd.qualificado === true ? 'ok' : 'neutral'}">${dd.qualificado === true ? 'lead qualificado' : c.caminho ? esc(c.caminho) : 'sem caminho'}</span></summary>
      <p class="muted small" style="margin:8px 0">Caminho: <b>${esc(c.caminho || 'nenhum ainda')}</b>${dd.quer_agenda ? ' · <b>pediu para marcar horário</b>' : ''}${dd.agendado ? ' · horário marcado' : ''}</p>
      <label class="field"><span>Card no CRM</span><div class="at-bt" style="margin-top:0"><select class="input" id="card" style="flex:1;min-width:200px"><option value="">— não ligado —</option>${cards.slice().sort((a, b) => nomeCard(a).localeCompare(nomeCard(b), 'pt-BR')).map(d => `<option value="${esc(d.id)}" ${d.id === c.card_id ? 'selected' : ''}>${esc(nomeCard(d))}${d.etapa ? ' · ' + esc(d.etapa) : ''}</option>`).join('')}</select><button class="btn small" id="ligar">Ligar</button>${c.card_id ? `<a class="btn small ghost" href="crm.html?id=${encodeURIComponent(c.card_id)}">Abrir o card</a>` : ''}</div></label>
      ${(j.perguntas || []).length ? `<div class="form-grid" style="margin-top:10px">${j.perguntas.map(q => `<label class="field"><span>${esc(q.pergunta)}</span><input class="input" data-dd="${esc(q.campo)}" value="${esc(dd[q.campo] == null ? '' : dd[q.campo])}" placeholder="ainda não respondeu"></label>`).join('')}</div><div class="at-bt"><button class="btn small" id="salvar-dd">Salvar respostas</button></div>` : ''}
      <div style="margin-top:12px"><b>Agenda</b>${(j.agenda || []).map(a => `<p class="muted small" style="margin:4px 0 0">${esc(a.data.split('-').reverse().join('/'))}${a.hora ? ' às ' + esc(a.hora) : ''} · ${esc(a.titulo || '')} · ${a.na_agenda ? 'no Google Agenda' : 'só registrado aqui'}</p>`).join('') || '<p class="muted small" style="margin:4px 0 0">Nada marcado.</p>'}
        <div class="at-bt"><input class="input" type="date" id="ag-d" style="width:auto"><input class="input" type="time" id="ag-h" value="15:00" style="width:auto"><select class="input" id="ag-m" style="width:auto"><option value="30">30 min</option><option value="45">45 min</option><option value="60">1 hora</option></select><button class="btn small" id="agendar">Marcar na minha agenda</button></div></div></details>`);
    const ch = H.querySelector('.at-chat'); if (ch) ch.scrollTop = ch.scrollHeight;
    const acao = async (b, ok) => { try { await post('acao', { conversa: c.id, ...b }); if (ok) aviso(ok, 'success'); tela(); } catch (x) { aviso(erro(x), 'error'); } };
    el('#ligar').onclick = () => { const id = el('#card').value, d = cards.find(x => x.id === id); acao({ acao: 'vincular', card_id: id, card_nome: d ? nomeCard(d) : '' }, id ? 'Conversa ligada ao card.' : 'Card desligado.'); };
    const sd = el('#salvar-dd'); if (sd) sd.onclick = () => acao({ acao: 'dados', dados: Object.fromEntries([...H.querySelectorAll('[data-dd]')].map(i => [i.dataset.dd, i.value])) }, 'Respostas salvas.');
    el('#agendar').onclick = async () => { try { const r = await post('acao', { conversa: c.id, acao: 'agendar', data: el('#ag-d').value, hora: el('#ag-h').value, minutos: el('#ag-m').value }); aviso(r.aviso || 'Marcado na sua agenda.', r.aviso ? 'info' : 'success'); conversa(); } catch (x) { aviso(erro(x), 'error'); } };
    H.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => acao({ acao: 'aprovar', mensagem: b.dataset.ok }, c.canal === 'ensaio' ? 'Aprovada (ensaio: nada foi enviado).' : 'Enviada ao cliente.'));
    H.querySelectorAll('[data-no]').forEach(b => b.onclick = () => acao({ acao: 'descartar', mensagem: b.dataset.no }, 'Rascunho descartado.'));
    H.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { const m = j.mensagens.find(x => x.id === b.dataset.ed); const box = H.querySelector(`[data-m="${CSS.escape(m.id)}"]`); box.innerHTML = `<textarea class="input" style="width:100%;min-height:90px">${esc(m.texto)}</textarea><div class="at-bt"><button class="btn small primary">Enviar editada</button><button class="btn small ghost">Cancelar</button></div>`; const [ok, no] = box.querySelectorAll('button'); ok.onclick = () => acao({ acao: 'aprovar', mensagem: m.id, texto: box.querySelector('textarea').value }, 'Enviada com a sua edição.'); no.onclick = conversa; });
    H.querySelectorAll('[data-a]').forEach(b => b.onclick = () => acao({ acao: b.dataset.a }));
    const ev = el('#enviar'); if (ev) ev.onclick = () => { const t = el('#resp').value.trim(); if (!t) return aviso('Escreva a resposta.', 'error'); acao({ acao: 'responder', texto: t }, 'Resposta registrada.'); };
  }

  // ---------- Perguntas e respostas em camadas: assunto › tópico › pergunta (com variações), dono, revisão e uso ----------
  const PQ = { busca: '', st: '', ass: '', top: '', aberta: null };
  const hojeISO = () => new Date().toISOString().slice(0, 10);
  const estadoQ = d => d.quem === 'card' ? 'contrato' : d.quem === 'pessoa' ? 'pessoa' : !d.texto || d.texto.length < 20 ? 'falta' : d.status !== 'aprovado' ? 'aguardando' : d.revisar_em && d.revisar_em < hojeISO() ? 'vencida' : 'aprovada';
  const ESTQ = { aprovada: ['aprovada', 'ok'], aguardando: ['aguardando aprovação', 'warn'], falta: ['falta responder', 'down'], vencida: ['revisão vencida', 'warn'], contrato: ['pelo contrato', 'lilac'], pessoa: ['sempre pessoa', 'neutral'] };
  function cssPQ() { if (document.getElementById('pq-css')) return; const st = document.createElement('style'); st.id = 'pq-css'; st.textContent = `
    .pq{display:grid;grid-template-columns:240px minmax(0,1fr);gap:16px;align-items:start}@media(max-width:900px){.pq{grid-template-columns:1fr}}
    .pq-arv{background:#fff;border:1px solid var(--border);border-radius:16px;padding:10px;position:sticky;top:12px;max-height:80vh;overflow:auto}
    .pq-arv button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;justify-content:space-between;gap:6px;width:100%;padding:6px 8px;border-radius:9px;font-size:13px}
    .pq-arv button:hover{background:var(--accent-50)}.pq-arv button[aria-pressed="true"]{background:var(--accent-50);color:var(--accent-700);font-weight:700}
    .pq-arv .t{padding-left:20px;font-size:12.5px;color:var(--text-2)}.pq-arv small{color:var(--muted)}
    .pq-top{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.pq-top .input{flex:1;min-width:220px}
    .pq-sts{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.pq-sts button{all:unset;cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid var(--border);background:#fff;font-size:12px;font-weight:600}
    .pq-sts button[aria-pressed="true"]{background:var(--accent-50);border-color:var(--accent);color:var(--accent-700)}.pq-sts b{margin-left:4px}
    .pq-g{margin:14px 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
    .pq-i{background:#fff;border:1px solid var(--border);border-radius:14px;margin-bottom:8px}
    .pq-h{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:1fr auto;gap:8px;width:100%;padding:10px 12px}
    .pq-h b{font-size:13.5px}.pq-h small{display:block;color:var(--muted);font-size:11.5px;margin-top:2px}
    .pq-ed{padding:0 12px 12px;display:grid;gap:8px}.pq-ed .linha{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}@media(max-width:900px){.pq-ed .linha{grid-template-columns:1fr 1fr}}`; document.head.appendChild(st); }
  async function perguntas() {
    cssPQ(); const C = el('#corpo'); let R;
    try { R = await get('base'); } catch (x) { C.innerHTML = `<div class="card"><p class="muted">${esc(erro(x))}</p></div>`; return; }
    const ASS = (R.assuntos || []).filter(a => FR === 'sdr' ? a === 'Comercial' : a !== 'Comercial');
    const T = R.itens.filter(d => FR === 'sdr' ? d.assunto === 'Comercial' : d.assunto !== 'Comercial');
    const top = d => d.topico || 'Sem tópico';
    const passa = d => (!PQ.ass || (d.assunto || 'Outros') === PQ.ass) && (!PQ.top || top(d) === PQ.top) && (!PQ.st || (PQ.st === 'inativa' ? !d.ativo : d.ativo && estadoQ(d) === PQ.st)) && (PQ.st === 'inativa' || d.ativo || PQ.st)
      && (!PQ.busca || norm(d.titulo + ' ' + (d.variacoes || '') + ' ' + (d.texto || '') + ' ' + (d.topico || '')).includes(norm(PQ.busca)));
    const L = T.filter(passa);
    const cont = k => T.filter(d => k === 'inativa' ? !d.ativo : d.ativo && estadoQ(d) === k).length;
    const arv = ASS.map(a => { const da = T.filter(d => (d.assunto || 'Outros') === a); const tops = [...new Set(da.map(top))].sort();
      return `<button data-a="${esc(a)}" aria-pressed="${PQ.ass === a && !PQ.top}"><span>${esc(a)}</span><small>${da.length}</small></button>${PQ.ass === a ? tops.map(t => `<button class="t" data-a="${esc(a)}" data-t="${esc(t)}" aria-pressed="${PQ.top === t}"><span>${esc(t)}</span><small>${da.filter(d => top(d) === t).length}</small></button>`).join('') : ''}`; }).join('');
    const grupos = {}; L.forEach(d => { const k = (d.assunto || 'Outros') + ' › ' + top(d); (grupos[k] = grupos[k] || []).push(d); });
    const item = d => { const e = estadoQ(d), [et, ek] = ESTQ[e]; const ab = PQ.aberta === d.id; const nv = (d.variacoes || '').split('\n').filter(Boolean).length;
      return `<div class="pq-i" data-q="${esc(d.id)}"><button class="pq-h" data-abrir="${esc(d.id)}" aria-expanded="${ab}"><span><b>${esc(d.titulo)}</b><small>${nv ? nv + ' variação(ões) · ' : ''}${d.usos ? 'consultada ' + d.usos + 'x pelo Rôni · ' : 'ainda não usada · '}${d.dono ? 'dono: ' + esc(String(d.dono).split('@')[0]) + ' · ' : ''}${d.revisar_em ? 'revisar em ' + esc(d.revisar_em.split('-').reverse().join('/')) : 'sem data de revisão'}${d.ativo ? '' : ' · desativada'}</small></span><span class="badge ${ek}">${et}</span></button>
        ${ab ? editorQ(d) : ''}</div>`; };
    C.innerHTML = `<div class="card"><h2 style="margin-top:0">Perguntas e respostas</h2><p class="muted" style="margin-top:0">A base que o Rôni usa, em camadas: assunto › tópico › pergunta. Cada pergunta pode ter variações (o jeito que o cliente escreve), um dono e uma data de revisão. Toda resposta nova ou editada espera a aprovação de um sócio no Órion 2027.</p>
      <details style="margin:0 0 14px"><summary><b>Guia de como responder</b></summary><ol class="small" style="padding-left:20px"><li>Responda a pergunta na primeira frase.</li><li>Uma mensagem só, com até 5 frases.</li><li>Diga o próximo passo: o que o cliente faz agora, com quem e em que prazo.</li><li>Só o que é verdade para todo cliente. O que depende do contrato o Rôni puxa do card.</li><li>Nunca escreva valor, percentual ou prazo que muda de contrato para contrato.</li><li>Não prometa: diga o prazo normal.</li><li>Não cite outro cliente, nem como exemplo.</li><li>Não exponha números da Órion.</li><li>Diante de reclamação: reconheça, diga que uma pessoa vai tratar e em quanto tempo.</li><li>Tom cordial e direto, sem emoji, sem gíria.</li><li>Na dúvida, é para uma pessoa responder.</li></ol></details>
      <div class="pq"><aside class="pq-arv"><button data-a="" aria-pressed="${!PQ.ass}"><span>Todos os assuntos</span><small>${T.length}</small></button>${arv}</aside>
      <section><div class="pq-top"><input class="input" type="search" id="pq-busca" placeholder="Buscar pergunta, variação, resposta ou tópico" value="${esc(PQ.busca)}"><button class="btn primary" id="pq-nova">+ Nova pergunta</button></div>
        <div class="pq-sts">${[['', 'Todas', T.filter(d => d.ativo).length], ['aprovada', 'Aprovadas', cont('aprovada')], ['aguardando', 'Aguardando aprovação', cont('aguardando')], ['falta', 'Falta responder', cont('falta')], ['vencida', 'Revisão vencida', cont('vencida')], ['contrato', 'Pelo contrato', cont('contrato')], ['pessoa', 'Sempre pessoa', cont('pessoa')], ['inativa', 'Desativadas', cont('inativa')]].filter(([k, , n]) => !k || n).map(([k, t, n]) => `<button data-st="${k}" aria-pressed="${PQ.st === k}">${t}<b>${n}</b></button>`).join('')}</div>
        ${L.length ? Object.entries(grupos).map(([g, ds]) => `<h3 class="pq-g">${esc(g)} · ${ds.length}</h3>${ds.map(item).join('')}`).join('') : `<div class="card" style="text-align:center"><p class="muted">Nenhuma pergunta com esse filtro.</p><button class="btn small" id="pq-limpar">Limpar filtros</button></div>`}
      </section></div></div>`;
    const b = el('#pq-busca'); b.oninput = () => { PQ.busca = b.value; const p = b.selectionStart; perguntas().then(() => { const n = el('#pq-busca'); if (n) { n.focus(); n.setSelectionRange(p, p); } }); };
    C.querySelectorAll('[data-a]').forEach(x => x.onclick = () => { PQ.ass = x.dataset.a; PQ.top = x.dataset.t || ''; perguntas(); });
    C.querySelectorAll('[data-st]').forEach(x => x.onclick = () => { PQ.st = PQ.st === x.dataset.st ? '' : x.dataset.st; perguntas(); });
    C.querySelectorAll('[data-abrir]').forEach(x => x.onclick = () => { PQ.aberta = PQ.aberta === x.dataset.abrir ? null : x.dataset.abrir; perguntas(); });
    if (el('#pq-limpar')) el('#pq-limpar').onclick = () => { Object.assign(PQ, { busca: '', st: '', ass: '', top: '' }); perguntas(); };
    el('#pq-nova').onclick = () => novaQ(ASS, T);
    const box = PQ.aberta && C.querySelector(`[data-q="${CSS.escape(PQ.aberta)}"]`); if (box) ligarEditorQ(box, T.find(d => d.id === PQ.aberta), ASS, T);
  }
  const topicosDe = (T, a) => [...new Set(T.filter(d => !a || d.assunto === a).map(d => d.topico).filter(Boolean))].sort();
  function editorQ(d, ASS, semBotao) {
    return `<div class="pq-ed"><label class="field"><span>Pergunta (como o cliente perguntaria)</span><input class="input" data-f="titulo" value="${esc(d.titulo || '')}"></label>
      <label class="field"><span>Outras formas de perguntar (uma por linha)</span><textarea class="input" rows="3" data-f="variacoes" placeholder="Ex.: qual o dia do boleto?\ncomo pago a mensalidade?">${esc(d.variacoes || '')}</textarea></label>
      ${d.quem === 'base' ? `<label class="field"><span>Resposta para o cliente</span><textarea class="input" rows="5" data-f="texto" placeholder="Resposta do jeito que você diria ao cliente">${esc(d.texto || '')}</textarea></label>` : `<p class="muted small">${d.quem === 'card' ? 'O Rôni responde com os dados do contrato do próprio cliente.' : 'Este assunto vai sempre para uma pessoa do time.'}</p>`}
      <div class="linha"><label class="field"><span>Assunto</span><select class="input" data-f="assunto">${(ASS || [d.assunto]).map(a => `<option ${a === d.assunto ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
        <label class="field"><span>Tópico</span><input class="input" data-f="topico" list="pq-tops" value="${esc(d.topico || '')}" placeholder="Ex.: Boleto"></label>
        <label class="field"><span>Dono (quem mantém)</span><input class="input" data-f="dono" value="${esc(d.dono || '')}" placeholder="e-mail"></label>
        <label class="field"><span>Revisar em</span><input class="input" type="date" data-f="revisar_em" value="${esc(d.revisar_em || '')}"></label></div>
      <label class="check"><input type="checkbox" data-f="ativo" ${d.ativo !== false ? 'checked' : ''}> Em uso pelo Rôni</label>
      ${semBotao ? '' : `<div class="at-bt" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn small primary" data-salvar>Salvar e pedir aprovação</button>${d.status === 'aprovado' ? '<span class="muted small">Editar uma resposta aprovada volta ela para aprovação.</span>' : ''}${d.fonte ? `<span class="muted small">Fonte: ${esc(d.fonte)}</span>` : ''}</div>`}
      <datalist id="pq-tops"></datalist></div>`;
  }
  function lerEditorQ(box, d) { const v = k => { const i = box.querySelector(`[data-f="${k}"]`); return i ? (i.type === 'checkbox' ? i.checked : i.value) : undefined; };
    return { id: d.id, quem: d.quem || 'base', titulo: v('titulo'), variacoes: v('variacoes'), texto: v('texto') ?? d.texto, assunto: v('assunto'), topico: v('topico'), dono: v('dono'), revisar_em: v('revisar_em'), ativo: v('ativo'), status: 'pendente' }; }
  async function salvarQ(dados, T, depois) {
    try { await post('base', dados); aviso(dados.ativo === false ? 'Salvo e desativado.' : 'Salvo. Aguardando a aprovação de um sócio.', 'success'); depois && depois(); }
    catch (x) { const m = erro(x); if (!/parecida/.test(m)) { aviso(m, 'error'); return false; }
      const dup = T.find(q => m.includes('"' + q.titulo + '"'));
      openModal({ title: 'Pergunta parecida já existe', body: `<p>${esc(m)}</p>`, actions: [{ label: 'Cancelar', cls: 'ghost' },
        { label: 'Salvar mesmo assim', cls: 'ghost', onClick: () => salvarQ({ ...dados, forcar: true }, T, depois) },
        ...(dup ? [{ label: 'Incluir como variação dela', cls: 'primary', onClick: async () => { const vs = [dup.variacoes, dados.titulo].filter(Boolean).join('\n'); try { await post('base', { ...dup, variacoes: vs, status: 'pendente', forcar: true }); aviso('Incluída como variação de "' + dup.titulo + '".', 'success'); depois && depois(); } catch (y) { aviso(erro(y), 'error'); } } }] : [])] });
      return false; }
  }
  function ligarEditorQ(box, d, ASS, T) {
    const dl = box.querySelector('#pq-tops'); const as = box.querySelector('[data-f="assunto"]');
    const enche = () => { dl.innerHTML = topicosDe(T, as.value).map(t => `<option value="${esc(t)}">`).join(''); }; enche(); as.onchange = enche;
    box.querySelector('[data-salvar]').onclick = () => { const x = lerEditorQ(box, d); if (!x.titulo.trim()) return aviso('Escreva a pergunta.', 'error'); salvarQ(x, T, () => { PQ.aberta = null; perguntas(); }); };
  }
  function novaQ(ASS, T) {
    const d = { id: '', quem: 'base', titulo: '', variacoes: '', texto: '', assunto: PQ.ass || ASS[0], topico: PQ.top && PQ.top !== 'Sem tópico' ? PQ.top : '', dono: '', revisar_em: '', ativo: true };
    const dlg = openModal({ title: 'Nova pergunta', wide: true, body: `<label class="field"><span>Tipo</span><select class="input" id="pq-quem"><option value="base">O Rôni responde com a resposta abaixo</option><option value="card">O Rôni responde com os dados do contrato do cliente</option><option value="pessoa">Sempre vai para uma pessoa do time</option></select></label>${editorQ(d, ASS, true)}`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Salvar e pedir aprovação', cls: 'primary', onClick: () => { const box = dlg.querySelector('.pq-ed'); const x = lerEditorQ(box, d); x.quem = dlg.querySelector('#pq-quem').value; delete x.id; if (!x.titulo.trim()) { aviso('Escreva a pergunta.', 'error'); return false; } salvarQ(x, T, () => perguntas()); } }] });
    const box = dlg.querySelector('.pq-ed'); const dl = box.querySelector('#pq-tops'); const as = box.querySelector('[data-f="assunto"]'); const enche = () => { dl.innerHTML = topicosDe(T, as.value).map(t => `<option value="${esc(t)}">`).join(''); }; enche(); as.onchange = enche;
    dlg.querySelector('#pq-quem').onchange = e => { const r = box.querySelector('[data-f="texto"]'); if (r) r.closest('label').hidden = e.target.value !== 'base'; };
  }

  // Ensaio: escreve como se fosse o cliente (ou o lead) e vê o que o Rôni faria. Nada sai do sistema.
  const EXEMPLOS = FR === 'sdr' ? ['Oi, o que é a Órion?', 'Quanto custa para começar?', 'Quero agendar uma visita', 'Vocês têm hub na Pampulha?', 'Consegue um desconto?', 'Faço uns 200 pedidos por mês de doces'] : ['Quando vence o meu boleto?', 'Como agendo um abastecimento?', 'Meu freezer está fora da temperatura', 'Meu produto pausou sozinho', 'Quero ampliar meu espaço', 'Quero cancelar o contrato'];
  async function ensaio() {
    const C = el('#corpo'); let ct = [];
    if (FR === 'cs') { try { ct = await get('ensaiocontatos'); } catch (x) { C.innerHTML = `<div class="card"><p class="muted">${esc(erro(x))}</p></div>`; return; } }
    A.ens = A.ens || { sessao: String(Date.now()).slice(-5), linhas: [] };
    C.innerHTML = `<div class="card"><h2 style="margin-top:0">Ensaio</h2><p class="muted">Escreva como se fosse ${FR === 'sdr' ? 'um lead' : 'o cliente'}. O Rôni responde com as mesmas regras do canal real, mas nada é enviado a ninguém. Use para achar o que ele responde mal e depois corrigir em Perguntas e respostas ou em Caminhos.</p>
      ${FR === 'cs' ? `<label class="field"><span>Quem está escrevendo</span><select class="input" id="ens-ct"><option value="">Escolha um contato autorizado</option>${ct.map(c => `<option value="${esc(c.id)}" ${A.ens.ct === c.id ? 'selected' : ''}>${esc(c.nome || 'sem nome')} · ${esc(c.cliente_nome || '')} · ${c.papel === 'operacao' ? 'operação' : c.papel === 'financeiro' ? 'financeiro' : 'operação e financeiro'}</option>`).join('')}</select>${ct.length ? '' : '<span class="muted small">Nenhum contato autorizado ainda. Um sócio cadastra em Órion 2027 › Rôni › Atendimento › Contatos autorizados.</span>'}</label>` : ''}
      <div id="ens-log" class="at-chat" style="max-height:44vh">${A.ens.linhas.join('') || '<p class="muted small">A conversa de teste aparece aqui.</p>'}</div>
      <textarea class="input at-resp" id="ens-tx" placeholder="${FR === 'sdr' ? 'Ex.: Oi, quero saber como funciona' : 'Ex.: Quando vence a minha fatura?'}"></textarea>
      <div class="at-bt">${EXEMPLOS.map(q => `<button class="btn small ghost" data-ex="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div class="at-bt"><button class="btn primary" id="ens-go">Enviar como ${FR === 'sdr' ? 'lead' : 'cliente'}</button><button class="btn" id="ens-novo">Nova conversa de teste</button><button class="btn ghost" id="ens-ver">Abrir em Conversas</button></div></div>`;
    C.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => { el('#ens-tx').value = b.dataset.ex; el('#ens-tx').focus(); });
    el('#ens-novo').onclick = () => { A.ens = null; ensaio(); };
    el('#ens-ver').onclick = () => { if (A.ens && A.ens.conv) A.conv = A.ens.conv; A.tab = 'conversas'; tela(); };
    el('#ens-go').onclick = async () => {
      const tx = el('#ens-tx').value.trim(); if (!tx) return aviso('Escreva a mensagem.', 'error');
      const ctSel = FR === 'cs' ? el('#ens-ct').value : ''; if (FR === 'cs' && !ctSel) return aviso('Escolha quem está escrevendo.', 'error');
      A.ens.ct = ctSel; const b = el('#ens-go'); b.disabled = true; b.textContent = 'O Rôni está pensando…';
      try {
        const r = await post('ensaio', FR === 'sdr' ? { frente: 'sdr', sessao: A.ens.sessao, texto: tx } : { contato_id: ctSel, texto: tx });
        const mt = r.meta || {}; if (r.conversa) A.ens.conv = r.conversa;
        A.ens.linhas.push(`<div class="at-m cl">${esc(tx)}<small>${FR === 'sdr' ? 'lead' : 'cliente'} (teste)</small></div>`);
        A.ens.linhas.push(r.resposta ? `<div class="at-m ro ${r.estado === 'rascunho' ? 'rasc' : ''}">${esc(r.resposta)}<small>Rôni${mt.caminho ? ' · caminho ' + esc(mt.caminho) : ''}${r.passou ? ' · <b>passou para ' + esc(({ cs: 'o CS', financeiro: 'o Financeiro', operacao: 'a Operação', comercial: 'o Comercial' })[mt.fila] || 'uma pessoa') + '</b>' : ''}</small>${(mt.evidencia || []).length ? `<div class="at-ev">${mt.evidencia.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}${(mt.trilha || []).length ? `<details style="margin-top:6px"><summary class="small muted" style="cursor:pointer">como o Rôni decidiu (${mt.trilha.length} etapas)</summary><ol class="small" style="margin:6px 0 0;padding-left:18px">${mt.trilha.map(t => `<li><b>${esc(t.etapa)}:</b> ${esc(t.r)}</li>`).join('')}</ol></details>` : ''}</div>`
          : `<div class="at-m ro desc" style="text-decoration:none">Esta conversa de teste já está com uma pessoa, então o Rôni não responde mais nela. Clique em “Nova conversa de teste”${FR === 'cs' ? ' ou devolva a conversa ao Rôni em Conversas' : ''}.</div>`);
        ensaio();
      } catch (x) { aviso(erro(x), 'error'); b.disabled = false; b.textContent = 'Enviar de novo'; }
    };
    const lg = el('#ens-log'); if (lg) lg.scrollTop = lg.scrollHeight;
  }

  const ACAO = { responder: ['Rôni responde', 'ok'], agendar: ['Marca horário com uma pessoa', 'warn'], passar: ['Passa direto para uma pessoa', 'down'] };
  // 08/12/2026: caminhos em fluxo visual: mensagem → travas → palavras de cada caminho → o que acontece → quem assume.
  // "Testar uma frase" mostra qual caminho a mensagem seguiria (mesma regra de palavras, sem acento e sem maiúsculas).
  const semAcento = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function fluxoCaminhos(L, R) {
    if (!document.getElementById('cfCss')) { const st = document.createElement('style'); st.id = 'cfCss'; st.textContent = `
      .cf{margin:14px 0 18px;padding:16px;border-radius:20px;background:linear-gradient(170deg,rgba(255,255,255,.9),rgba(232,244,248,.6));border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 26px rgba(11,60,82,.08)}
      .cf-teste{display:flex;gap:8px;margin-bottom:14px}.cf-teste .input{flex:1}
      .cf-grid{display:grid;grid-template-columns:150px 30px minmax(0,1fr);align-items:center;gap:0}
      .cf-in{display:grid;gap:8px;align-self:stretch;align-content:center}
      .cf-no{padding:10px 12px;border-radius:14px;background:#fff;border:1px solid var(--border);font-size:12.5px;box-shadow:0 4px 12px rgba(11,60,82,.06)}.cf-no b{display:block;font-size:13px;color:var(--brand)}
      .cf-no.trava{background:#fff6e5;border-color:#f3d39b}
      .cf-seta{align-self:stretch;position:relative}.cf-seta:before{content:"";position:absolute;left:0;right:0;top:50%;border-top:2px dashed rgba(11,60,82,.25)}
      .cf-ramos{display:grid;gap:8px;border-left:2px dashed rgba(11,60,82,.25);padding-left:14px}
      .cf-ramo{display:grid;grid-template-columns:minmax(0,1.4fr) 22px minmax(0,1fr) 22px minmax(0,.8fr);align-items:center;cursor:pointer;border-radius:14px;transition:background .15s}
      .cf-ramo:hover{background:rgba(26,166,183,.06)}.cf-ramo.off{opacity:.5}
      .cf-ramo.bate .cf-no{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}
      .cf-ramo i{height:0;border-top:2px solid rgba(11,60,82,.2)}
      .cf-pal{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.cf-pal span{font-size:11px;padding:2px 7px;border-radius:999px;background:var(--surface-2);color:var(--text-2)}.cf-pal span.hit{background:var(--accent);color:#fff}
      .cf-ac.ok{background:var(--good-bg)}.cf-ac.warn{background:var(--warning-bg)}.cf-ac.down{background:#fde4e4}
      .cf-res{margin:0 0 12px;font-size:13px}
      @media(max-width:900px){.cf-grid{grid-template-columns:1fr}.cf-seta{display:none}.cf-ramo{grid-template-columns:1fr}.cf-ramo i{display:none}}`; document.head.appendChild(st); }
    const pal = c => String(c.palavras || '').split(',').map(x => x.trim()).filter(Boolean);
    return `<div class="cf"><div class="cf-teste"><input class="input" id="cf-frase" placeholder="Testar uma frase: ex. &quot;quanto custa o espaço na dark store?&quot;"><button type="button" class="btn small" id="cf-ok">Testar</button></div><p class="cf-res muted" id="cf-res">Digite uma mensagem como um ${FR === 'sdr' ? 'lead' : 'cliente'} escreveria para ver o caminho que ela segue.</p>
      <div class="cf-grid"><div class="cf-in"><div class="cf-no"><b>Mensagem chega</b>WhatsApp ${FR === 'sdr' ? 'do SDR' : 'do CS'}</div><div class="cf-no trava"><b>Travas de segurança</b>dados de outro cliente, números internos, pedido de humano</div></div><div class="cf-seta"></div>
      <div class="cf-ramos">${L.map(c => `<div class="cf-ramo ${c.ativo ? '' : 'off'}" data-ramo="${esc(c.id)}">
          <div class="cf-no"><b>${esc(c.nome)}${c.ativo ? '' : ' · desligado'}</b><div class="cf-pal">${pal(c).slice(0, 12).map(p => `<span data-p="${esc(semAcento(p))}">${esc(p)}</span>`).join('')}${pal(c).length > 12 ? `<span>+${pal(c).length - 12}</span>` : ''}</div></div><i></i>
          <div class="cf-no cf-ac ${ACAO[c.acao][1]}"><b>${ACAO[c.acao][0]}</b>${FR === 'cs' && c.destino ? esc((R.especialistas || {})[c.destino] || c.destino) : ''}</div><i></i>
          <div class="cf-no"><b>Fila</b>${esc((R.filas || {})[c.fila] || c.fila || '—')}</div></div>`).join('')}
        <div class="cf-ramo" data-ramo=""><div class="cf-no"><b>Nenhuma palavra bateu</b>o Rôni responde pela base de perguntas e respostas</div><i></i><div class="cf-no cf-ac ok"><b>Rôni responde</b>ou passa se não souber</div><i></i><div class="cf-no"><b>Fila</b>${FR === 'sdr' ? 'Comercial' : 'CS'}</div></div>
      </div></div></div>`;
  }
  function ligarFluxo(C, L) {
    const testar = () => {
      const f = semAcento(C.querySelector('#cf-frase').value); C.querySelectorAll('.cf-ramo').forEach(r => r.classList.remove('bate')); C.querySelectorAll('.cf-pal span').forEach(s => s.classList.remove('hit'));
      if (!f.trim()) return;
      const hit = L.filter(c => c.ativo).find(c => String(c.palavras || '').split(',').map(x => semAcento(x.trim())).filter(Boolean).some(p => f.includes(p)));
      const r = C.querySelector(`.cf-ramo[data-ramo="${hit ? CSS.escape(hit.id) : ''}"]`); if (r) r.classList.add('bate');
      if (hit) r.querySelectorAll('.cf-pal span[data-p]').forEach(s => { if (f.includes(s.dataset.p)) s.classList.add('hit'); });
      C.querySelector('#cf-res').innerHTML = hit ? `Segue o caminho <b>${esc(hit.nome)}</b>: ${ACAO[hit.acao][0].toLowerCase()}. <span class="muted">(Simulação pelas palavras; as travas de segurança vêm antes.)</span>` : 'Nenhum caminho: o Rôni procura a resposta na base de perguntas e respostas.';
    };
    C.querySelector('#cf-ok').onclick = testar; C.querySelector('#cf-frase').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); testar(); } };
    C.querySelectorAll('.cf-ramo[data-ramo]').forEach(r => r.onclick = () => { const id = r.dataset.ramo; if (!id) return; const d = [...C.querySelectorAll('details.at-q')].find(x => x.querySelector(`[data-cf="${CSS.escape(id)}"]`)); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
  }
  async function caminhos() {
    const C = el('#corpo'); let R;
    try { R = await get('caminhos'); } catch (x) { C.innerHTML = `<div class="card"><p class="muted">${esc(erro(x))}</p></div>`; return; }
    const L = R.itens.filter(c => c.frente === FR);
    const form = c => `<form data-cf="${c ? esc(c.id) : ''}" style="margin-top:10px"><div class="form-grid"><label class="field"><span>Nome do caminho</span><input class="input" name="nome" required maxlength="80" value="${c ? esc(c.nome) : ''}"></label><label class="field"><span>O que acontece</span><select class="input" name="acao">${Object.entries(ACAO).map(([k, v]) => `<option value="${k}" ${c && c.acao === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>${FR === 'cs' ? `<label class="field"><span>Especialista do Rôni</span><select class="input" name="destino">${Object.entries(R.especialistas).map(([k, l]) => `<option value="${k}" ${c && c.destino === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}<label class="field"><span>Fila de quem assume</span><select class="input" name="fila">${Object.entries(R.filas).map(([k, l]) => `<option value="${k}" ${(c ? c.fila === k : k === (FR === 'sdr' ? 'comercial' : 'cs')) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><label class="field wide"><span>Palavras e expressões que levam a este caminho (separe por vírgula)</span><textarea class="input" name="palavras" required rows="3">${c ? esc(c.palavras) : ''}</textarea></label></div><div class="at-bt"><button class="btn small primary">${c ? 'Salvar' : 'Criar caminho'}</button>${c ? `<label class="small"><input type="checkbox" name="ativo" ${c.ativo ? 'checked' : ''}> ativo</label>` : ''}</div></form>`;
    C.innerHTML = `<div class="card" style="padding-bottom:6px"><h2 style="margin-top:0">Fluxo ${FR === 'sdr' ? 'do lead (SDR)' : 'do cliente (CS)'}</h2><p class="muted" style="margin:0">O caminho que a pessoa percorre com o Rôni, passo a passo. Monte, simule ao lado e publique. As travas de segurança vêm sempre antes.</p><div id="fx-host"></div></div>
      <details class="at-q" style="margin-top:12px"><summary><span>Caminhos por palavra (modo de antes, continua valendo quando o fluxo não se aplica)</span></summary><div class="card"><h2 style="margin-top:0">Caminhos ${FR === 'sdr' ? 'do SDR' : 'do CS'}</h2><p class="muted">Quando a mensagem tem uma destas palavras, a conversa segue o caminho. Você pode ajustar as palavras, criar caminhos novos e desligar os que não ajudam; a mudança vale na hora, aqui e no Órion 2027. As travas de segurança vêm antes de qualquer caminho.</p>
      ${fluxoCaminhos(L, R)}
      ${L.map(c => `<details class="at-q" ${c.ativo ? '' : 'style="opacity:.6"'}><summary><span>${esc(c.nome)}${c.ativo ? '' : ' (desligado)'}</span><span class="badge ${ACAO[c.acao][1]}">${ACAO[c.acao][0]} · fila ${esc(R.filas[c.fila] || c.fila || '')}</span></summary><p class="muted small" style="margin:6px 0 0">${esc(c.palavras)}</p>${form(c)}</details>`).join('') || '<p class="muted">Nenhum caminho.</p>'}
      <details class="at-q"><summary><span>+ Novo caminho</span></summary>${form(null)}</details>
      ${FR === 'sdr' ? `<h3 style="margin:16px 0 6px">Perguntas de qualificação</h3><ol class="small" style="padding-left:20px;margin:0">${R.sdr_perguntas.split('\n').filter(Boolean).map(l => `<li>${esc(l.slice(l.indexOf(':') + 1).trim())}</li>`).join('')}</ol>` : ''}</div></details>`;
    ligarFluxo(C, L);
    if (window.FluxoEditor) FluxoEditor(C.querySelector('#fx-host'), { frente: FR, get, post, aviso: (m, t) => aviso(erro(m), t) });
    C.querySelectorAll('[data-cf]').forEach(f => f.onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); try { await post('caminhos', { ...d, frente: FR, id: f.dataset.cf || undefined, ativo: f.dataset.cf ? !!f.querySelector('[name=ativo]').checked : true }); aviso('Caminho salvo.', 'success'); caminhos(); } catch (x) { aviso(erro(x), 'error'); } });
  }
  async function dados() {
    const C = el('#corpo'); let d;
    try { d = await get('painel?frente=' + FR); } catch (x) { C.innerHTML = `<div class="card"><p class="muted">${esc(erro(x))}</p></div>`; return; }
    const g = d.geral, mx = Math.max(1, ...d.por_caminho.map(x => x.n)); const F = {}; let nF = 0; const t = (n, l, f) => { const k = 'f' + (nF++); F[k] = [l, f]; return `<button type="button" class="card at-kpi" data-f="${k}"><b>${n}</b><span class="muted small">${l} →</span></button>`; };
    C.innerHTML = `<div class="at-st">${t(g.conversas, 'conversas em ' + d.dias + ' dias', null)}${t(g.so_roni, 'só com o Rôni', c => !c.passou_em)}${t(g.com_time, 'com uma pessoa agora', c => c.situacao === 'humano')}${t(d.primeira_resposta_min == null ? '–' : d.primeira_resposta_min + ' min', 'até a 1ª resposta', null)}${t(d.agenda.n, 'horários marcados', c => (c.dados || {}).quer_agenda === true || (c.dados || {}).quer_agenda === 'true')}${t(g.com_card, 'ligadas a um card', c => !!c.card_id)}${FR === 'sdr' ? t(g.qualificados, 'leads qualificados', c => String((c.dados || {}).qualificado) === 'true') + t(g.querem_agenda, 'pediram horário', c => String((c.dados || {}).quer_agenda) === 'true') : ''}</div>
      ${d.chatpro ? `<div class="card"><h2 style="margin-top:0">WhatsApp de hoje (ChatPro)</h2><p class="muted small">O atendimento que já acontece pelo número atual, lido do sistema da operação. É a linha de base para comparar quando o Rôni entrar.</p><div class="at-st">${t(d.chatpro.total, 'atendimentos no período')}${t(d.chatpro.media_dia, 'por dia, em média')}${t(d.chatpro.espera_media == null ? '–' : d.chatpro.espera_media + ' min', 'espera média')}${t(d.chatpro.pior_espera == null ? '–' : d.chatpro.pior_espera + ' min', 'pior dia de espera')}${t(d.chatpro.hora_pico == null ? '–' : d.chatpro.hora_pico + 'h', 'hora de pico')}</div><div style="display:flex;gap:4px;align-items:flex-end;height:90px;margin-top:12px">${(() => { const m = Math.max(1, ...d.chatpro.dias.map(x => x.total)); return d.chatpro.dias.map(x => `<div title="${x.dia.split('-').reverse().join('/')}: ${x.total} atendimentos${x.espera == null ? '' : ', espera média de ' + x.espera + ' min'}" style="flex:1;min-width:6px;height:${Math.max(4, Math.round(x.total / m * 100))}%;border-radius:4px 4px 0 0;background:${x.espera != null && x.espera > 15 ? '#b3261e' : '#0b3c52'}"></div>`).join(''); })()}</div><p class="muted small" style="margin:6px 0 0">Uma barra por dia. Em vermelho, os dias com espera média acima de 15 minutos.</p></div>` : ''}
      <div class="card"><h2 style="margin-top:0">Por caminho</h2>${d.por_caminho.map(x => `<div style="margin:8px 0;cursor:pointer" class="at-cam" data-cam="${esc(x.k)}" title="Ver as conversas deste caminho"><div style="display:flex;justify-content:space-between" class="small"><span>${esc(x.k)}</span><span><b>${x.n}</b> · ${x.passadas} com pessoa</span></div><div style="height:8px;border-radius:4px;background:rgba(0,0,0,.08)"><div style="height:8px;border-radius:4px;width:${Math.round(x.n / mx * 100)}%;background:#0b3c52"></div></div></div>`).join('') || '<p class="muted">Sem conversas no período.</p>'}
      <p><button class="btn small" id="ir-conv">Ver as conversas</button></p></div>
      ${FR === 'sdr' && d.origem.length ? `<div class="card"><h2 style="margin-top:0">Como conheceram a Órion</h2>${d.origem.map(x => `<p class="small at-ori" data-ori="${esc(x.k)}" style="margin:2px 0;cursor:pointer">${esc(x.k)}: <b>${x.n}</b> →</p>`).join('')}</div>` : ''}`;
    el('#ir-conv').onclick = () => verConversas();
    C.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const [l, f] = F[b.dataset.f]; verConversas(l, f); });
    C.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => { const k = b.dataset.cam; verConversas('caminho ' + k, c => (c.caminho || 'Sem caminho') === k); });
    C.querySelectorAll('[data-ori]').forEach(b => b.onclick = () => { const k = b.dataset.ori; verConversas('origem ' + k, c => (((c.dados || {}).origem) || 'não perguntado') === k); });
  }

  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { A.tab = b.dataset.tab; tela(); });
  el('#atualizar').onclick = tela;
  { const ab = new URLSearchParams(location.search).get('aba'); if (ab && document.querySelector(`[data-tab="${ab}"]`)) A.tab = ab; }
  tela();
  setInterval(() => { if (document.visibilityState === 'visible' && A.tab === 'conversas' && !document.querySelector('#resp:focus, .at-m textarea')) tela(); }, 60000);
})();

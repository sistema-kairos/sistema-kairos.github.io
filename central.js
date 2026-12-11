// Central de atendimento (08/12/2026): caixa de entrada única do CS e do SDR, conversa no estilo WhatsApp com a trilha
// de decisão do Rôni, jornada do contato em kanban e respostas rápidas. Tudo passa pelo Órion 2027 (mesmas rotas do Atendimento).
(() => {
  if (window.SEM_ACESSO) return;
  const S = { aba: 'caixa', frente: '', sit: '', busca: '', conv: null, lista: undefined, kbFrente: 'cs' };
  const el = s => document.querySelector(s);
  const eu = String((Store.getSession() || {}).email || '').toLowerCase();
  const aviso = (m, t) => toast(m, t || 'info');
  const erro = e => { const m = String(e && e.message || e); const j = m.match(/\{.*\}/s); try { return j ? (JSON.parse(j[0]).message || m) : m; } catch { return m; } };
  async function api(path, opts = {}, de_novo = true) {
    const s = Store.settings(); const sess = Store.getSession();
    const r = await fetch(`${s.supabaseUrl}/rest/v1/atendimento/${path}`, { ...opts, headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${sess?.access_token || ''}`, 'Content-Type': 'application/json' } });
    if (r.status === 401 && de_novo) { try { await Store.carregarPerfil(); } catch {} return api(path, opts, false); }
    if (r.status === 401) { location.href = 'login.html'; throw new Error('Sessão expirada'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || ('Erro ' + r.status)); return j;
  }
  const post = (p, b) => api(p, { method: 'POST', body: JSON.stringify(b) });
  const acao = b => post('acao', b);
  const hora = t => t ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  const soHora = t => t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const tel = t => { const d = String(t || '').replace(/^55/, ''); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : (t || ''); };
  const nome = c => c.cliente_nome || c.card_nome || (c.frente === 'sdr' ? 'Lead sem nome' : 'Contato não cadastrado');
  const iniciais = c => nome(c).split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';
  const espera = c => Math.max(0, Math.round((Date.now() - new Date(c.atualizado)) / 60000));
  const esperaTxt = m => m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' d';
  const SIT = { aberta: ['Com o Rôni', 'ok'], humano: ['Com o time', 'down'], encerrada: ['Encerrada', 'neutral'] };
  const FR = { cs: ['CS', 'cliente'], sdr: ['SDR', 'lead'] };

  // ---------- jornada (etapas do kanban) ----------
  const ETAPAS = {
    cs: [['nova', 'Nova', '#7b8a95'], ['com_roni', 'Com o Rôni', '#22b8d4'], ['com_time', 'Com o time', '#f2a516'], ['resolvida', 'Resolvida', '#1a9e5c'], ['encerrada', 'Encerrada', '#0b3c52']],
    sdr: [['novo', 'Novo', '#7b8a95'], ['com_roni', 'Com o Rôni', '#22b8d4'], ['qualificado', 'Qualificado', '#6d5bd0'], ['horario', 'Horário marcado', '#f2a516'], ['virou_card', 'Virou card no CRM', '#1a9e5c'], ['perdido', 'Perdido', '#d03b3b']],
  };
  const etapaDe = c => { if (c.etapa) return c.etapa; const d = c.dados || {};
    if (c.frente === 'sdr') { if (c.card_id) return 'virou_card'; if (d.agendado) return 'horario'; if (String(d.qualificado) === 'true') return 'qualificado'; if (c.situacao === 'encerrada') return 'perdido'; return c.rodadas_ia > 0 || c.situacao === 'humano' ? 'com_roni' : 'novo'; }
    if (c.situacao === 'encerrada') return 'encerrada'; if (c.situacao === 'humano') return 'com_time'; return c.rodadas_ia > 0 ? 'com_roni' : 'nova'; };
  const etapaNome = c => ((ETAPAS[c.frente] || ETAPAS.cs).find(e => e[0] === etapaDe(c)) || [, '—'])[1];
  async function moverEtapa(c, etapa) {
    // mantém a situação da conversa coerente com a etapa
    if (['com_time'].includes(etapa) && c.situacao !== 'humano') await acao({ conversa: c.id, acao: 'assumir' });
    if (['com_roni', 'nova', 'novo'].includes(etapa) && c.situacao === 'humano') await acao({ conversa: c.id, acao: 'devolver' });
    if (['encerrada', 'perdido', 'resolvida'].includes(etapa) && c.situacao !== 'encerrada') await acao({ conversa: c.id, acao: 'encerrar', motivo: etapa === 'perdido' ? 'lead perdido' : 'resolvido' });
    await acao({ conversa: c.id, acao: 'etapa', etapa });
  }

  // ---------- respostas rápidas (cs_rapidas e sdr_rapidas no Kairos) ----------
  const rapidas = { cs: [], sdr: [] };
  async function carregaRapidas() { for (const f of ['cs', 'sdr']) { try { rapidas[f] = Store.podeLer(f + '_rapidas') ? await Store.list(f + '_rapidas') : []; } catch { rapidas[f] = []; } } }

  async function carregar() {
    try { S.lista = await api('conversas'); } catch (e) { S.lista = null; S.erro = erro(e); }
  }
  function ordenar(l) { // quem espera o time primeiro (mais antigo no topo), depois rascunhos, depois o resto por mais recente
    const p = c => c.situacao === 'humano' ? 0 : c.rascunhos > 0 ? 1 : c.situacao === 'aberta' ? 2 : 3;
    return l.slice().sort((a, b) => p(a) - p(b) || (p(a) === 0 ? new Date(a.atualizado) - new Date(b.atualizado) : new Date(b.atualizado) - new Date(a.atualizado)));
  }
  const FILTROS = { humano: ['Esperando o time', c => c.situacao === 'humano'], rasc: ['Com rascunho', c => c.rascunhos > 0], aberta: ['Com o Rôni', c => c.situacao === 'aberta'], minhas: ['Minhas', c => String(c.responsavel || '').toLowerCase() === eu || String(c.responsavel || '').toLowerCase() === eu.split('@')[0]], encerrada: ['Encerradas', c => c.situacao === 'encerrada'] };
  const visiveis = () => ordenar((S.lista || []).filter(c => (!S.frente || c.frente === S.frente) && (!S.sit || FILTROS[S.sit][1](c)) && (!S.busca || norm(nome(c) + ' ' + c.telefone + ' ' + (c.ultima || '') + ' ' + (c.caminho || '')).includes(norm(S.busca)))));

  // ---------- tela ----------
  async function tela() {
    $$('[data-aba]').forEach(b => b.setAttribute('aria-selected', b.dataset.aba === S.aba));
    if (S.lista === undefined || S.recarregar) { S.recarregar = false; await carregar(); }
    if (S.lista === null) { el('#corpo').innerHTML = `<div class="card"><h2 style="margin-top:0">Central indisponível</h2><p class="muted">${esc(S.erro)}</p><p><a class="btn" href="atendimento.html">Abrir o Atendimento</a></p></div>`; el('#kp').innerHTML = ''; return; }
    kpis();
    ({ caixa, jornada, rapidas: telaRapidas, pronto: telaPronto })[S.aba]();
  }
  function kpis() {
    const L = S.lista.filter(c => !S.frente || c.frente === S.frente);
    const n = k => L.filter(FILTROS[k][1]).length;
    Dash.kpis2('#kp', [
      { label: 'Esperando o time', value: String(n('humano')), cls: n('humano') ? 'alerta' : '', sub: L.filter(FILTROS.humano[1]).length ? 'mais antiga: ' + esperaTxt(Math.max(...L.filter(FILTROS.humano[1]).map(espera))) : 'ninguém esperando', abre: () => filtra('humano') },
      { label: 'Rascunhos para aprovar', value: String(L.reduce((s, c) => s + (c.rascunhos || 0), 0)), sub: `em ${n('rasc')} conversa(s)`, abre: () => filtra('rasc') },
      { label: 'Com o Rôni', value: String(n('aberta')), sub: 'respondendo sozinho', abre: () => filtra('aberta') },
      { label: 'Minhas', value: String(n('minhas')), sub: 'que você assumiu', abre: () => filtra('minhas') },
    ]);
  }
  function filtra(k) { S.sit = S.sit === k ? '' : k; S.aba = 'caixa'; S.conv = null; tela(); }

  function caixa() {
    const L = visiveis();
    if (S.conv && !L.find(c => c.id === S.conv)) S.conv = null;
    if (!S.conv && L.length && innerWidth > 900) S.conv = L[0].id;
    el('#corpo').innerHTML = `<div class="ct">
      <aside class="ct-lista">
        <div class="ct-busca"><input class="input" type="search" id="busca" placeholder="Buscar nome, telefone, mensagem ou caminho" value="${esc(S.busca)}"></div>
        ${(() => { const T = S.lista || [], doFr = T.filter(c => !S.frente || c.frente === S.frente);
          return `<div class="ct-seg" role="tablist" aria-label="Frente">${[['', 'Todas'], ['cs', 'Clientes (CS)'], ['sdr', 'Leads (SDR)']].map(([k, t]) => `<button role="tab" data-fr="${k}" aria-selected="${S.frente === k}">${t}<span>${T.filter(c => !k || c.frente === k).length}</span></button>`).join('')}</div>
          <div class="ct-sits" aria-label="Situação">${Object.entries(FILTROS).map(([k, [t, f]]) => { const n = doFr.filter(f).length;
            return `<button class="ct-sit s-${k}" data-sit="${k}" aria-pressed="${S.sit === k}" ${n || S.sit === k ? '' : 'data-zero'}><i></i>${t}<b>${n}</b></button>`; }).join('')}</div>`; })()}
        <div class="ct-itens">${L.length ? L.map(c => { const s = SIT[c.situacao] || [c.situacao, 'neutral']; const e = espera(c);
          return `<button class="ct-item ${c.id === S.conv ? 'on' : ''}" data-c="${esc(c.id)}">
            <span class="ct-av ${c.frente}">${esc(iniciais(c))}</span>
            <span class="ct-it"><span class="ct-l1"><b>${esc(nome(c))}</b><small class="${c.situacao === 'humano' && e > 30 ? 'tarde' : ''}">${c.situacao === 'humano' ? 'espera ' + esperaTxt(e) : soHora(c.atualizado)}</small></span>
              <span class="ct-l2">${esc(c.ultima || '')}</span>
              <span class="ct-l3"><span class="ct-tag ${c.frente}">${FR[c.frente] ? FR[c.frente][0] : c.frente}</span><span class="badge ${s[1]}">${s[0]}</span>${c.rascunhos ? `<span class="ct-n">${c.rascunhos}</span>` : ''}</span></span></button>`; }).join('')
          : `<div class="ct-vazio"><p>${S.lista.length ? 'Nenhuma conversa com esse filtro.' : 'Nenhuma conversa ainda. Enquanto o WhatsApp oficial não está ligado, as conversas nascem pelo Ensaio.'}</p>${S.lista.length ? '<button class="btn small" id="limpar">Limpar filtros</button>' : '<a class="btn small primary" href="atendimento.html">Fazer um ensaio no CS</a> <a class="btn small" href="sdr.html">Ensaio no SDR</a>'}</div>`}</div>
      </aside>
      <section class="ct-chat" id="chat">${S.conv ? '<p class="muted" style="padding:20px">Carregando…</p>' : '<div class="ct-escolha"><b>Escolha uma conversa</b><span>As que esperam o time aparecem primeiro.</span></div>'}</section>
      <aside class="ct-lado" id="lado"></aside></div>`;
    const b = el('#busca'); b.oninput = () => { S.busca = b.value; const p = b.selectionStart; caixa(); const nb = el('#busca'); nb.focus(); nb.setSelectionRange(p, p); };
    $$('[data-fr]').forEach(x => x.onclick = () => { S.frente = x.dataset.fr; S.conv = null; kpis(); caixa(); });
    $$('[data-sit]').forEach(x => x.onclick = () => { S.sit = S.sit === x.dataset.sit ? '' : x.dataset.sit; S.conv = null; caixa(); });
    $$('[data-c]').forEach(x => x.onclick = () => { S.conv = x.dataset.c; caixa(); });
    if (el('#limpar')) el('#limpar').onclick = () => { S.frente = ''; S.sit = ''; S.busca = ''; tela(); };
    if (S.conv) conversa();
  }

  async function conversa() {
    const H = el('#chat'), Ld = el('#lado'); let j;
    try { j = await api('conversa?id=' + encodeURIComponent(S.conv)); } catch (e) { H.innerHTML = `<p class="muted" style="padding:20px">${esc(erro(e))}</p>`; return; }
    const c = j.conversa; const s = SIT[c.situacao] || [c.situacao, 'neutral']; const pg = c.frente === 'sdr' ? 'sdr.html' : 'atendimento.html';
    const ultCliente = [...j.mensagens].reverse().find(m => m.de === 'cliente');
    H.innerHTML = `<header class="ct-topo"><span class="ct-av ${c.frente}">${esc(iniciais(c))}</span><div><b>${esc(nome(c))}</b><small>${esc(tel(c.telefone))} · ${c.canal === 'ensaio' ? 'ensaio' : c.canal === 'chatpro' ? 'WhatsApp · chatPro (espelho)' : 'WhatsApp'} · ${FR[c.frente] ? FR[c.frente][0] : ''} · ${esc(etapaNome(c))}${c.responsavel ? ' · com ' + esc(String(c.responsavel).split('@')[0]) : ''}</small></div><span class="badge ${s[1]}">${s[0]}</span>
        <div class="ct-acoes">${c.situacao === 'encerrada' ? '' : c.situacao === 'aberta' ? '<button class="btn small" data-a="assumir">Assumir</button>' : (c.canal === 'chatpro' ? '' : '<button class="btn small" data-a="devolver">Devolver ao Rôni</button>')}${c.situacao === 'encerrada' ? '' : '<button class="btn small ghost" data-a="encerrar">Encerrar</button>'}<a class="btn small ghost" href="${pg}">Abrir no ${c.frente === 'sdr' ? 'SDR' : 'Atendimento'}</a></div></header>
      ${c.passou_motivo ? `<div class="ct-faixa">Passou para o time: ${esc(c.passou_motivo)}</div>` : ''}
      ${c.passou_resumo ? `<div class="ct-faixa" style="white-space:pre-wrap;background:var(--surface-2);color:var(--text-2)"><b>Resumo para quem assume:</b>\n${esc(c.passou_resumo)}</div>` : ''}
      <div class="ct-msgs" id="msgs">${j.mensagens.map(m => bolha(m, c)).join('') || '<p class="muted" style="text-align:center">Sem mensagens.</p>'}</div>
      ${c.situacao === 'encerrada' ? `<div class="ct-fim">Encerrada em ${hora(c.encerrada_em)}${c.motivo_fim ? ' · ' + esc(c.motivo_fim) : ''}</div>` : c.canal === 'chatpro' && !j.chatpro_envia ? `<div class="ct-fim" style="text-align:left">Conversa do chatPro: por enquanto, responda pelo chatPro e a resposta aparece aqui sozinha. Use <b>Assumir</b> para marcar quem está cuidando e <b>Encerrar</b> quando resolver.</div>` : `<footer class="ct-escrever">
        <button class="btn small ghost" id="rap" title="Respostas rápidas">⚡ Rápidas</button>
        <textarea class="input" id="resp" rows="2" placeholder="${c.canal === 'chatpro' ? 'Responder pelo número do chatPro' : 'Responder como time (o Rôni se cala nesta conversa)'}"></textarea>
        <button class="btn primary" id="enviar">Enviar</button></footer><div class="ct-rap" id="rapl" hidden></div>`}`;
    const M = el('#msgs'); M.scrollTop = M.scrollHeight;
    $$('[data-a]', H).forEach(b => b.onclick = async () => { b.disabled = true; try { await acao({ conversa: c.id, acao: b.dataset.a }); aviso(b.dataset.a === 'assumir' ? 'Você assumiu a conversa.' : b.dataset.a === 'devolver' ? 'Conversa devolvida ao Rôni.' : 'Conversa encerrada.', 'ok'); S.recarregar = true; tela(); } catch (e) { b.disabled = false; aviso(erro(e), 'error'); } });
    $$('[data-por]', H).forEach(b => b.onclick = () => { const d = el('#por-' + b.dataset.por); d.hidden = !d.hidden; b.textContent = d.hidden ? 'Por que o Rôni respondeu assim?' : 'Esconder o motivo'; });
    $$('[data-ok]', H).forEach(b => b.onclick = () => aprovar(c, b.dataset.ok, null, ultCliente));
    $$('[data-no]', H).forEach(b => b.onclick = async () => { try { await acao({ conversa: c.id, acao: 'descartar', mensagem: b.dataset.no }); aviso('Rascunho descartado.', 'ok'); S.recarregar = true; tela(); } catch (e) { aviso(erro(e), 'error'); } });
    $$('[data-ed]', H).forEach(b => b.onclick = () => { const m = j.mensagens.find(x => x.id === b.dataset.ed); const box = el('#bm-' + m.id);
      box.innerHTML = `<textarea class="input" id="ed-${esc(m.id)}" rows="4">${esc(m.texto)}</textarea><div class="ct-bt"><button class="btn small primary" id="sv-${esc(m.id)}">Enviar corrigido</button><button class="btn small ghost" id="cx-${esc(m.id)}">Cancelar</button></div>`;
      el('#sv-' + m.id).onclick = () => aprovar(c, m.id, el('#ed-' + m.id).value, ultCliente, m.texto); el('#cx-' + m.id).onclick = () => conversa(); });
    const env = el('#enviar'); if (env) env.onclick = async () => { const t = el('#resp').value.trim(); if (!t) return aviso('Escreva a resposta.', 'error'); env.disabled = true;
      try { await acao({ conversa: c.id, acao: 'responder', texto: t }); aviso('Enviado.', 'ok'); S.recarregar = true; tela(); } catch (e) { env.disabled = false; aviso(erro(e), 'error'); } };
    const rb = el('#rap'); if (rb) rb.onclick = () => { const box = el('#rapl'); const l = rapidas[c.frente] || [];
      box.hidden = !box.hidden; box.innerHTML = l.length ? l.map((r, i) => `<button class="ct-rapi" data-ri="${i}"><b>${esc(r.titulo || 'Resposta')}</b><span>${esc(String(r.texto || '').slice(0, 90))}</span></button>`).join('') : `<p class="muted small" style="margin:6px">Nenhuma resposta rápida do ${FR[c.frente][0]} ainda.</p>`;
      box.insertAdjacentHTML('beforeend', '<button class="ct-rapi" data-nova="1"><b>+ Criar resposta rápida</b><span>abre a aba Respostas rápidas</span></button>');
      $$('[data-ri]', box).forEach(x => x.onclick = () => { const t = el('#resp'); t.value = (t.value ? t.value + '\n' : '') + l[+x.dataset.ri].texto; box.hidden = true; t.focus(); });
      box.querySelector('[data-nova]').onclick = () => { S.aba = 'rapidas'; S.kbFrente = c.frente; tela(); }; };
    lado(c, j, Ld);
  }
  function bolha(m, c) {
    const mt = m.meta || {}; const k = m.de === 'cliente' ? 'cl' : m.de === 'cs' ? 'tm' : 'ro'; const rasc = m.estado === 'rascunho';
    const motivo = [mt.caminho || (k === 'ro' && c.caminho ? c.caminho : ''), ...(mt.evidencia || [])].filter(Boolean);
    return `<div class="ct-b ${k} ${rasc ? 'rasc' : ''} ${m.estado === 'descartada' ? 'desc' : ''}"><div class="ct-bt0" id="bm-${esc(m.id)}">${esc(m.texto)}</div>
      <small>${k === 'cl' ? (c.frente === 'sdr' ? 'lead' : 'cliente') : k === 'tm' ? 'time' + (m.por ? ' · ' + esc(String(m.por).split('@')[0]) : '') : 'Rôni'} · ${soHora(m.ts)}${rasc ? ' · <b>rascunho</b>' : ''}${mt.editada ? ' · corrigida' : ''}${mt.bloqueio ? ' · <b>bloqueado: ' + esc(mt.bloqueio) + '</b>' : ''}</small>
      ${k === 'ro' && (motivo.length || mt.bloqueio) ? `<button class="ct-por" data-por="${esc(m.id)}">Por que o Rôni respondeu assim?</button><div class="ct-trilha" id="por-${esc(m.id)}" hidden>${motivo.length ? motivo.map(x => `<span>${esc(x)}</span>`).join('') : ''}${mt.bloqueio ? `<span class="rd">trava: ${esc(mt.bloqueio)}</span>` : ''}</div>` : ''}
      ${rasc ? `<div class="ct-bt"><button class="btn small primary" data-ok="${esc(m.id)}">Aprovar e enviar</button><button class="btn small" data-ed="${esc(m.id)}">Corrigir</button><button class="btn small ghost" data-no="${esc(m.id)}">Descartar</button></div>` : ''}</div>`;
  }
  // aprovar (com ou sem correção). Correção pode virar resposta da base, que um sócio aprova no Órion 2027.
  async function aprovar(c, id, texto, ultCliente, original) {
    const corrigiu = texto != null && texto.trim() && texto.trim() !== String(original || '').trim();
    try {
      await acao({ conversa: c.id, acao: 'aprovar', mensagem: id, ...(texto != null ? { texto } : {}) });
      aviso(corrigiu ? 'Enviado com a sua correção.' : 'Rascunho aprovado e enviado.', 'ok');
      if (corrigiu && ultCliente) openModal({ title: 'Ensinar o Rôni com essa correção?', body: `<p>Se a sua resposta vale para outros ${c.frente === 'sdr' ? 'leads' : 'clientes'}, ela vira uma sugestão em Perguntas e respostas. Um sócio aprova no Órion 2027 antes de o Rôni usar.</p>
          <label class="field"><span>Pergunta</span><input class="input" id="rg-p" value="${esc(String(ultCliente.texto).slice(0, 200))}"></label><label class="field" style="margin-top:8px"><span>Resposta</span><textarea class="input" id="rg-r" rows="4">${esc(texto.trim())}</textarea></label>
          <p class="muted small">Não coloque dados deste ${c.frente === 'sdr' ? 'lead' : 'cliente'} (nome, valores, telefone): a resposta vale para todos.</p>`,
        actions: [{ label: 'Agora não', cls: 'ghost' }, { label: 'Enviar para aprovação', cls: 'primary', onClick: async () => { await post('base', { titulo: el('#rg-p').value, texto: el('#rg-r').value, assunto: c.caminho || (c.frente === 'sdr' ? 'Comercial' : 'Outros'), status: 'pendente' }); aviso('Sugestão enviada para aprovação.', 'ok'); } }] });
      S.recarregar = true; tela();
    } catch (e) { aviso(erro(e), 'error'); }
  }
  /* 09/12: cadastrar o contato pela conversa: vira contato autorizado do cliente e o Rôni passa a reconhecer o número. */
  async function cadastrarContato(c) {
    let cl; try { cl = await api('clientes'); } catch (e) { aviso(erro(e), 'error'); return; }
    openModal({ title: 'Adicionar contato', body: `<p class="muted small">${esc(tel(c.telefone))}: o número passa a ser contato autorizado do cliente escolhido.</p>
      <label class="field"><span>Nome do contato</span><input class="input" id="cc-n" placeholder="Ex.: Maria (gerente)"></label>
      <label class="field" style="margin-top:8px"><span>Cliente</span><input class="input" id="cc-b" placeholder="Buscar cliente" style="margin-bottom:6px"><select class="input" id="cc-c" size="6">${cl.map(x => `<option value="${esc(x.id)}" ${String(x.id) === String(c.cliente_id) ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
      <label class="field" style="margin-top:8px"><span>Pode tratar de</span><select class="input" id="cc-p"><option value="operacao">Operação</option><option value="financeiro">Financeiro</option><option value="ambos">Operação e financeiro</option></select></label>
      <p class="muted small">Financeiro libera boletos e faturas para este número. Na dúvida, deixe só Operação.</p>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Salvar contato', cls: 'primary', onClick: async () => {
        const r = await post('cadastrar', { conversa: c.id, nome: el('#cc-n').value, cliente_id: el('#cc-c').value, papel: el('#cc-p').value });
        aviso('Contato salvo: ' + r.cliente_nome + '.', 'ok'); S.recarregar = true; tela(); } }] });
    const b = el('#cc-b'), sel = el('#cc-c'); b.oninput = () => { const q = b.value.toLowerCase(); [...sel.options].forEach(o => { o.hidden = q && !o.textContent.toLowerCase().includes(q); }); };
    el('#cc-n').focus();
  }
  function lado(c, j, L) {
    const d = c.dados || {}; const et = ETAPAS[c.frente] || ETAPAS.cs;
    L.innerHTML = `<div class="ct-card"><h3>Jornada</h3><select class="input" id="etapa">${et.map(([k, n]) => `<option value="${k}" ${k === etapaDe(c) ? 'selected' : ''}>${n}</option>`).join('')}</select><small class="muted">Mudar aqui move o card no quadro da Jornada.</small></div>
      <div class="ct-card"><h3>${c.frente === 'sdr' ? 'Lead' : 'Cliente'}</h3>
        <p>${esc(nome(c))}<br><small class="muted">${esc(tel(c.telefone))}</small></p>
        <div class="ct-cta">${Dash.acoesHTML({ loja: c.cliente_nome || c.card_nome || '', nome_cliente: c.cliente_nome || '', telefone: c.telefone })}</div>
        ${c.frente === 'cs' && c.cliente_id ? '<button class="btn small" id="vercli">Abrir o card do cliente</button>' : ''}
        ${c.frente === 'cs' ? `<button class="btn small ${c.cliente_id ? 'ghost' : 'primary'}" id="cadct">${c.cliente_id ? 'Editar contato' : 'Adicionar contato'}</button>` : ''}
        ${c.card_id ? `<a class="btn small" href="crm.html?id=${encodeURIComponent(c.card_id)}">Abrir o card no CRM</a>` : `<a class="btn small ghost" href="${c.frente === 'sdr' ? 'sdr.html' : 'atendimento.html'}">Ligar a um card do CRM</a>`}</div>
      <div class="ct-card"><h3>Atendimento</h3><dl><dt>Caminho</dt><dd>${esc(c.caminho || 'nenhum ainda')}</dd><dt>Respostas do Rôni</dt><dd>${c.rodadas_ia || 0}</dd>${c.responsavel ? `<dt>Responsável</dt><dd>${esc(String(c.responsavel).split('@')[0])}</dd>` : ''}${c.humor ? `<dt>Humor</dt><dd>${esc(c.humor)}</dd>` : ''}</dl></div>
      ${(j.agenda || []).length ? `<div class="ct-card"><h3>Agenda</h3>${j.agenda.map(a => `<p class="small">${fmt.date(a.data)}${a.hora ? ' ' + a.hora : ''} · ${esc(a.titulo)}${a.na_agenda ? '' : ' <span class="muted">(só na conversa)</span>'}</p>`).join('')}</div>` : ''}
      ${c.frente === 'sdr' && (j.perguntas || []).length ? `<div class="ct-card"><h3>Qualificação ${String(d.qualificado) === 'true' ? '<span class="badge ok">qualificado</span>' : ''}</h3><dl>${j.perguntas.map(q => `<dt>${esc(q.pergunta)}</dt><dd>${d[q.campo] == null || d[q.campo] === '' ? '<span class="muted">ainda não respondeu</span>' : esc(d[q.campo])}</dd>`).join('')}</dl></div>` : ''}`;
    Dash.ligarAcoes(L.querySelector('.ct-cta'), { loja: c.cliente_nome || c.card_nome || '', nome_cliente: c.cliente_nome || '', telefone: c.telefone, hub: '' }, () => {});
    el('#etapa').onchange = async e => { try { await moverEtapa(c, e.target.value); aviso('Etapa atualizada.', 'ok'); S.recarregar = true; tela(); } catch (x) { aviso(erro(x), 'error'); } };
    const cc = el('#cadct'); if (cc) cc.onclick = () => cadastrarContato(c);
    const vc = el('#vercli'); if (vc) vc.onclick = () => Dash.cliente({ loja: c.cliente_nome, nome_cliente: c.cliente_nome });
  }

  // ---------- jornada (kanban) ----------
  function jornada() {
    const f = S.kbFrente; const L = (S.lista || []).filter(c => c.frente === f);
    el('#corpo').innerHTML = `<div class="ct-chips" style="margin-bottom:12px">${['cs', 'sdr'].map(k => `<button class="ct-chip" data-kf="${k}" aria-pressed="${f === k}">${k === 'cs' ? 'CS · clientes' : 'SDR · leads'} (${(S.lista || []).filter(c => c.frente === k).length})</button>`).join('')}</div><div id="kb"></div>`;
    $$('[data-kf]').forEach(b => b.onclick = () => { S.kbFrente = b.dataset.kf; jornada(); });
    Kanban({ el: '#kb', colunas: ETAPAS[f].map(([id, nome, cor]) => ({ id, nome, cor, vazio: 'Ninguém aqui', limite: ['encerrada', 'perdido', 'resolvida'].includes(id) ? 8 : 0 })), itens: L,
      colunaDe: etapaDe,
      card: c => { const e = espera(c); return `<b>${esc(nome(c))}</b><small>${esc(c.ultima || '').slice(0, 70)}</small><span class="kb-t">${c.situacao === 'humano' ? `<span class="${e > 30 ? 'rd' : 'al'}">espera ${esperaTxt(e)}</span>` : `<span>${soHora(c.atualizado)}</span>`}${c.rascunhos ? `<span class="al">${c.rascunhos} rascunho</span>` : ''}${c.caminho ? `<span>${esc(c.caminho)}</span>` : ''}</span>`; },
      aoAbrir: c => { S.aba = 'caixa'; S.frente = ''; S.sit = ''; S.conv = c.id; tela(); },
      aoMover: async (c, etapa) => { await moverEtapa(c, etapa); c.etapa = etapa; aviso(`${nome(c)}: ${ETAPAS[f].find(x => x[0] === etapa)[1]}.`, 'ok'); S.recarregar = true; } });
  }

  // ---------- respostas rápidas ----------
  async function telaRapidas() {
    const f = S.kbFrente; const t = f + '_rapidas'; const pode = Store.podeEditar(t); const l = rapidas[f];
    el('#corpo').innerHTML = `<div class="ct-chips" style="margin-bottom:12px">${['cs', 'sdr'].map(k => `<button class="ct-chip" data-kf="${k}" aria-pressed="${f === k}">${k === 'cs' ? 'CS · clientes' : 'SDR · leads'} (${rapidas[k].length})</button>`).join('')}</div>
      <div class="card"><p class="muted" style="margin-top:0">Modelos que o time insere na conversa com um clique (botão ⚡ Rápidas). ${pode ? '' : 'Seu perfil só consulta esta lista.'}</p>
      ${l.length ? `<div class="ct-rlist">${l.map((r, i) => `<div class="ct-r"><div><b>${esc(r.titulo || 'Resposta')}</b><p>${esc(r.texto || '')}</p></div>${pode ? `<div class="ct-bt"><button class="btn small" data-re="${i}">Editar</button><button class="btn small ghost danger" data-rx="${i}">Excluir</button></div>` : ''}</div>`).join('')}</div>` : '<p>Nenhuma resposta rápida ainda.</p>'}
      ${pode ? '<button class="btn primary" id="rnova">+ Nova resposta rápida</button>' : ''}</div>`;
    $$('[data-kf]').forEach(b => b.onclick = () => { S.kbFrente = b.dataset.kf; telaRapidas(); });
    const form = r => openModal({ title: r ? 'Editar resposta rápida' : 'Nova resposta rápida', body: `<label class="field"><span>Título (para achar rápido)</span><input class="input" id="rt" value="${esc(r?.titulo || '')}" placeholder="Ex.: Boas-vindas"></label><label class="field" style="margin-top:8px"><span>Texto</span><textarea class="input" id="rx" rows="5">${esc(r?.texto || '')}</textarea></label>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Salvar', cls: 'primary', onClick: async () => { const tt = el('#rt').value.trim(), xx = el('#rx').value.trim(); if (!tt || !xx) { aviso('Preencha título e texto.', 'error'); return false; } await Store.save(t, { ...(r || {}), titulo: tt, texto: xx }); await carregaRapidas(); telaRapidas(); aviso('Salvo.', 'ok'); } }] });
    const n = el('#rnova'); if (n) n.onclick = () => form(null);
    $$('[data-re]').forEach(b => b.onclick = () => form(l[+b.dataset.re]));
    $$('[data-rx]').forEach(b => b.onclick = () => openModal({ title: 'Excluir esta resposta rápida?', body: `<p>${esc(l[+b.dataset.rx].titulo || '')}</p>`, actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Excluir', cls: 'primary', onClick: async () => { await Store.remove(t, l[+b.dataset.rx].id); await carregaRapidas(); telaRapidas(); } }] }));
  }

  // ---------- Pronto para ligar: a configuração item a item, com onde corrigir ----------
  const ONDE = {
    base: f => [f === 'sdr' ? 'sdr.html?aba=perguntas' : 'atendimento.html?aba=perguntas', 'Abrir Perguntas e respostas'],
    lacunas: () => ['atendimento.html?aba=dados', 'Ver as perguntas sem resposta'],
    caminhos: f => [f === 'sdr' ? 'sdr.html?aba=caminhos' : 'atendimento.html?aba=caminhos', 'Abrir Caminhos'],
    testes: () => ['atendimento.html?aba=ensaio', 'Fazer ensaio'],
    contatos: () => ['atendimento.html?aba=ensaio', 'Ver contatos'],
    central: () => ['#rasc', 'Revisar rascunhos'],
    propostas: () => ['propostas.html', 'Abrir Propostas'],
    revisao: () => ['atendimento.html?aba=perguntas', 'Abrir Perguntas e respostas'],
    orion: () => [null, 'No Órion 2027 › Rôni › Atendimento › Configurar (sócio)'],
    meta: () => [null, 'Fase 3 do plano (cadastro na Meta)'],
  };
  async function telaPronto() {
    el('#corpo').innerHTML = '<div class="card"><p class="muted">Conferindo a configuração…</p></div>';
    let P; try { P = await api('prontidao'); } catch (e) { el('#corpo').innerHTML = `<div class="card"><p class="muted">${esc(erro(e))}</p></div>`; return; }
    const cor = { ok: ['Pronto', 'ok'], aviso: ['Atenção', 'warn'], falta: ['Falta', 'down'] }, FRN = { cs: 'CS', sdr: 'SDR', ambos: 'CS e SDR' };
    const grupo = st => P.itens.filter(i => i.estado === st);
    const linha = i => { const [href, txt] = (ONDE[i.onde] || (() => [null, '']))(i.frente);
      return `<li class="pr-i ${i.estado}"><span class="pr-dot"></span><div><b>${esc(i.titulo)}</b> <span class="ct-tag ${i.frente === 'ambos' ? '' : i.frente}">${FRN[i.frente]}</span><p>${esc(i.detalhe)}</p></div>
        ${i.estado === 'ok' ? '<span class="badge ok">Pronto</span>' : href ? `<a class="btn small ${i.estado === 'falta' ? 'primary' : ''}" href="${href}" ${href === '#rasc' ? 'data-rasc' : ''}>${esc(txt)}</a>` : `<span class="muted small" style="max-width:220px;text-align:right">${esc(txt)}</span>`}</li>`; };
    const n = st => grupo(st).length;
    el('#corpo').innerHTML = `<div class="pr">
      <div class="pr-topo"><div class="pr-anel" style="--p:${P.pct}"><b>${P.pct}%</b><span>pronto</span></div>
        <div><h2>Pronto para ligar o WhatsApp oficial?</h2><p class="muted">Cada item vermelho ou amarelo leva ao lugar onde se corrige. Modo atual: <b>${P.modo === 'envio' ? 'envio automático' : 'rascunho (o time aprova antes de sair)'}</b>.</p>
        <div class="pr-cont"><span class="badge down">${n('falta')} falta</span><span class="badge warn">${n('aviso')} atenção</span><span class="badge ok">${n('ok')} pronto</span></div></div>
</div>
      ${['falta', 'aviso', 'ok'].filter(n).map(st => `<h3 class="pr-h">${cor[st][0]}</h3><ul class="pr-l">${grupo(st).map(linha).join('')}</ul>`).join('')}</div>`;
    $$('[data-rasc]').forEach(a => a.onclick = e => { e.preventDefault(); S.aba = 'caixa'; S.sit = 'rasc'; tela(); });
  }
  // ---------- exportar conversas para planilha (uma linha por mensagem) ----------
  function exportar() {
    openModal({ title: 'Exportar conversas', body: `<label class="field"><span>Frente</span><select class="input" id="ex-f"><option value="">CS e SDR</option><option value="cs">CS · clientes</option><option value="sdr">SDR · leads</option></select></label>
      <label class="field" style="margin-top:8px"><span>Período</span><select class="input" id="ex-d"><option value="7">Últimos 7 dias</option><option value="30" selected>Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="365">Último ano</option></select></label>
      <p class="muted small">Sai uma planilha (CSV) com uma linha por mensagem: data, frente, cliente ou lead, caminho, assunto, humor, situação, quem escreveu e o texto. A exportação fica registrada.</p>`,
      actions: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Baixar planilha', cls: 'primary', onClick: async () => {
        const f = el('#ex-f').value, d = el('#ex-d').value;
        let j; try { j = await api(`exportar?dias=${d}${f ? '&frente=' + f : ''}`); } catch (e) { aviso(erro(e), 'error'); return false; }
        const C = Object.fromEntries(j.conversas.map(c => [c.id, c])), DE = { cliente: 'Cliente', roni: 'Rôni', cs: 'Time' };
        const cab = ['Conversa', 'Data e hora', 'Frente', 'Canal', 'Cliente ou lead', 'Telefone', 'Caminho', 'Assunto', 'Humor', 'Situação', 'Etapa', 'Passou para o time', 'Motivo da passagem', 'Quem escreveu', 'Estado da mensagem', 'Por', 'Texto'];
        const q = v => { const x = String(v ?? '').replace(/\r?\n/g, ' ').replace(/"/g, '""'); return /[;"]/.test(x) ? `"${x}"` : x; };
        const linhas = j.mensagens.map(m => { const c = C[m.conversa_id] || {}; return [c.id, new Date(m.ts).toLocaleString('pt-BR'), (c.frente || '').toUpperCase(), c.canal, c.cliente_nome || c.card_nome || '', c.telefone, c.caminho, c.categoria, c.humor, c.situacao, c.etapa, c.passou_em ? new Date(c.passou_em).toLocaleString('pt-BR') : '', c.passou_motivo, DE[m.de] || m.de, m.estado, m.por, m.texto].map(q).join(';'); });
        const blob = new Blob(['\ufeff' + [cab.join(';'), ...linhas].join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `conversas-${f || 'cs-e-sdr'}-${d}d-${dates.today()}.csv`; document.body.appendChild(a); a.click(); a.remove();
        aviso(`${j.conversas.length} conversa(s) e ${j.mensagens.length} mensagem(ns) exportadas.`, 'ok'); } }] });
  }

  $$('[data-aba]').forEach(b => b.onclick = () => { S.aba = b.dataset.aba; tela(); });
  el('#atualizar').onclick = () => { S.recarregar = true; tela(); };
  el('#exportar-top').onclick = exportar;
  const q = new URLSearchParams(location.search); if (q.get('conversa')) S.conv = q.get('conversa'); if (q.get('aba') && ['caixa', 'jornada', 'rapidas', 'pronto'].includes(q.get('aba'))) S.aba = q.get('aba'); if (['cs', 'sdr'].includes(q.get('frente'))) S.frente = q.get('frente'); if (q.get('sit') && FILTROS[q.get('sit')]) S.sit = q.get('sit'); if (q.get('busca')) S.busca = q.get('busca');
  carregaRapidas().then(tela);
  // novas mensagens aparecem sozinhas, sem atrapalhar quem está escrevendo
  setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]') && !(document.activeElement && /TEXTAREA|INPUT/.test(document.activeElement.tagName))) { S.recarregar = true; tela(); } }, 45000);
})();

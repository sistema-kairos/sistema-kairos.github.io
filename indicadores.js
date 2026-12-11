// Indicadores por área (MKT, Comercial, CS): lançamento mensal, fórmulas e valores calculados pelo sistema.
// Cada área grava na própria tabela (ind_mkt, ind_comercial, ind_cs), então só a equipe da área altera os seus números.
//   registro '_config'  → { indicadores: [...], inicio } (lista, metas, fórmulas e mês em que os indicadores começam)
//   registro 'AAAA-MM'  → { mes, valores: { id: n } }  (valores lançados no mês)
// Tipos de indicador:
//   manual  – lançado pela equipe
//   auto    – o sistema calcula a partir dos cadastros (CRM, Clientes, CS, Leads); se alguém lançar um valor, ele prevalece
//   formula – calculado a partir de outros indicadores da área, pelo código (ex.: investimento / leads)
(() => {
  if (window.SEM_ACESSO) return;

  const AREAS = {
    MKT: { tabela: 'ind_mkt', nome: 'Marketing' },
    Comercial: { tabela: 'ind_comercial', nome: 'Comercial' },
    CS: { tabela: 'ind_cs', nome: 'CS' },
  };
  const AREA = window.IND_AREA;
  const MODO = window.IND_MODO || 'tabela';   // 'dashboard' em dashboard-mkt.html
  // meses anteriores a este ficam zerados (sem valores lançados nem calculados); muda em "Gerenciar indicadores"
  const INICIO_PADRAO = '2026-10';
  const { tabela, nome: NOME_AREA } = AREAS[AREA];
  const canEdit = Store.podeEditar(tabela);

  const UNIDADES = { numero: 'Número', moeda: 'R$', pct: '%', m2: 'm²', dias: 'Dias' };
  const fmtU = (u, v) => {
    if (isBlank(v)) return '—';
    if (u === 'moeda') return fmt.money(v);
    if (u === 'pct') return fmt.pct(Math.round(v * 100) / 100);
    if (u === 'm2') return fmt.num(v, 1) + ' m²';
    if (u === 'dias') return fmt.num(v, 1) + ' dias';
    return fmt.num(v, 2);
  };

  const ind = (id, nome, unidade, tipo, extra = {}) => ({ id, nome, unidade, tipo, melhor: 'maior', ...extra });
  const PADRAO = {
    MKT: [
      // funil
      ind('visitantes', 'Visitantes do formulário', 'numero', 'auto', { fonte: 'visitas.formulario' }),
      ind('leads_formulario', 'Leads do formulário', 'numero', 'auto', { fonte: 'leads.recebidos' }),
      ind('conv_visitante', 'Conversão visitante → lead', 'pct', 'formula', { formula: 'leads_formulario / visitantes * 100' }),
      ind('leads', 'Leads', 'numero', 'auto', { fonte: 'crm.leads_mkt' }),
      ind('vendas', 'Vendas', 'numero', 'auto', { fonte: 'crm.vendas_mkt' }),
      ind('taxa_conversao', 'Taxa de conversão (lead → venda)', 'pct', 'formula', { formula: 'vendas / leads * 100' }),
      ind('receita_vendas', 'Receita das vendas', 'moeda', 'auto', { fonte: 'crm.receita_mkt' }),
      // mídia paga (lançado à mão até a automação com Meta/Google Ads)
      ind('investimento', 'Investimento em mídia', 'moeda', 'auto', { fonte: 'midia.investimento', melhor: '' }),
      ind('impressoes', 'Impressões', 'numero', 'auto', { fonte: 'meta.impressoes' }),
      ind('cliques', 'Cliques', 'numero', 'auto', { fonte: 'meta.cliques' }),
      ind('ctr', 'CTR dos anúncios', 'pct', 'formula', { formula: 'cliques / impressoes * 100' }),
      ind('cpl', 'Custo por lead (CPL)', 'moeda', 'formula', { formula: 'investimento / leads', melhor: 'menor' }),
      ind('cpl_maximo', 'CPL máximo', 'moeda', 'auto', { fonte: 'margem.cpl_maximo', melhor: '', agregacao: 'media' }),
      ind('cpc', 'CPC', 'moeda', 'formula', { formula: 'investimento / cliques', melhor: 'menor' }),
      ind('cpa', 'CPA', 'moeda', 'formula', { formula: 'investimento / vendas', melhor: 'menor' }),
      ind('cpm', 'CPM', 'moeda', 'formula', { formula: 'investimento / impressoes * 1000', melhor: 'menor' }),
      ind('taxa_retorno', 'Taxa de retorno (ROI)', 'pct', 'formula', { formula: '(receita_vendas - investimento) / investimento * 100' }),
      // custo de aquisição (usado também pela Calculadora de margem)
      ind('custo_comercial', 'Custo comercial (equipe e ferramentas)', 'moeda', 'manual', { melhor: '' }),
      ind('vendas_total', 'Vendas totais (todas as fontes)', 'numero', 'auto', { fonte: 'crm.fechadas' }),
      ind('cac_comercial', 'Custo comercial por cliente', 'moeda', 'formula', { formula: 'custo_comercial / vendas_total', melhor: 'menor' }),
      ind('cac_total', 'Custo de aquisição por cliente (CAC)', 'moeda', 'formula', { formula: 'cpa + cac_comercial', melhor: 'menor' }),
      // e-mail marketing (lançado à mão até a automação com a ferramenta de e-mail)
      ind('emails_entregues', 'E-mails entregues', 'numero', 'manual'),
      ind('emails_abertos', 'E-mails abertos', 'numero', 'manual'),
      ind('emails_clicados', 'E-mails com clique', 'numero', 'manual'),
      ind('taxa_abertura', 'Taxa de abertura de e-mail', 'pct', 'formula', { formula: 'emails_abertos / emails_entregues * 100' }),
      ind('taxa_cliques', 'Taxa de cliques do e-mail', 'pct', 'formula', { formula: 'emails_clicados / emails_entregues * 100' }),
      ind('ctor', 'CTOR', 'pct', 'formula', { formula: 'emails_clicados / emails_abertos * 100' }),
      // conteúdo e Instagram (08/12/2026, automáticos)
      ind('conteudos_publicados', 'Conteúdos publicados (Produção de conteúdo)', 'numero', 'auto', { fonte: 'conteudo.publicados' }),
      ind('alcance_instagram', 'Alcance do Instagram (soma dos dias)', 'numero', 'auto', { fonte: 'meta.alcance' }),
      ind('seguidores_instagram', 'Seguidores do Instagram (fim do mês)', 'numero', 'auto', { fonte: 'meta.seguidores', agregacao: 'ultimo' }),
      ind('novos_seguidores', 'Novos seguidores no Instagram', 'numero', 'auto', { fonte: 'meta.novos_seguidores' }),
      // qualificação
      ind('leads_qualificados', 'Leads qualificados (MQL)', 'numero', 'auto', { fonte: 'crm.qualificados_mkt' }),
      ind('cpl_qualificado', 'CPL qualificado', 'moeda', 'formula', { formula: 'investimento / leads_qualificados', melhor: 'menor' }),
      ind('taxa_qualificacao', 'Taxa de qualificação', 'pct', 'formula', { formula: 'leads_qualificados / leads * 100' }),
    ],
    Comercial: [
      ind('leads_recebidos', 'Leads recebidos', 'numero', 'auto', { fonte: 'crm.criadas' }),
      ind('reunioes', 'Reuniões iniciais', 'numero', 'auto', { fonte: 'crm.reunioes' }),
      ind('visitas', 'Visitas', 'numero', 'auto', { fonte: 'crm.visitas' }),
      ind('contratos', 'Contratos fechados', 'numero', 'auto', { fonte: 'comercial.contratos' }),
      ind('receita_fechada', 'Mensalidade fechada', 'moeda', 'auto', { fonte: 'comercial.mensalidade' }),
      ind('ticket_medio', 'Ticket médio', 'moeda', 'formula', { formula: 'receita_fechada / contratos' }),
      ind('espaco_fechado', 'Espaço total fechado', 'm2', 'manual'),
      ind('espaco_medio', 'Espaço médio fechado', 'm2', 'formula', { formula: 'espaco_fechado / contratos' }),
      ind('conversao', 'Conversão lead → contrato', 'pct', 'formula', { formula: 'contratos / leads_recebidos * 100' }),
      ind('perdidas', 'Negociações perdidas', 'numero', 'auto', { fonte: 'crm.perdidas', melhor: 'menor' }),
      // propostas (09/12/2026): proposta enviada = negociação que entrou em "Em negociação"
      ind('propostas', 'Propostas enviadas', 'numero', 'auto', { fonte: 'crm.propostas' }),
      ind('conv_reuniao_proposta', 'Reuniões que viraram proposta', 'pct', 'formula', { formula: 'propostas / reunioes * 100' }),
      ind('propostas_fechadas', 'Propostas que fecharam', 'numero', 'auto', { fonte: 'crm.propostas_fechadas' }),
      ind('taxa_fechamento', 'Taxa de fechamento das propostas', 'pct', 'formula', { formula: 'propostas_fechadas / propostas * 100' }),
      ind('propostas_perdidas', 'Propostas perdidas', 'numero', 'auto', { fonte: 'crm.propostas_perdidas', melhor: 'menor' }),
      ind('propostas_abertas', 'Propostas em aberto (fim do mês)', 'numero', 'auto', { fonte: 'crm.propostas_abertas', agregacao: 'ultimo', melhor: '' }),
      ind('ticket_novo', 'Ticket médio das vendas novas (sem upsell)', 'moeda', 'auto', { fonte: 'comercial.ticket_novo', agregacao: 'media' }),
      ind('tempo_proposta', 'Dias da proposta ao fechamento', 'dias', 'auto', { fonte: 'crm.tempo_proposta', melhor: 'menor' }),
      ind('ciclo_venda', 'Ciclo médio de venda', 'dias', 'auto', { fonte: 'crm.ciclo', melhor: 'menor' }),
    ],
    CS: [
      ind('clientes_ativos', 'Clientes ativos (fim do mês)', 'numero', 'auto', { fonte: 'cs.ativos', agregacao: 'ultimo' }),
      ind('solicitacoes', 'Solicitações de saída (A.P)', 'numero', 'auto', { fonte: 'cs.solicitacoes', melhor: 'menor' }),
      ind('saidas', 'Saídas efetivadas', 'numero', 'auto', { fonte: 'cs.saidas', melhor: 'menor' }),
      ind('churn_clientes', 'Churn de clientes', 'pct', 'formula', { formula: 'saidas / clientes_ativos * 100', melhor: 'menor' }),
      ind('faturamento_perdido', 'Faturamento perdido', 'moeda', 'auto', { fonte: 'cs.faturamento_perdido', melhor: 'menor' }),
      ind('faturamento_base', 'Faturamento mensal base', 'moeda', 'auto', { fonte: 'config.faturamento_base', melhor: '', agregacao: 'ultimo' }),
      ind('churn_faturamento', 'Churn de faturamento', 'pct', 'formula', { formula: 'faturamento_perdido / faturamento_base * 100', melhor: 'menor' }),
      ind('reunioes_ap', 'Reuniões de A.P realizadas', 'numero', 'auto', { fonte: 'cs.reunioes_ap' }),
      ind('nps', 'NPS', 'numero', 'manual', { agregacao: 'media' }),
      ind('upsells', 'Upsells', 'numero', 'auto', { fonte: 'comercial.upsells' }),
    ],
  };
  const agregacaoPadrao = i => i.agregacao || (['pct', 'dias'].includes(i.unidade) ? 'media' : 'soma');

  // ---------- valores calculados pelo sistema ----------
  const mesCliente = c => c.mes_fechamento || dates.ym(c.data_entrada_real) || dates.ym(c.data_entrada_contrato);
  const fimDoMes = ym => { const [y, m] = ym.split('-').map(Number); return dates.toISO(new Date(y, m, 0)); };
  const chegouEm = etapa => (D, ym) => D.crm.filter(d => (d.historico || []).some(h => h.etapa === etapa && dates.ym(h.em) === ym)).length;
  function receitaCS(D, r) {
    const com = D.comercial.find(c => norm(c.nome_loja) === norm(r.loja)) || {};
    const variavel = isDK(r.modelo || com.modelo)
      ? Number(isBlank(r.taxa_variavel_rs) ? com.taxa_variavel_rs : r.taxa_variavel_rs) || 0
      : (Number(r.faturamento_medio) || 0) * (Number(r.taxa_variavel) || 0) / 100;
    return (Number(r.mensalidade_fixa) || 0) + variavel;
  }
  const primeiro = arr => arr.filter(Boolean).sort()[0] || null;
  // leads de marketing = negociações do CRM que não vieram de prospecção ativa (mesma regra da coleta das Sprints)
  const ehMkt = d => !/prospec/i.test(d.fonte || '');
  const fechouEm = (d, ym) => (d.historico || []).some(h => h.etapa === 'Negócio fechado' && dates.ym(h.em) === ym);
  const desdeCrm = D => primeiro(D.crm.map(d => dates.ym(d.criado_em)));
  const saidasNoMes = (D, ym) => D.cs.filter(r => dates.ym(r.data_saida_prevista) === ym && r.data_saida_prevista <= dates.today());
  // "12 m²", "12,5m2", "Box 3 (20 m²)" → número; sem número → 0
  const m2 = t => { const m = String(t || '').replace(/\./g, '').match(/(\d+(?:,\d+)?)\s*m/i) || String(t || '').match(/^\s*(\d+(?:[.,]\d+)?)\s*$/); return m ? Number(m[1].replace(',', '.')) : 0; };
  const somaMeta = (D, ym, k) => (D.meta || []).filter(d => String(d.dia).slice(0, 7) === ym).reduce((s, d) => s + (Number(d[k]) || 0), 0);
  const FONTES = {
    'leads.recebidos': { nome: 'Respostas do formulário de leads no mês', tabelas: ['leads'], desde: D => primeiro(D.leads.map(l => dates.ym(l.recebido_em))), calc: (D, ym) => D.leads.filter(l => dates.ym(l.recebido_em) === ym).length },
    'visitas.formulario': { nome: 'Visitas ao formulário no mês (cada navegador conta 1 vez por dia)', tabelas: ['visitas'], desde: D => primeiro(D.visitas.map(v => dates.ym(v.dia))), calc: (D, ym) => D.visitas.filter(v => dates.ym(v.dia) === ym).reduce((s, v) => s + (Number(v.n) || 0), 0) },
    'crm.leads_mkt': { desde: desdeCrm, nome: 'Negociações criadas no CRM no mês, exceto prospecção ativa', tabelas: ['crm'], calc: (D, ym) => D.crm.filter(d => ehMkt(d) && dates.ym(d.criado_em) === ym).length },
    'crm.vendas_mkt': { desde: desdeCrm, nome: 'Negociações (exceto prospecção ativa) que entraram em "Negócio fechado" no mês', tabelas: ['crm'], calc: (D, ym) => D.crm.filter(d => ehMkt(d) && fechouEm(d, ym)).length },
    'crm.receita_mkt': { desde: desdeCrm, nome: 'Valor total das negociações (exceto prospecção ativa) fechadas no mês', tabelas: ['crm'], calc: (D, ym) => D.crm.filter(d => ehMkt(d) && fechouEm(d, ym)).reduce((s, d) => s + (Number(d.valor_total) || 0), 0) },
    'crm.criadas': { desde: D => primeiro(D.crm.map(d => dates.ym(d.criado_em))), nome: 'Negociações criadas no CRM no mês', tabelas: ['crm'], calc: (D, ym) => D.crm.filter(d => dates.ym(d.criado_em) === ym).length },
    'crm.reunioes': { desde: D => primeiro(D.crm.map(d => dates.ym(d.criado_em))), nome: 'Negociações que entraram em "Reunião inicial" no mês', tabelas: ['crm'], calc: chegouEm('Reunião inicial') },
    'crm.visitas': { desde: D => primeiro(D.crm.map(d => dates.ym(d.criado_em))), nome: 'Negociações que entraram em "Visita" no mês', tabelas: ['crm'], calc: chegouEm('Visita') },
    'crm.fechadas': { desde: D => primeiro(D.crm.map(d => dates.ym(d.criado_em))), nome: 'Negociações que entraram em "Negócio fechado" no mês', tabelas: ['crm'], calc: chegouEm('Negócio fechado') },
    'crm.perdidas': { desde: D => primeiro(D.crm.map(d => dates.ym(d.criado_em))), nome: 'Negociações marcadas como perdidas no mês', tabelas: ['crm'], calc: chegouEm('Perdido') },
    'comercial.contratos': { desde: D => primeiro(D.comercial.map(mesCliente)), nome: 'Clientes com mês de fechamento no mês (aba Clientes)', tabelas: ['comercial'], calc: (D, ym) => D.comercial.filter(c => mesCliente(c) === ym).length },
    'comercial.mensalidade': { desde: D => primeiro(D.comercial.map(mesCliente)), nome: 'Soma das mensalidades fixas fechadas no mês', tabelas: ['comercial'], calc: (D, ym) => D.comercial.filter(c => mesCliente(c) === ym).reduce((s, c) => s + (Number(c.mensalidade_fixa) || 0), 0) },
    'cs.solicitacoes': { desde: D => primeiro(D.cs.map(r => dates.ym(r.data_solicitacao || r.data_saida_prevista))), nome: 'Solicitações de saída registradas no mês', tabelas: ['cs'], calc: (D, ym) => D.cs.filter(r => dates.ym(r.data_solicitacao) === ym).length },
    'cs.saidas': { desde: D => primeiro(D.cs.map(r => dates.ym(r.data_solicitacao || r.data_saida_prevista))), nome: 'Clientes com saída efetivada no mês', tabelas: ['cs'], calc: (D, ym) => saidasNoMes(D, ym).length },
    'cs.faturamento_perdido': { desde: D => primeiro(D.cs.map(r => dates.ym(r.data_solicitacao || r.data_saida_prevista))), nome: 'Faturamento (fixa + variável) dos clientes que saíram no mês', tabelas: ['cs', 'comercial'], calc: (D, ym) => saidasNoMes(D, ym).reduce((s, r) => s + receitaCS(D, r), 0) },
    'cs.ativos': { desde: D => primeiro(D.comercial.map(c => dates.ym(c.data_entrada_real || c.data_entrada_contrato) || c.mes_fechamento)), nome: 'Clientes da aba Clientes ativos no último dia do mês', tabelas: ['comercial', 'cs'], calc: (D, ym) => {
      const fim = fimDoMes(ym);
      const saiu = new Set(D.cs.filter(r => r.data_saida_prevista && r.data_saida_prevista <= fim).map(r => norm(r.loja)));
      return D.comercial.filter(c => {
        const ini = c.data_entrada_real || c.data_entrada_contrato || (c.mes_fechamento ? c.mes_fechamento + '-01' : null);
        return ini && ini <= fim && !saiu.has(norm(c.nome_loja));
      }).length;
    } },
    // CPL máximo = (margem de contribuição média × meses do cliente − custo comercial por cliente) × conversão lead → venda.
    // A margem média e os meses vêm da Calculadora de margem (registro '_margem', publicado por ela nesta tabela);
    // a conversão usa os últimos 3 meses até o mês, para não oscilar com poucos leads.
    'margem.cpl_maximo': { nome: 'CPL máximo: (margem de contribuição × meses do cliente − custo comercial por cliente) × conversão lead → venda dos últimos 3 meses', tabelas: ['crm'],
      calc: (D, ym) => {
        const ref = D.margemRef;
        if (!ref || !(Number(ref.mc_media) > 0)) return null;
        const [y, mm] = ym.split('-').map(Number);
        const de = dates.toISO(new Date(y, mm - 3, 1)).slice(0, 7);   // 2 meses antes
        const meses = dates.monthRange(de, ym).filter(m => !antesDoInicio(m));
        const soma = id => meses.reduce((s, m) => s + (valor(id, m) || 0), 0);
        const leads = soma('leads'), vendas = soma('vendas');
        if (!leads || !vendas) return null;
        const cacMax = Number(ref.mc_media) * (Number(ref.meses) || 12);
        const comercial = valor('cac_comercial', ym) || 0;
        return Math.max(0, cacMax - comercial) * vendas / leads;
      } },

    // 08/12/2026: indicadores que eram lançados à mão e passaram a vir do sistema
    'comercial.espaco': { desde: D => primeiro(D.comercial.map(mesCliente)), nome: 'Soma do Espaço Ocupado (m²) dos clientes fechados no mês (aba Clientes)', tabelas: ['comercial'], calc: (D, ym) => D.comercial.filter(c => mesCliente(c) === ym).reduce((s, c) => s + m2(c.espaco_ocupado), 0) },
    'comercial.upsells': { desde: D => primeiro(D.comercial.map(mesCliente)), nome: 'Linhas da aba Clientes marcadas como Upsell, no mês de fechamento', tabelas: ['comercial'], calc: (D, ym) => D.comercial.filter(c => c.tipo_venda === 'Upsell' && mesCliente(c) === ym).length },
    'crm.ciclo': { desde: desdeCrm, nome: 'Dias médios entre a criação da negociação e a entrada em "Negócio fechado", das fechadas no mês', tabelas: ['crm'], calc: (D, ym) => {
      const ds = D.crm.map(d => { const h = (d.historico || []).find(x => x.etapa === 'Negócio fechado' && dates.ym(x.em) === ym); return h && d.criado_em ? (new Date(h.em) - new Date(d.criado_em)) / 864e5 : null; }).filter(v => v !== null && v >= 0);
      return ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null; } },
    'crm.qualificados_mkt': { desde: desdeCrm, nome: 'Negociações de marketing (exceto prospecção ativa) que chegaram a "Reunião inicial" no mês', tabelas: ['crm'], calc: (D, ym) => D.crm.filter(d => ehMkt(d) && (d.historico || []).some(h => h.etapa === 'Reunião inicial' && dates.ym(h.em) === ym)).length },
    'cs.reunioes_ap': { desde: D => primeiro(D.cs.map(r => dates.ym(r.data_solicitacao))), nome: 'Solicitações de saída do mês com Reunião de A.P "Realizada"', tabelas: ['cs'], calc: (D, ym) => D.cs.filter(r => r.reuniao_ap === 'Realizada' && dates.ym(r.data_solicitacao) === ym).length },
    'meta.impressoes': { nome: 'Impressões dos anúncios da Meta no mês (lidas a cada 6 horas)', tabelas: [], meta: true, calc: (D, ym) => D.meta ? somaMeta(D, ym, 'impressoes') : null },
    'meta.cliques': { nome: 'Cliques nos anúncios da Meta no mês (lidos a cada 6 horas)', tabelas: [], meta: true, calc: (D, ym) => D.meta ? somaMeta(D, ym, 'cliques') : null },
    'midia.investimento': { nome: 'Gasto na Meta no mês (automático) + investimento dos outros canais informado na Jornada do lead', tabelas: [], meta: true, calc: (D, ym) => {
      const outros = (D.inv || []).filter(i => i.mes === ym && !/meta|an[uú]ncio|facebook|instagram/i.test(i.canal || '')).reduce((s, i) => s + (Number(i.valor) || 0), 0);
      const meta = D.meta ? somaMeta(D, ym, 'gasto') : 0;
      return D.meta || (D.inv || []).length ? meta + outros : null; } },
    'comercial.ticket_novo': { desde: D => primeiro(D.comercial.map(mesCliente)), nome: 'Média da mensalidade fixa das vendas novas do mês (aba Clientes, sem upsell)', tabelas: ['comercial'], calc: (D, ym) => { const v = D.comercial.filter(c => mesCliente(c) === ym && c.tipo_venda !== 'Upsell').map(c => Number(c.mensalidade_fixa) || 0).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; } },
    'crm.propostas': { desde: desdeCrm, nome: 'Negociações que entraram em "Em negociação" (proposta enviada) no mês', tabelas: ['crm'], calc: chegouEm('Em negociação') },
    'crm.propostas_fechadas': { desde: desdeCrm, nome: 'Negociações que passaram por "Em negociação" e entraram em "Negócio fechado" no mês', tabelas: ['crm'], calc: (D, ym) => D.crm.filter(d => (d.historico || []).some(h => h.etapa === 'Em negociação') && fechouEm(d, ym)).length },
    'crm.propostas_perdidas': { desde: desdeCrm, nome: 'Negociações perdidas na etapa "Em negociação" no mês', tabelas: ['crm'], calc: (D, ym) => D.crm.filter(d => d.perdido_etapa === 'Em negociação' && (d.historico || []).some(h => h.etapa === 'Perdido' && dates.ym(h.em) === ym)).length },
    'crm.propostas_abertas': { desde: desdeCrm, nome: 'Negociações em "Em negociação" no último dia do mês', tabelas: ['crm'], calc: (D, ym) => { const fim = fimDoMes(ym) + 'T23:59:59'; return D.crm.filter(d => { const h = (d.historico || []).filter(x => x.em && String(x.em) <= fim).sort((a, b) => String(a.em).localeCompare(String(b.em))).pop(); return h && h.etapa === 'Em negociação'; }).length; } },
    'crm.tempo_proposta': { desde: desdeCrm, nome: 'Dias médios entre a entrada em "Em negociação" e o "Negócio fechado", das fechadas no mês', tabelas: ['crm'], calc: (D, ym) => {
      const ds = D.crm.map(d => { const f = (d.historico || []).find(h => h.etapa === 'Negócio fechado' && dates.ym(h.em) === ym), p = (d.historico || []).filter(h => h.etapa === 'Em negociação').map(h => h.em).sort()[0]; return f && p ? (new Date(f.em) - new Date(p)) / 864e5 : null; }).filter(v => v !== null && v >= 0);
      return ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null; } },
    'conteudo.publicados': { nome: 'Cards da Produção de conteúdo que entraram em "Publicado" no mês', tabelas: ['mkt_conteudo'], calc: (D, ym) => (D.conteudo || []).filter(c => c.etapa === 'Publicado' && String(c.publicado_em || '').slice(0, 7) === ym).length },
    'meta.alcance': { nome: 'Soma do alcance diário do Instagram no mês (Meta)', tabelas: [], meta: true, calc: (D, ym) => { const d = (D.metaIG || []).filter(x => String(x.dia).slice(0, 7) === ym); return d.length ? d.reduce((s, x) => s + (Number(x.dados.reach) || 0), 0) : null; } },
    'meta.seguidores': { nome: 'Seguidores do Instagram no último dia lido do mês (Meta)', tabelas: [], meta: true, calc: (D, ym) => { const d = (D.metaIG || []).filter(x => String(x.dia).slice(0, 7) === ym && x.dados.seguidores); return d.length ? Number(d[d.length - 1].dados.seguidores) : null; } },
    'meta.novos_seguidores': { nome: 'Novos seguidores do Instagram no mês (Meta)', tabelas: [], meta: true, calc: (D, ym) => { const d = (D.metaIG || []).filter(x => String(x.dia).slice(0, 7) === ym); return d.length ? d.reduce((s, x) => s + (Number(x.dados.novos_seguidores) || 0), 0) : null; } },
    'config.faturamento_base': { nome: 'Faturamento mensal base (Configurações → Financeiro)', tabelas: [], calc: D => D.base },
  };

  // ---------- fórmulas ----------
  function compilar(formula, ids) {
    const toks = String(formula || '').match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:[.,]\d+)?|\S/g) || [];
    const refs = [];
    let js = '';
    for (const t of toks) {
      if (/^[A-Za-z_]/.test(t)) {
        if (!ids.includes(t)) throw new Error(`"${t}" não é o código de nenhum indicador desta área`);
        refs.push(t);
        js += `v[${JSON.stringify(t)}]`;
      } else if (/^\d/.test(t)) js += t.replace(',', '.');
      else if ('+-*/()'.includes(t)) js += t;
      else throw new Error(`Símbolo inválido na fórmula: ${t}`);
    }
    if (!js) throw new Error('Fórmula vazia');
    let fn;
    try { fn = new Function('v', `return (${js});`); } catch { throw new Error('Fórmula incompleta (confira parênteses e operadores)'); }
    return { refs: [...new Set(refs)], fn };
  }

  // ---------- estado ----------
  let indicadores = [];
  let lancados = {};   // { 'AAAA-MM': { id: valor } }
  let D = { leads: [], crm: [], comercial: [], cs: [], visitas: [], sessoes: [], base: null };
  let inicio = INICIO_PADRAO;
  let margemRef = null;   // { mc_media, meses, cenario, atualizado } publicado pela Calculadora de margem
  const antesDoInicio = ym => !!inicio && ym < inicio;
  let ano = Number(dates.today().slice(0, 4));
  let mesLanc = dates.today().slice(0, 7);
  let selecionado = null;
  let compiladas = {};

  function prepararFormulas() {
    compiladas = {};
    const ids = indicadores.map(i => i.id);
    indicadores.filter(i => i.tipo === 'formula').forEach(i => {
      try { compiladas[i.id] = compilar(i.formula, ids); } catch (e) { compiladas[i.id] = { erro: e.message }; }
    });
  }

  const autoCache = {};
  function valorAuto(i, ym) {
    const f = FONTES[i.fonte];
    if (!f || !f.tabelas.every(t => Store.podeLer(t))) return null;
    const k = i.fonte + '|' + ym;
    if (!(k in autoCache)) {
      try {
        const desde = f.desde?.(D);
        autoCache[k] = f.desde && (!desde || ym < desde) ? null : f.calc(D, ym);
      } catch { autoCache[k] = null; }
    }
    return autoCache[k];
  }

  const mesesDoAno = a => dates.monthRange(`${a}-01`, `${a}-12`);
  const mesFuturo = ym => ym > dates.today().slice(0, 7);

  // indicadores lançados/automáticos usados (direta ou indiretamente) por uma fórmula
  function folhas(id, pilha = new Set()) {
    const c = compiladas[id];
    if (!c) return [id];
    if (c.erro || pilha.has(id)) return [];
    pilha.add(id);
    return [...new Set(c.refs.flatMap(r => folhas(r, pilha)))];
  }

  // periodo: 'AAAA-MM' (mês), 'ANO:AAAA' (acumulado do ano até o mês atual)
  // ou 'MESES:AAAA-MM,AAAA-MM' (acumulado só desses meses)
  function valor(id, periodo, pilha = new Set()) {
    const i = indicadores.find(x => x.id === id);
    if (!i || pilha.has(id)) return null;
    if (i.tipo === 'formula' && periodo.startsWith('ANO:')) {
      // ex.: CPL do ano = investimento ÷ leads somando só os meses que têm os dois valores
      const fs = folhas(id);
      const meses = mesesDoAno(periodo.slice(4)).filter(m => !mesFuturo(m) && fs.every(f => valor(f, m) !== null));
      return meses.length ? valor(id, 'MESES:' + meses.join(','), pilha) : null;
    }
    if (i.tipo === 'formula') {
      const c = compiladas[id];
      if (!c || c.erro) return null;
      pilha.add(id);
      const v = {};
      for (const r of c.refs) { v[r] = valor(r, periodo, pilha); if (v[r] === null) { pilha.delete(id); return null; } }
      pilha.delete(id);
      const out = c.fn(v);
      return Number.isFinite(out) ? Math.round(out * 10000) / 10000 : null;
    }
    if (periodo.startsWith('ANO:') || periodo.startsWith('MESES:')) {
      const meses = periodo.startsWith('ANO:') ? mesesDoAno(periodo.slice(4)).filter(m => !mesFuturo(m)) : periodo.slice(6).split(',');
      const vals = meses.map(m => valor(id, m)).filter(x => x !== null);
      if (!vals.length) return null;
      const ag = agregacaoPadrao(i);
      if (ag === 'ultimo') return vals[vals.length - 1];
      const soma = vals.reduce((a, b) => a + b, 0);
      return ag === 'media' ? soma / vals.length : soma;
    }
    if (antesDoInicio(periodo)) return null;
    const lanc = lancados[periodo]?.[id];
    if (!isBlank(lanc)) return lanc;
    if (i.tipo === 'auto' && !mesFuturo(periodo)) return valorAuto(i, periodo);
    return null;
  }
  const origem = (i, ym) => (i.tipo === 'auto' && isBlank(lancados[ym]?.[i.id]) && valor(i.id, ym) !== null) ? 'auto' : '';
  function statusMeta(i, v) {
    if (isBlank(i.meta) || !i.melhor || v === null) return '';
    return (i.melhor === 'maior' ? v >= i.meta : v <= i.meta) ? 'hit' : 'miss';
  }

  // ---------- carregamento ----------
  async function carregar() {
    try {
      const rows = await Store.list(tabela);
      const cfg = rows.find(r => r.id === '_config');
      indicadores = cfg?.indicadores?.length ? cfg.indicadores : structuredClone(PADRAO[AREA]);
      // 08/12/2026: indicadores padrão que eram manuais viram automáticos (o valor lançado à mão continua valendo onde existir)
      ['conteudos_publicados', 'alcance_instagram', 'seguidores_instagram', 'novos_seguidores', 'propostas', 'conv_reuniao_proposta', 'propostas_fechadas', 'taxa_fechamento', 'propostas_perdidas', 'propostas_abertas', 'tempo_proposta', 'ticket_novo'].forEach(id => { const p = (PADRAO[AREA] || []).find(x => x.id === id); if (p && !indicadores.some(i => i.id === id)) indicadores.push(structuredClone(p)); });
      indicadores.forEach(i => { const p = (PADRAO[AREA] || []).find(x => x.id === i.id); if (p && p.tipo === 'auto' && i.tipo === 'manual' && !i.manual_fixo) { i.tipo = 'auto'; i.fonte = p.fonte; } });
      inicio = cfg && 'inicio' in cfg ? cfg.inicio : INICIO_PADRAO;
      margemRef = rows.find(r => r.id === '_margem') || null;
      lancados = Object.fromEntries(rows.filter(r => /^\d{4}-\d{2}$/.test(r.id)).map(r => [r.id, r.valores || {}]));
    } catch (e) {
      toast('Erro ao carregar indicadores: ' + e.message, 'error');
      indicadores = structuredClone(PADRAO[AREA]);
    }
    prepararFormulas();
    const precisa = new Set(indicadores.filter(i => i.tipo === 'auto').flatMap(i => FONTES[i.fonte]?.tabelas || []));
    const ler = t => precisa.has(t) && Store.podeLer(t) ? Store.list(t).catch(() => []) : Promise.resolve([]);
    if (MODO === 'dashboard') { precisa.add('crm'); precisa.add('form_sessoes'); }   // leads por canal e funil do formulário
    const [leads, crm, comercial, cs, visitas, sessoes, fin] = await Promise.all([ler('leads'), ler('crm'), ler('comercial'), ler('cs'), ler('visitas'), ler('form_sessoes'),
      indicadores.some(i => i.fonte === 'config.faturamento_base') ? Store.get('config', 'financeiro').catch(() => null) : null]);
    let meta = null, inv = [], metaIG = [];
    if (indicadores.some(i => i.tipo === 'auto' && FONTES[i.fonte]?.meta)) {
      try { const s = Store.settings(), se = Store.getSession(); const r = await fetch(`${s.supabaseUrl}/rest/v1/agentes/metaresumo?dias=400`, { headers: { apikey: s.supabaseAnonKey, Authorization: `Bearer ${se?.access_token || ''}` } }); const j = await r.json(); if (r.ok && j.ligado) { meta = j.campanhas_dia || []; metaIG = j.instagram || []; } } catch {}
      inv = Store.podeLer('mkt_investimento') ? await Store.list('mkt_investimento').catch(() => []) : [];
    }
    const conteudo = precisa.has('mkt_conteudo') && Store.podeLer('mkt_conteudo') ? await Store.list('mkt_conteudo').catch(() => []) : [];
    D = { meta, metaIG, conteudo, inv, leads, crm, comercial, cs, visitas, sessoes, margemRef, base: Number(fin?.faturamentoMensalBase) || window.APP_CONFIG.faturamentoMensalBase || null };
    Object.keys(autoCache).forEach(k => delete autoCache[k]);
    // 08/12: ?ind=<id> (vindo de um número do dashboard) já abre aquele indicador e o gráfico dele
    const indUrl = new URLSearchParams(location.search).get('ind');
    if (indUrl && indicadores.some(i => i.id === indUrl) && !selecionado) { selecionado = indUrl; setTimeout(() => $('#graf-titulo')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400); }
    if (!selecionado || !indicadores.some(i => i.id === selecionado)) selecionado = indicadores[0]?.id || null;
    render();
  }

  // ---------- telas ----------
  function render() {
    if (MODO === 'dashboard') return renderDashboard();
    renderLancamento();
    renderTabela();
    renderGrafico();
  }

  function renderLancamento() {
    const box = $('#lancamento');
    if (!canEdit) { box.innerHTML = `<p class="muted">Você pode consultar os indicadores de ${esc(NOME_AREA)}, mas não lançar valores.</p>`; return; }
    const manuais = indicadores.filter(i => i.tipo !== 'formula');
    const formulas = indicadores.filter(i => i.tipo === 'formula');
    box.innerHTML = `
      <div class="lanc-head">
        <label class="field"><span>Mês do lançamento</span><input class="input" type="month" id="mes-lanc" value="${mesLanc}"></label>
        <p class="muted small">Campos com <span class="auto-dot"></span> são preenchidos pelo sistema. Deixe em branco para usar o valor calculado ou digite para corrigir.</p>
      </div>
      <form class="form-grid lanc-grid" id="form-lanc">
        ${manuais.map(i => {
          const auto = i.tipo === 'auto' && !antesDoInicio(mesLanc) ? valorAuto(i, mesLanc) : null;
          const v = lancados[mesLanc]?.[i.id];
          return `<label class="field"><span>${i.tipo === 'auto' ? '<span class="auto-dot" title="Calculado pelo sistema"></span>' : ''}${esc(i.nome)}</span>
            <div class="affix">${i.unidade === 'moeda' ? '<span>R$</span>' : ''}
              <input class="input" type="number" step="any" inputmode="decimal" name="${esc(i.id)}" value="${isBlank(v) ? '' : v}"
                placeholder="${auto === null ? '' : String(Math.round(auto * 100) / 100).replace('.', ',')}">
              ${['pct', 'm2', 'dias'].includes(i.unidade) ? `<span>${UNIDADES[i.unidade]}</span>` : ''}</div>
            <small class="muted">${i.tipo === 'auto' ? `Sistema: ${fmtU(i.unidade, auto)}` : ''}${!isBlank(i.meta) ? `${i.tipo === 'auto' ? ' · ' : ''}Meta: ${fmtU(i.unidade, i.meta)}` : ''}</small></label>`;
        }).join('')}
      </form>
      ${formulas.length ? `<div class="lanc-calc"><span class="muted small">Calculados:</span><span id="calc-prev"></span></div>` : ''}
      <div class="row lanc-foot"><span class="muted small" id="lanc-info">${lancados[mesLanc] ? 'Mês já tem lançamento salvo' : 'Mês ainda sem lançamento'}</span>
        <span class="spacer"></span><button class="btn primary" id="salvar-lanc">Salvar ${fmt.month(mesLanc)}</button></div>`;
    $('#mes-lanc').addEventListener('change', e => { if (e.target.value) { mesLanc = e.target.value; renderLancamento(); } });
    const form = $('#form-lanc');
    const prever = () => {
      const el = $('#calc-prev');
      if (!el) return;
      const antes = lancados[mesLanc];
      lancados[mesLanc] = { ...(antes || {}), ...lerForm(form) };
      el.innerHTML = formulas.map(i => `<span class="calc-chip">${esc(i.nome)}: <b>${fmtU(i.unidade, valor(i.id, mesLanc))}</b></span>`).join('');
      if (antes) lancados[mesLanc] = antes; else delete lancados[mesLanc];
    };
    form.addEventListener('input', prever);
    prever();
    $('#salvar-lanc').addEventListener('click', async e => {
      e.target.disabled = true;
      try {
        const valores = Object.fromEntries(Object.entries(lerForm(form)).filter(([, v]) => v !== null));
        await Store.save(tabela, { id: mesLanc, mes: mesLanc, valores, por: Store.getSession()?.email || null });
        lancados[mesLanc] = valores;
        toast(`Indicadores de ${fmt.month(mesLanc)} salvos`, 'ok');
        if (mesLanc.slice(0, 4) !== String(ano)) { ano = Number(mesLanc.slice(0, 4)); $('#ano').value = ano; }
        render();
      } catch (err) { toast(err.message, 'error'); }
      finally { e.target.disabled = false; }
    });
  }
  const lerForm = form => Object.fromEntries(indicadores.filter(i => i.tipo !== 'formula')
    .map(i => [i.id, parse.num(form.elements[i.id]?.value)]));

  function renderTabela() {
    const meses = mesesDoAno(ano);
    $('#tabela').innerHTML = `
      <thead><tr><th class="sticky">Indicador</th><th class="num">Meta</th>
        ${meses.map(m => `<th class="num mes ${m === mesLanc ? 'on' : ''}" data-mes="${m}" title="${canEdit ? 'Lançar este mês' : ''}">${MESES[+m.slice(5) - 1]}</th>`).join('')}
        <th class="num">${ano}</th></tr></thead>
      <tbody>${indicadores.map(i => {
        const erro = compiladas[i.id]?.erro;
        const total = valor(i.id, 'ANO:' + ano);
        const corTotal = i.tipo === 'formula' || agregacaoPadrao(i) !== 'soma';
        return `<tr data-id="${esc(i.id)}" class="${i.id === selecionado ? 'sel' : ''}">
          <td class="sticky"><span class="ind-nome">${esc(i.nome)}</span>
            <span class="ind-tipo">${i.tipo === 'formula' ? `= ${esc(i.formula)}` : i.tipo === 'auto' ? 'automático' : 'manual'}</span>
            ${erro ? `<span class="ind-erro">${esc(erro)}</span>` : ''}</td>
          <td class="num muted">${isBlank(i.meta) ? '—' : fmtU(i.unidade, i.meta)}${i.melhor && !isBlank(i.meta) ? (i.melhor === 'maior' ? ' ↑' : ' ↓') : ''}</td>
          ${meses.map(m => {
            if (antesDoInicio(m)) return '<td class="num muted" title="Antes do início dos indicadores">·</td>';
            const v = mesFuturo(m) ? null : valor(i.id, m);
            const st = statusMeta(i, v);
            return `<td class="num ${st} ${origem(i, m)}" title="${st === 'hit' ? 'Meta atingida' : st === 'miss' ? 'Abaixo da meta' : ''}${origem(i, m) ? ' · calculado pelo sistema' : ''}">${v === null ? '<span class="muted">—</span>' : fmtU(i.unidade, v)}</td>`;
          }).join('')}
          <td class="num total ${corTotal ? statusMeta(i, total) : ''}">${fmtU(i.unidade, total)}</td></tr>`;
      }).join('')}</tbody>`;
    $$('#tabela tbody tr').forEach(tr => tr.addEventListener('click', () => { selecionado = tr.dataset.id; renderTabela(); renderGrafico(); }));
    if (canEdit) $$('#tabela th.mes').forEach(th => th.addEventListener('click', () => {
      mesLanc = th.dataset.mes; renderLancamento(); renderTabela();
      $('#lancamento').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  }

  function renderGrafico() {
    const i = indicadores.find(x => x.id === selecionado);
    if (!i) return;
    const meses = mesesDoAno(ano);
    $('#graf-titulo').textContent = `${i.nome} em ${ano}`;
    $('#graf-sub').textContent = i.tipo === 'auto' ? `Automático: ${FONTES[i.fonte]?.nome || i.fonte}` : i.tipo === 'formula' ? `Fórmula: ${i.formula}` : 'Lançado pela equipe';
    const ds = [{ label: i.nome, data: meses.map(m => mesFuturo(m) ? null : valor(i.id, m)) }];
    if (!isBlank(i.meta)) ds.push({ type: 'line', label: 'Meta', data: meses.map(() => i.meta), borderColor: Dash.css('--muted'),
      backgroundColor: 'transparent', borderDash: [5, 4], borderWidth: 2, pointRadius: 0, pointHitRadius: 0 });
    Dash.bar('grafico', {
      labels: meses.map(m => MESES[+m.slice(5) - 1]), money: i.unidade === 'moeda',
      suffix: i.unidade === 'pct' ? '%' : i.unidade === 'm2' ? ' m²' : i.unidade === 'dias' ? ' d' : '',
      datasets: ds,
      // 08/12: clicar num mês abre o lançamento daquele mês (quem pode editar)
      onClick: canEdit && MODO !== 'dashboard' ? idx => { const m = meses[idx]; if (mesFuturo(m) || antesDoInicio(m)) return; mesLanc = m; renderLancamento(); renderTabela(); $('#lancamento').scrollIntoView({ behavior: 'smooth', block: 'start' }); } : null,
    });
  }

  // ---------- gerenciar indicadores ----------
  function gerenciar() {
    let lista = structuredClone(indicadores);
    const fontesArea = Object.entries(FONTES).filter(([, f]) => f.tabelas.every(t => Store.podeLer(t)));
    const opt = (pares, cur) => pares.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const dlg = openModal({
      title: `Indicadores de ${NOME_AREA}`,
      wide: true,
      body: `<p class="small">Use o <b>código</b> dos indicadores nas fórmulas, com <code>+ - * / ( )</code>. Ex.: <code>investimento / leads</code>.
        A meta vale para cada mês; ↑ = quanto maior melhor, ↓ = quanto menor melhor.</p>
        <div class="table-wrap"><table class="data static ger"><thead><tr><th></th><th>Nome</th><th>Código</th><th>Unidade</th><th>Tipo</th>
          <th>Fórmula / origem</th><th>Meta</th><th>Melhor</th><th>No ano</th><th></th></tr></thead><tbody></tbody></table></div>
        <label class="field ger-inicio"><span>Indicadores a partir de</span><input class="input" type="month" id="ger-inicio" value="${esc(inicio || '')}">
          <small class="muted">Meses anteriores ficam zerados. Deixe em branco para mostrar todo o histórico.</small></label>
        <div class="row"><button class="btn ghost small" id="ger-add">+ Adicionar indicador</button><span class="spacer"></span>
          <button class="btn ghost small" id="ger-padrao">Restaurar lista padrão</button></div>`,
      actions: [
        { label: 'Cancelar', cls: 'ghost' },
        { label: 'Salvar', cls: 'primary', onClick: async () => {
          const ids = lista.map(i => i.id);
          if (lista.some(i => !i.nome?.trim())) throw new Error('Todo indicador precisa de um nome');
          if (new Set(ids).size !== ids.length) throw new Error('Há dois indicadores com o mesmo código');
          for (const i of lista.filter(x => x.tipo === 'formula')) {
            try { compilar(i.formula, ids); } catch (e) { throw new Error(`${i.nome}: ${e.message}`); }
          }
          await Store.save(tabela, { id: '_config', indicadores: lista, inicio: $('#ger-inicio', dlg).value || '' });
          toast('Indicadores salvos', 'ok');
          await carregar();
        } },
      ],
    });
    const tbody = $('tbody', dlg);
    function desenhar() {
      tbody.innerHTML = lista.map((i, k) => `<tr data-k="${k}">
        <td class="nowrap"><button class="icon-btn small" data-mv="-1" ${k === 0 ? 'disabled' : ''} title="Subir">↑</button><button class="icon-btn small" data-mv="1" ${k === lista.length - 1 ? 'disabled' : ''} title="Descer">↓</button></td>
        <td><input class="input" data-f="nome" value="${esc(i.nome)}" style="min-width:170px"></td>
        <td><code>${esc(i.id)}</code></td>
        <td><select class="input" data-f="unidade">${opt(Object.entries(UNIDADES), i.unidade)}</select></td>
        <td><select class="input" data-f="tipo">${opt([['manual', 'Manual'], ['auto', 'Automático'], ['formula', 'Fórmula']], i.tipo)}</select></td>
        <td>${i.tipo === 'formula' ? `<input class="input mono" data-f="formula" value="${esc(i.formula || '')}" placeholder="ex.: investimento / leads" style="min-width:200px">`
          : i.tipo === 'auto' ? `<select class="input" data-f="fonte" style="max-width:260px">${opt([['', 'Escolha…'], ...fontesArea.map(([k, f]) => [k, f.nome])], i.fonte)}</select>`
          : '<span class="muted small">Lançado pela equipe</span>'}</td>
        <td><input class="input" data-f="meta" type="number" step="any" value="${isBlank(i.meta) ? '' : i.meta}" style="width:110px"></td>
        <td><select class="input" data-f="melhor">${opt([['maior', '↑ maior'], ['menor', '↓ menor'], ['', '—']], i.melhor || '')}</select></td>
        <td><select class="input" data-f="agregacao">${opt([['', 'Padrão'], ['soma', 'Soma'], ['media', 'Média'], ['ultimo', 'Último mês']], i.agregacao || '')}</select></td>
        <td><button class="icon-btn small" data-rm title="Remover">×</button></td></tr>`).join('');
      $$('[data-f]', tbody).forEach(el => el.addEventListener('change', () => {
        const i = lista[el.closest('tr').dataset.k], f = el.dataset.f;
        i[f] = f === 'meta' ? parse.num(el.value) : el.value;
        if (f === 'tipo') desenhar();
      }));
      $$('[data-mv]', tbody).forEach(b => b.addEventListener('click', () => {
        const k = +b.closest('tr').dataset.k, j = k + +b.dataset.mv;
        [lista[k], lista[j]] = [lista[j], lista[k]];
        desenhar();
      }));
      $$('[data-rm]', tbody).forEach(b => b.addEventListener('click', () => {
        const i = lista[b.closest('tr').dataset.k];
        const usado = lista.filter(x => x.tipo === 'formula' && compiladas[x.id]?.refs?.includes(i.id));
        if (!confirm(`Remover "${i.nome}"?${usado.length ? `\nAtenção: ele é usado na fórmula de ${usado.map(x => x.nome).join(', ')}.` : ''}\nOs valores já lançados continuam guardados.`)) return;
        lista.splice(+b.closest('tr').dataset.k, 1);
        desenhar();
      }));
    }
    $('#ger-add', dlg).addEventListener('click', () => {
      const nome = prompt('Nome do novo indicador:');
      if (!nome?.trim()) return;
      let base = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'indicador';
      if (/^\d/.test(base)) base = 'i_' + base;
      let id = base, n = 2;
      while (lista.some(i => i.id === id)) id = `${base}_${n++}`;
      lista.push(ind(id, nome.trim(), 'numero', 'manual'));
      desenhar();
    });
    $('#ger-padrao', dlg).addEventListener('click', () => {
      if (confirm('Voltar para a lista padrão de indicadores? Metas e indicadores criados por vocês serão descartados (os valores lançados continuam guardados).')) {
        lista = structuredClone(PADRAO[AREA]); desenhar();
      }
    });
    desenhar();
  }

  // ---------- dashboard (dashboard-mkt.html) ----------
  let periodoDash = dates.today().slice(0, 7);
  const canal = d => (d.fonte || '').trim() || 'Sem fonte';
  function mesesDoPeriodo(periodo) {
    const meses = periodo.startsWith('ANO:') ? mesesDoAno(periodo.slice(4)) : [periodo];
    return meses.filter(m => !mesFuturo(m) && !antesDoInicio(m));
  }
  function opcoesPeriodo() {
    const hoje = dates.today().slice(0, 7);
    const ini = inicio && inicio <= hoje ? inicio : hoje;
    const meses = dates.monthRange(ini, hoje).reverse();
    const anos = [...new Set(meses.map(m => m.slice(0, 4)))];
    if (!meses.includes(periodoDash) && !anos.some(a => periodoDash === 'ANO:' + a)) periodoDash = hoje;
    $('#periodo').innerHTML = meses.map(m => `<option value="${m}" ${m === periodoDash ? 'selected' : ''}>${fmt.month(m)}</option>`).join('')
      + anos.map(a => `<option value="ANO:${a}" ${'ANO:' + a === periodoDash ? 'selected' : ''}>Acumulado de ${a}</option>`).join('');
  }
  function kpi(id, label, sub) {
    const i = indicadores.find(x => x.id === id);
    if (!i) return null;
    const v = valor(id, periodoDash);
    const st = statusMeta(i, v);
    let falta = '';
    if (v === null) {
      const fs = i.tipo === 'formula' ? folhas(id).filter(f => indicadores.find(x => x.id === f)?.tipo === 'manual') : i.tipo === 'manual' ? [id] : [];
      falta = fs.length ? 'Aguardando lançamento em Indicadores' : 'Sem dados no período';
    }
    if (id === 'cpl_maximo' && v === null) falta = !D.margemRef ? 'Abra a Calculadora de margem para gerar a referência' : 'Sem leads e vendas nos últimos 3 meses para calcular';
    // CPL acima do máximo: cartão em amarelo (o aviso aparece no topo do dashboard)
    const acima = id === 'cpl' && v !== null && cplMaxPeriodo() !== null && v > cplMaxPeriodo();
    const dl = delta(i, v);
    return {
      label: label || i.nome,
      cls: acima ? 'alerta' : '',
      value: `<span class="${st === 'hit' ? 'good' : st === 'miss' ? 'bad' : ''}">${fmtU(i.unidade, v)}</span>`,
      sub: [dl, acima ? `Acima do máximo de ${fmtU('moeda', cplMaxPeriodo())}` : falta || [sub, !isBlank(i.meta) ? `Meta: ${fmtU(i.unidade, i.meta)}` : ''].filter(Boolean).join(' · ')].filter(Boolean).join('<br>'),
    };
  }
  // 09/12: comparação com o mês anterior (verde quando melhora, vermelho quando piora; neutro se o indicador não diz o que é melhor)
  const mesAnterior = m => { const [y, mm] = m.split('-').map(Number); const d = new Date(y, mm - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const mesCurto = m => fmt.month(m).replace(/\/20(\d\d)$/, '/$1');
  function delta(i, v) {
    if (v === null || periodoDash.startsWith('ANO:')) return '';
    const pm = mesAnterior(periodoDash); if (antesDoInicio(pm)) return '';
    const vp = valor(i.id, pm); if (vp === null) return '';
    const pp = i.unidade === 'pct' || i.unidade === 'percentual';
    const dif = v - vp; if (!dif) return v ? `<span class="dk-d">= ${esc(mesCurto(pm))}</span>` : '';
    const txt = pp ? fmt.num(Math.abs(dif), 1) + ' p.p.' : vp ? Math.round(Math.abs(dif) / Math.abs(vp) * 100) + '%' : fmtU(i.unidade, Math.abs(dif));
    const bom = i.melhor ? (i.melhor === 'maior' ? dif > 0 : dif < 0) : null;
    return `<span class="dk-d ${bom === null ? '' : bom ? 'up' : 'down'}">${dif > 0 ? '▲' : '▼'} ${txt}</span> vs ${esc(mesCurto(pm))}`;
  }
  // gráfico sem dados: aviso no lugar dos eixos vazios
  function vazio(id, ok, txt) { const cv = document.getElementById(id); if (!cv) return; const box = cv.parentElement; let p = box.querySelector('.dn-vazio'); if (!p) { p = document.createElement('p'); p.className = 'dn-vazio muted small'; box.appendChild(p); } p.innerHTML = txt || 'Nada neste período.'; p.hidden = ok; cv.style.display = ok ? '' : 'none'; }
  // funil desenhado: visitantes → leads → vendas, com conversões e a mídia ao lado
  function renderFunilMkt(meses) {
    const box = $('#mk-funil'); if (!box) return;
    let E = [['visitantes', 'Visitantes no formulário'], ['leads', 'Leads'], ['vendas', 'Vendas']].filter(e => indicadores.some(x => x.id === e[0]));
    let vals = E.map(e => valor(e[0], periodoDash));
    /* etapa de cima menor que a de baixo (ex.: visitas ainda não medidas) deixaria o funil de cabeça para baixo: sai do desenho e vira nota */
    let nota = ''; while (E.length > 2 && (vals[0] || 0) < (vals[1] || 0)) { nota = `${esc(E[0][1])}: ${fmt.num(vals[0] || 0, 0)} (a medição do formulário não pegou todos os leads deste período)`; E = E.slice(1); vals = vals.slice(1); } const per = esc(periodoDash.startsWith('ANO:') ? 'o ano de ' + periodoDash.slice(4) : fmt.month(periodoDash));
    const lado = [['investimento', 'Investimento'], ['cpl', 'Custo por lead'], ['cpa', 'Custo por venda'], ['taxa_retorno', 'Retorno (ROI)']].map(a => { const k = kpi(a[0], a[1]); return k ? { ...k, id: a[0] } : null; }).filter(Boolean);
    const ladoHTML = `<div class="fv-lado">${lado.map(k => `<button class="fv-x" data-ind="${esc(k.id)}"><b>${k.value}</b>${esc(k.label)}<span class="muted">${k.sub || ''}</span></button>`).join('')}</div>`;
    if (!vals.some(v => v)) {
      const pm = periodoDash.startsWith('ANO:') ? null : mesAnterior(periodoDash); const ant = pm ? E.map(e => [e[1], valor(e[0], pm)]).filter(x => x[1]) : [];
      box.innerHTML = `<div class="fv"><div class="dn-vazio muted"><div><b style="font-size:16px;color:var(--text)">Ainda sem visitantes, leads ou vendas em ${per}.</b><br>${ant.length ? `Em ${esc(fmt.month(pm))}: ${ant.map(x => `${fmt.num(x[1], 0)} ${esc(x[0].toLowerCase())}`).join(' · ')}. Troque o período para ver.` : 'Confira se o formulário do site e o CRM estão recebendo dados.'}</div></div>${ladoHTML}</div>`;
    } else {
      const top = Math.max(...vals.map(v => v || 0)), W = 720, H = 64, G = 30, min = 0.34;
      const larg = n => (min + (1 - min) * (top ? (n || 0) / top : 0)) * W;
      const conv = { leads: 'conv_visitante', vendas: 'taxa_conversao' };
      const bands = E.map(([id, nome], i) => { const n = vals[i] || 0, w = larg(n), w2 = i < E.length - 1 ? larg(vals[i + 1]) : w * 0.9, y = i * (H + G), x = (W - w) / 2, x2 = (W - w2) / 2;
        const c = conv[id] && indicadores.some(x => x.id === conv[id]) ? valor(conv[id], periodoDash) : null;
        return `<g class="fv-b" data-e="${id}" tabindex="0"><path d="M${x},${y} L${x + w},${y} L${x2 + w2},${y + H} L${x2},${y + H} Z" fill="${id === 'vendas' ? '#2a9d5c' : `color-mix(in srgb, #1aa6b7 ${100 - i * 25}%, #0b3c52)`}"/>
          <text x="${W / 2}" y="${y + 29}" text-anchor="middle" fill="#fff" font-size="17" font-weight="700">${fmt.num(n, 0)} · ${esc(nome)}</text>
          <text x="${W / 2}" y="${y + 48}" text-anchor="middle" fill="rgba(255,255,255,.85)" font-size="12">${esc(delta(indicadores.find(x => x.id === id), vals[i]).replace(/<[^>]+>/g, '')) || 'clique para ver'}</text></g>
          ${i && c !== null ? `<text x="${W - 4}" y="${y - 10}" text-anchor="end" font-size="12" fill="var(--text-2)">↓ ${fmtU('pct', c)} ${id === 'leads' ? 'viraram lead' : 'viraram venda'}</text>` : ''}`; }).join('');
      box.innerHTML = `<div class="fv"><div><svg viewBox="0 -22 ${W} ${E.length * (H + G)}" role="img" aria-label="Funil do visitante à venda">${bands}</svg>${nota ? `<p class="muted small" style="margin:6px 0 0;text-align:center">${nota}</p>` : ''}</div>${ladoHTML}</div>`;
    }
    $$('.fv-b', box).forEach(g => { const f = () => { const e = g.dataset.e; if (NEG_DASH[e]) Dash.negocios(e === 'leads' ? 'Leads do período' : 'Vendas do período', NEG_DASH[e]); else { const sf = $('#sec-form'); if (sf) sf.scrollIntoView({ behavior: 'smooth' }); } }; g.onclick = f; g.onkeydown = ev => { if (ev.key === 'Enter') f(); }; });
    $$('[data-ind]', box).forEach(b => b.onclick = () => { location.href = `indicadores.html?area=${areaUrl()}&ind=${encodeURIComponent(b.dataset.ind)}`; });
  }
  const cplMaxPeriodo = () => indicadores.some(x => x.id === 'cpl_maximo') ? valor('cpl_maximo', periodoDash) : null;
  function alertaCPL() {
    const box = $('#alerta-cpl');
    if (!box) return;
    const cpl = indicadores.some(x => x.id === 'cpl') ? valor('cpl', periodoDash) : null, max = cplMaxPeriodo();
    if (cpl === null || max === null || cpl <= max) { box.hidden = true; return; }
    const ref = D.margemRef || {};
    box.hidden = false;
    box.innerHTML = `<div><b>O CPL está acima do limite máximo: ${fmtU('moeda', cpl)} por lead, para um máximo de ${fmtU('moeda', max)}.</b>
      <p>Com o custo atual, cada cliente conquistado custa mais do que a margem que ele gera em ${fmt.num(Number(ref.meses) || 12, 0)} meses. Ações devem ser tomadas para solucionar:
      revisar ou pausar as campanhas com pior custo por lead, melhorar a conversão do formulário (veja "Onde as pessoas desistem") e acelerar o contato comercial com os leads.</p>
      <small>CPL máximo = (margem de contribuição média de ${fmtU('moeda', Number(ref.mc_media))} × ${fmt.num(Number(ref.meses) || 12, 0)} meses − custo comercial por cliente) × conversão de lead em venda dos últimos 3 meses.</small></div>`;
  }
  // 08/12: todo número do dashboard leva a algum lugar: leads e vendas abrem as negociações; os demais abrem o indicador
  let NEG_DASH = {};
  const areaUrl = () => ({ MKT: 'mkt', Comercial: 'comercial', CS: 'cs' })[AREA] || 'mkt';
  const kpisDe = (el, lista) => Dash.kpis2(el, lista.map(a => { const k = kpi(...a); if (!k) return null; const id = a[0];
    k.icone = a[3] || ({ investimento: 'dinheiro', cpl: 'alvo', cpl_maximo: 'alvo', cpc: 'clique', cpa: 'dinheiro', cpm: 'olho', taxa_retorno: 'subir', taxa_abertura: 'olho', taxa_cliques: 'clique', ctor: 'raio' })[id];
    k.abre = NEG_DASH[id] ? () => Dash.negocios(k.label, NEG_DASH[id]) : () => { location.href = `indicadores.html?area=${areaUrl()}&ind=${encodeURIComponent(id)}`; }; return k; }).filter(Boolean));

  function renderDashboard() {
    opcoesPeriodo();
    const meses = mesesDoPeriodo(periodoDash);
    $('#f-info').textContent = meses.length > 1 ? `${fmt.month(meses[0])} a ${fmt.month(meses[meses.length - 1])}` : '';
    const noP = d => meses.includes(dates.ym(d.criado_em));
    NEG_DASH = { leads: D.crm.filter(d => noP(d) && ehMkt(d)), vendas: D.crm.filter(d => meses.some(m => fechouEm(d, m))) };
    renderFunilMkt(meses);
    alertaCPL();
    kpisDe('#k-midia', [
      ['investimento', 'Investimento'],
      ['cpl', 'Custo por lead (CPL)'],
      ['cpl_maximo', 'CPL máximo', 'limite para a conta fechar'],
      ['cpc', 'CPC', 'custo por clique'],
      ['cpa', 'CPA', 'custo por venda'],
      ['cpm', 'CPM', 'custo por mil impressões'],
      ['taxa_retorno', 'Taxa de retorno (ROI)', 'receita das vendas − investimento'],
    ]);
    kpisDe('#k-email', [
      ['taxa_abertura', 'Taxa de abertura', 'abertos ÷ entregues'],
      ['taxa_cliques', 'Taxa de cliques', 'cliques ÷ entregues'],
      ['ctor', 'CTOR', 'cliques ÷ abertos'],
    ]);

    // leads por canal (todas as fontes do CRM, inclusive prospecção ativa, para comparação)
    const noPeriodo = d => meses.includes(dates.ym(d.criado_em));
    const fechouNoPeriodo = d => meses.some(m => fechouEm(d, m));
    const canais = {};
    D.crm.forEach(d => {
      const c = canal(d);
      const lin = canais[c] ||= { canal: c, leads: 0, vendas: 0, receita: 0, mkt: ehMkt(d) };
      if (noPeriodo(d)) lin.leads++;
      if (fechouNoPeriodo(d)) { lin.vendas++; lin.receita += Number(d.valor_total) || 0; }
    });
    const linhas = Object.values(canais).filter(l => l.leads || l.vendas).sort((a, b) => b.leads - a.leads || b.vendas - a.vendas);
    const doCanal = c => D.crm.filter(d => canal(d) === c && (noPeriodo(d) || fechouNoPeriodo(d)));
    Dash.bar('c-canais', { labels: linhas.map(l => l.canal), horizontal: true,
      datasets: [{ label: 'Leads', data: linhas.map(l => l.leads) }], onClick: i => Dash.negocios('Canal: ' + linhas[i].canal, doCanal(linhas[i].canal)) });
    $('#c-canais').parentElement.style.height = Math.max(220, linhas.length * 34 + 60) + 'px';
    vazio('c-canais', linhas.length > 0, 'Nenhum lead no período. <a href="crm.html">Abrir o CRM</a>');
    $('#t-canais').innerHTML = linhas.map(l => `<tr><td>${esc(l.canal)}${l.mkt ? '' : ' <span class="tag">não entra nos leads de MKT</span>'}</td>
      <td class="num">${fmt.num(l.leads, 0)}</td><td class="num">${fmt.num(l.vendas, 0)}</td>
      <td class="num">${l.leads ? fmt.pct(Math.round(l.vendas / l.leads * 1000) / 10) : '—'}</td><td class="num">${fmt.money(l.receita)}</td></tr>`).join('')
      || '<tr><td colspan="5" class="empty">Nenhum lead no período. <a href="crm.html">Abrir o CRM</a></td></tr>';
    $$('#t-canais tr').forEach((tr, i) => { if (!linhas[i]) return; tr.style.cursor = 'pointer'; tr.tabIndex = 0; const f = () => Dash.negocios('Canal: ' + linhas[i].canal, doCanal(linhas[i].canal)); tr.onclick = f; tr.onkeydown = e => { if (e.key === 'Enter') f(); }; });

    renderFunilFormulario(meses);

    // evolução mensal dos leads por canal
    const hoje = dates.today().slice(0, 7);
    const ini = inicio && inicio <= hoje ? inicio : (desdeCrm(D) || hoje);
    const todos = dates.monthRange(ini, hoje);
    const top = linhas.slice(0, 6).map(l => l.canal);
    const cores = ['--series-1', '--series-2', '--series-3', '--series-4', '--accent', '--brand'].map(Dash.css);
    const series = top.map((c, k) => ({ label: c, color: cores[k], data: todos.map(m => D.crm.filter(d => canal(d) === c && dates.ym(d.criado_em) === m).length) }));
    const outros = todos.map(m => D.crm.filter(d => !top.includes(canal(d)) && dates.ym(d.criado_em) === m).length);
    if (outros.some(Boolean)) series.push({ label: 'Outros', color: Dash.css('--muted'), data: outros });
    Dash.bar('c-evolucao', { labels: todos.map(fmt.month), stacked: true, datasets: series.length ? series : [{ label: 'Leads', data: todos.map(() => 0) }],
      onClick: (i, ds) => { if (!series.length) return; const c = series[ds] && series[ds].label; const lista = D.crm.filter(d => dates.ym(d.criado_em) === todos[i] && (c === 'Outros' ? !top.includes(canal(d)) : canal(d) === c)); Dash.negocios(`${c || 'Leads'} · ${fmt.month(todos[i])}`, lista); } });
    vazio('c-evolucao', series.length > 0, 'Ainda não há leads no CRM.');
  }

  // ---------- funil do formulário (form_sessoes) ----------
  // ordem atual do formulário: 2 páginas de valor, qualificação e, no fim, os dados de contato
  const PERGUNTAS = [['intro', 'Apresentação'], ['objetivo', 'Objetivo'], ['situacao_delivery', 'Situação do delivery'],
    ['vende_apps', 'Vende por apps? *'], ['pedidos_mes', 'Pedidos por mês *'], ['nome_loja', 'Nome da loja'], ['prazo_inicio', 'Quando quer começar'],
    ['ideia', 'Ideia de negócio'], ['nome', 'Nome'], ['telefone', 'Telefone'], ['email', 'E-mail'], ['enviado', 'Enviou']];
  const CONTATO = ['nome', 'telefone', 'email'];
  const ORDEM = PERGUNTAS.map(p => p[0]);
  const rotulo = k => (PERGUNTAS.find(p => p[0] === k) || [k, k])[1].replace(' *', '');
  const ondeParou = s => (s.vistas || []).filter(k => k !== 'enviado').sort((a, b) => ORDEM.indexOf(b) - ORDEM.indexOf(a))[0] || 'intro';
  function renderFunilFormulario(meses) {
    const sec = $('#sec-form');
    if (!sec) return;
    if (!Store.podeLer('form_sessoes')) { sec.remove(); return; }
    const ss = D.sessoes.filter(s => meses.includes(dates.ym(s.dia || s.inicio)));
    const env = ss.filter(s => s.enviado), des = ss.filter(s => !s.enviado);
    const pct = (a, b) => b ? fmt.pct(Math.round(a / b * 1000) / 10) : '—';
    const noContato = des.filter(s => CONTATO.includes(ondeParou(s))).length;
    // 08/12: os números levam à lista de quem desistiu (filtrada) ou aos leads que enviaram
    const filtra = f => () => { FORM_FILTRO = f; renderTabelaForm(); $('#t-form').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    Dash.kpis2('#k-form', [
      { icone: 'olho', label: 'Abriram o formulário', value: fmt.num(ss.length, 0), alvo: ss.length, sub: 'visitas medidas pergunta a pergunta', abre: filtra(null) },
      { icone: 'check', label: 'Enviaram', value: fmt.num(env.length, 0), alvo: env.length, sub: `${pct(env.length, ss.length)} de conclusão · ver os leads`, abre: () => { location.href = 'leads.html'; } },
      { label: 'Desistiram antes do contato', value: fmt.num(des.length - noContato, 0), alvo: des.length - noContato, sub: 'na apresentação, no objetivo ou na qualificação', abre: filtra(s => !CONTATO.includes(ondeParou(s))) },
      { label: 'Desistiram nos dados de contato', value: fmt.num(noContato, 0), alvo: noContato, sub: 'pararam em nome, telefone ou e-mail', abre: filtra(s => CONTATO.includes(ondeParou(s))) },
    ]);
    const chegou = ORDEM.map(k => ss.filter(s => (s.vistas || []).includes(k)).length);
    Dash.bar('c-form-funil', { labels: PERGUNTAS.map(p => p[1]), horizontal: true,
      datasets: [{ label: 'Pessoas', data: chegou }],
      afterLabel: (v) => ss.length ? `${pct(v, ss.length)} de quem abriu` : '', onClick: i => filtra(s => ondeParou(s) === ORDEM[i])() });
    vazio('c-form-funil', ss.length > 0, 'Ninguém abriu o formulário neste período.');
    const ops = ['Já vendo por delivery', 'Parei com o delivery', 'Nunca vendi'];
    const resp = ss.filter(s => s.respostas?.situacao_delivery);
    Dash.bar('c-form-qualif', { labels: ops, horizontal: true, stacked: true, datasets: [
      { label: 'Enviaram', color: Dash.css('--good'), data: ops.map(o => resp.filter(s => s.respostas.situacao_delivery === o && s.enviado).length) },
      { label: 'Desistiram', color: Dash.css('--critical'), data: ops.map(o => resp.filter(s => s.respostas.situacao_delivery === o && !s.enviado).length) },
    ] });
    vazio('c-form-qualif', resp.length > 0, 'Ainda sem respostas sobre o delivery neste período.');
    const tempo = s => { const seg = Math.max(0, (new Date(s.atualizado) - new Date(s.inicio)) / 1000); return seg < 60 ? `${Math.round(seg)} s` : `${Math.round(seg / 60)} min`; };
    const qualif = s => Object.values(s.respostas || {}).join(' · ') || '—';
    FORM_DES = des; FORM_FILTRO = null; renderTabelaForm = () => {
    const lista = FORM_FILTRO ? des.filter(FORM_FILTRO) : des;
    $('#t-form').innerHTML = (FORM_FILTRO ? `<tr><td colspan="6"><a href="#" id="form-todos" class="dk-ver">Filtrado (${lista.length}) · mostrar todos</a></td></tr>` : '') + [...lista].sort((a, b) => String(b.inicio).localeCompare(String(a.inicio))).slice(0, 100).map(s => `<tr>
      <td>${esc(fmt.dateTime(s.inicio))}</td><td>${esc(rotulo(ondeParou(s)))}</td><td>${esc(s.utm_source || 'Sem UTM')}</td>
      <td>${esc(s.dispositivo || '—')}</td><td class="quebra">${esc(qualif(s))}</td><td class="num">${tempo(s)}</td></tr>`).join('')
      || '<tr><td colspan="6" class="empty">Ninguém desistiu no período (ou a medição ainda não tem dados).</td></tr>';
    const t = $('#form-todos'); if (t) t.onclick = e => { e.preventDefault(); FORM_FILTRO = null; renderTabelaForm(); }; };
    renderTabelaForm();
  }
  let FORM_DES = [], FORM_FILTRO = null, renderTabelaForm = () => {};

  // ---------- início ----------
  if (MODO === 'dashboard') {
    $('#periodo').addEventListener('change', e => { periodoDash = e.target.value; renderDashboard(); });
    Dash.onThemeChange(renderDashboard);
    carregar();
    return;
  }
  $('#area-nome').textContent = NOME_AREA;
  document.title = `Indicadores ${NOME_AREA} · Órion`;
  const anoAtual = Number(dates.today().slice(0, 4));
  $('#ano').innerHTML = Array.from({ length: 4 }, (_, k) => anoAtual + 1 - k).map(a => `<option ${a === ano ? 'selected' : ''}>${a}</option>`).join('');
  $('#ano').addEventListener('change', e => { ano = Number(e.target.value); renderTabela(); renderGrafico(); });
  if (canEdit) $('#gerenciar').addEventListener('click', gerenciar); else $('#gerenciar').remove();
  Dash.onThemeChange(renderGrafico);
  carregar();
})();

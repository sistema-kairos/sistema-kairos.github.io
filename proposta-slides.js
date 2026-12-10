// Propostas comerciais: biblioteca de slides, modelos (Dark Store e Cozinha) e desenho de cada slide (1440 × 810).
// Slides fixos são as páginas dos modelos em PDF (assets/propostas/*.jpg); os editáveis são montados aqui em HTML.
const PropSlides = (() => {
  const A = 'assets/propostas/';
  const W = 1440, H = 810;

  // ---------- slides fixos (imagens das apresentações padrão) ----------
  const FIXOS = {
    'cd-02': 'Frase de abertura', 'cd-03': 'Quem somos', 'cd-04': 'Números e sócios', 'cd-05': 'Marcas parceiras',
    'cd-06': 'Depoimentos', 'cd-07': 'Jornada de sucesso', 'cd-08': 'Jornada: etapas 1 a 3', 'cd-09': 'Jornada: etapas 4 a 6',
    'cd-10': 'Sucesso!', 'cd-11': 'Conheça os Centros de Distribuição', 'cd-12': 'Centros de Distribuição: o que são',
    'cd-13': 'Benefícios dos Centros de Distribuição', 'cd-14': 'Localização (Centros de Distribuição)',
    'cd-15': 'HUB Savassi (mapa)', 'cd-16': 'HUB Cidade Nova (mapa)', 'cd-17': 'Conheça o investimento (fundo escuro)',
    'cd-19': 'Condição especial (abertura)', 'cd-22': 'Cordialidade e sigilo',
    'cz-11': 'Conheça as Cozinhas Órion', 'cz-12': 'Cozinhas para delivery: o que são', 'cz-13': 'Benefícios das Cozinhas',
    'cz-14': 'Localização (Cozinha)', 'cz-16': 'Conheça o investimento (fundo claro)',
  };
  const GRUPOS_FIXOS = [
    ['Abertura e Órion', ['cd-02', 'cd-03', 'cd-04', 'cd-05', 'cd-06']],
    ['Jornada do cliente', ['cd-07', 'cd-08', 'cd-09', 'cd-10']],
    ['Dark Store (Centros de Distribuição)', ['cd-11', 'cd-12', 'cd-13', 'cd-14', 'cd-15', 'cd-16', 'cd-17', 'cd-19']],
    ['Cozinhas', ['cz-11', 'cz-12', 'cz-13', 'cz-14', 'cd-15', 'cz-16']],
    ['Fechamento', ['cd-22']],
  ];

  const ICONES = { seguro: 'Seguro', fiscal: 'Módulo fiscal', abastecimento: 'Abastecimento', microondas: 'Micro-ondas', cd: 'Caixa / CD', '': 'Sem ícone' };

  // ---------- slides editáveis ----------
  const TIPOS = {
    capa: 'Capa', investimento: 'Investimento (tabela de preços)', condicao: 'Condição especial',
    adicionais: 'O que pode ser adicionado', contato: 'Entre em contato', texto: 'Texto livre', imagem: 'Imagem / foto',
  };
  const mesAno = () => { const d = new Date(); return `${MESES_LONGOS[d.getMonth()].replace('marco', 'março')} de ${d.getFullYear()}`; };
  const taxa = 'Taxa por pedido expedido:';
  const NOVO = {
    capa: () => ({ cliente: '', linha2: `Proposta comercial · ${mesAno()}` }),
    investimento: () => ({ fundo: 'escuro', titulo: 'INVESTIMENTO', cards: [{ topo: '1m²', sub: '', preco: 'R$ 0,00', taxa_label: taxa, taxa: '8% + R$ 1,10', rodape: '' }], obs: '' }),
    condicao: () => ({ titulo: 'CONDIÇÃO ESPECIAL', cards: [{ topo: '1/4', de: 'R$ 1.190,00', por: 'R$ 890,00', taxa_label: taxa, taxa: '8% + R$ 1,10', obs: '' }], obs: '' }),
    adicionais: () => ({ titulo: 'O QUE PODE SER ADICIONADO NO SEU PACOTE:', itens: [{ icone: 'seguro', nome: 'Seguro contra perdas por descongelamento', valor: 'R$39,90', unidade: 'na mensalidade fixa', obs: '(por HUB)' }] }),
    contato: () => ({ nome: '', cargo: 'Comercial Órion', telefone: '', foto: '', frase: 'A empresa que vai te dar o suporte necessário no universo do Delivery.' }),
    texto: () => ({ fundo: 'escuro', titulo: 'TÍTULO DO SLIDE', texto: 'Escreva aqui. Use **negrito** e ==destaque==.' }),
    imagem: () => ({ fundo: 'escuro', titulo: '', src: '', ajuste: 'conter' }),
  };
  const novoSlide = (tipo, ref) => ({ uid: Store.uid(), tipo, on: true, ...(tipo === 'fixo' ? { ref } : NOVO[tipo]()) });

  // ---------- modelos ----------
  const MODELOS = { cd: 'Dark Store (Centro de Distribuição)', cozinha: 'Cozinha' };
  function modelo(qual, vendedor = {}) {
    const f = ref => novoSlide('fixo', ref);
    const ed = (tipo, dados) => ({ ...novoSlide(tipo), ...dados });
    const contato = ed('contato', vendedor);
    const inicio = [ed('capa', {}), ...['cd-02', 'cd-03', 'cd-04', 'cd-05', 'cd-06', 'cd-07', 'cd-08', 'cd-09', 'cd-10'].map(f)];
    if (qual === 'cozinha') return [...inicio, f('cz-11'), f('cz-12'), f('cz-13'), f('cz-14'), f('cd-15'), f('cz-16'),
      ed('investimento', { fundo: 'claro', cards: [{ topo: '15.9m²', sub: '', preco: 'R$ 3.290,00', taxa_label: taxa, taxa: 'R$ 2,10', rodape: '' }] }),
      ed('adicionais', { itens: [
        { icone: 'seguro', nome: 'Seguro contra perdas por descongelamento', valor: 'R$39,90', unidade: 'na mensalidade fixa', obs: '' },
        { icone: 'fiscal', nome: 'Módulo Fiscal', valor: 'R$100,00', unidade: 'na mensalidade fixa', obs: '' },
        { icone: 'cd', nome: 'Centro de Distribuição de Delivery', valor: 'R$790,00', unidade: 'na mensalidade fixa', obs: '¼ do freezer' },
      ] }),
      f('cd-22'), contato];
    return [...inicio, f('cd-11'), f('cd-12'), f('cd-13'), f('cd-14'), f('cd-15'), f('cd-16'), f('cd-17'),
      ed('investimento', { cards: [
        { topo: '1m²', sub: '', preco: 'R$ 2.190,00', taxa_label: taxa, taxa: '8% + R$ 1,10', rodape: '' },
        { topo: '¼', sub: 'do freezer', preco: 'R$ 890,00', taxa_label: taxa, taxa: '8% + R$ 1,10', rodape: '15 SKUs' },
        { topo: '½', sub: 'do freezer', preco: 'R$ 1.290,00', taxa_label: taxa, taxa: '8% + R$ 1,10', rodape: '20 SKUs' },
        { topo: '1', sub: 'freezer', preco: 'R$ 2.190,00', taxa_label: taxa, taxa: '8% + R$ 1,10', rodape: '25 SKUs' },
      ] }),
      f('cd-19'), ed('condicao', {}),
      ed('adicionais', { itens: [
        { icone: 'seguro', nome: 'Seguro contra perdas por descongelamento', valor: 'R$39,90', unidade: 'na mensalidade fixa', obs: '(por HUB)' },
        { icone: 'fiscal', nome: 'Módulo Fiscal', valor: 'R$100,00', unidade: 'na mensalidade fixa', obs: '(por HUB)' },
        { icone: 'abastecimento', nome: 'Abastecimento Parceiro', valor: 'R$300,00', unidade: 'na mensalidade fixa', obs: '(por HUB)' },
        { icone: 'microondas', nome: 'Microondas fornecido pela Órion', valor: 'R$400,00', unidade: 'na mensalidade fixa', obs: '(por microondas)' },
      ] }),
      f('cd-22'), contato];
  }

  const nome = s => s.tipo === 'fixo' ? (FIXOS[s.ref] || s.ref) : TIPOS[s.tipo] || s.tipo;

  // ---------- desenho ----------
  // texto com **negrito**, ==destaque== e quebras de linha
  const rico = s => esc(s || '').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/==(.+?)==/g, '<mark>$1</mark>').replace(/\n/g, '<br>');
  const img = (src, cls = 'ps-bg') => `<img class="${cls}" src="${esc(src)}" alt="" draggable="false">`;
  const iniciais = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();

  function larguraCard(n, max, total = 1320, gap = 28) { return Math.min(max, Math.floor((total - gap * (n - 1)) / n)); }

  const DESENHO = {
    fixo: s => img(A + s.ref + '.jpg'),
    capa: s => `${img(A + 'cd-01.jpg')}
      ${s.cliente ? `<div class="ps-capa"><div class="ps-capa-cli">Proposta para <b>${esc(s.cliente)}</b></div>${s.linha2 ? `<div class="ps-capa-l2">${esc(s.linha2)}</div>` : ''}</div>` : ''}`,
    investimento: s => {
      const cards = s.cards || [], n = cards.length || 1, w = larguraCard(n, n === 1 ? 360 : 300);
      const claro = s.fundo === 'claro';
      return `${img(A + (claro ? 'fundo-claro.jpg' : 'fundo-escuro.jpg'))}${claro ? '' : '<svg class="ps-seta" viewBox="0 0 80 64"><path d="M22 0h36v28h22L40 64 0 28h22z" fill="#d2b5f7"/></svg>'}
        <h2 class="ps-tit ${claro ? '' : 'lime'}" style="top:118px">${esc(s.titulo)}</h2>
        <div class="ps-cards ${claro ? 'claro' : ''}" style="top:${s.obs ? 290 : 310}px">${cards.map(c => `<div class="ps-col" style="width:${w}px">
          <div class="ps-card ${n > 5 ? 'peq' : ''}"><div class="ps-aba"><b>${esc(c.topo)}</b>${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</div>
            <div class="ps-preco">${esc(c.preco)}</div><div class="ps-taxa"><b>${esc(c.taxa_label)}</b><br>${esc(c.taxa)}</div></div>
          ${c.rodape ? `<div class="ps-rodape">${esc(c.rodape)}</div>` : ''}</div>`).join('')}</div>
        ${s.obs ? `<div class="ps-obs ${claro ? '' : 'claro'}">${rico(s.obs)}</div>` : ''}`;
    },
    condicao: s => {
      const cards = s.cards || [], n = cards.length || 1, w = larguraCard(n, 360);
      return `${img(A + 'fundo-claro.jpg')}<h2 class="ps-tit" style="top:118px">${esc(s.titulo)}</h2>
        <div class="ps-cards" style="top:262px">${cards.map(c => `<div class="ps-col" style="width:${w}px">
          <div class="ps-card cond"><div class="ps-aba"><b>${esc(c.topo)}</b></div>
            ${c.de ? `<div class="ps-de"><small>De:</small><s>${esc(c.de)}</s></div>` : ''}
            <div class="ps-por"><small>Por:</small><b>${esc(c.por)}</b></div>
            <div class="ps-taxa"><b>${esc(c.taxa_label)}</b><br>${esc(c.taxa)}</div>
            ${c.obs ? `<div class="ps-card-obs">${esc(c.obs)}</div>` : ''}</div></div>`).join('')}</div>
        ${s.obs ? `<div class="ps-obs">${rico(s.obs)}</div>` : ''}`;
    },
    adicionais: s => {
      const itens = s.itens || [], n = itens.length || 1, w = larguraCard(n, 320, 1340, 30);
      return `${img(A + 'fundo-escuro.jpg')}<h2 class="ps-tit lime" style="top:92px;font-size:44px">${esc(s.titulo)}</h2>
        <div class="ps-cards ps-adic" style="top:232px;gap:30px">${itens.map(i => `<div class="ps-adc" style="width:${w}px">
          <div class="ps-ico">${i.icone ? img(A + 'icone-' + i.icone + '.png', '') : ''}</div>
          <div class="ps-pilula">${esc(i.nome)}</div>
          <div class="ps-adc-v"><span>Adicional de</span><b>${esc(i.valor)}</b><span>${esc(i.unidade)}</span>${i.obs ? `<small>${esc(i.obs)}</small>` : ''}</div>
        </div>`).join('')}</div>`;
    },
    contato: s => {
      const foto = s.foto === 'arthur' ? A + 'foto-arthur.jpg' : s.foto;
      return `${img(A + 'fundo-contato.jpg')}
        <div class="ps-ct"><div class="ps-ct-tag">ENTRE EM CONTATO</div>
          <div class="ps-ct-pessoa">${foto ? img(foto, 'ps-ct-foto') : `<div class="ps-ct-foto ini">${esc(iniciais(s.nome))}</div>`}
            <div><b>${esc(s.nome || 'Seu nome')}</b><span>${esc(s.cargo)}</span>
              ${s.telefone ? `<span class="tel"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>${esc(s.telefone)}</span>` : ''}</div></div></div>
        <div class="ps-ct-frase">${rico(s.frase)}</div><div class="ps-ct-pill">Te levamos além.</div>`;
    },
    texto: s => `${img(A + (s.fundo === 'claro' ? 'fundo-claro.jpg' : 'fundo-escuro.jpg'))}
      <div class="ps-txt ${s.fundo === 'claro' ? '' : 'escuro'}">${s.titulo ? `<h2>${esc(s.titulo)}</h2>` : ''}<div>${rico(s.texto)}</div></div>`,
    imagem: s => `${s.ajuste === 'cobrir' && s.src ? '' : img(A + (s.fundo === 'claro' ? 'fundo-claro.jpg' : 'fundo-escuro.jpg'))}
      <div class="ps-img ${s.ajuste === 'cobrir' ? 'cobrir' : ''} ${s.titulo && s.ajuste !== 'cobrir' ? 'com-tit' : ''}">
        ${s.titulo && s.ajuste !== 'cobrir' ? `<h2 class="${s.fundo === 'claro' ? '' : 'lime'}">${esc(s.titulo)}</h2>` : ''}
        ${s.src ? img(s.src, 'ps-foto') : `<div class="ps-vazio">Escolha uma imagem</div>`}</div>`,
  };

  // HTML de um slide em tamanho real (1440 × 810)
  const slide = s => `<div class="ps-slide">${(DESENHO[s.tipo] || DESENHO.texto)(s)}</div>`;

  // moldura que reduz o slide para caber na largura disponível
  function moldura(s, extra = '') { return `<div class="ps-frame" ${extra}>${slide(s)}</div>`; }
  const ro = new ResizeObserver(es => es.forEach(e => e.target.style.setProperty('--k', e.contentRect.width / W)));
  function ajustar(root = document) { $$('.ps-frame', root).forEach(f => { if (!f.dataset.obs) { f.dataset.obs = 1; ro.observe(f); } }); }

  return { W, H, FIXOS, GRUPOS_FIXOS, TIPOS, ICONES, MODELOS, NOVO, novoSlide, modelo, nome, slide, moldura, ajustar, A };
})();

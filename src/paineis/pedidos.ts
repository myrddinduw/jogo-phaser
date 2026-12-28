/**
 * Os pedidos de painel (ideia 13): cada área do Banco Aurora faz uma pergunta e quem joga monta o painel
 * (medida, dimensão, gráfico e, quando couber, ordenação, eixo no zero e contagem ao lado). Cada pedido traz a
 * escolha recomendada e um exemplo negativo contrastado (`armadilha`) com a regra que ele ensina.
 * A ordem das medidas e dimensões não entrega a resposta: a recomendada nem sempre vem primeiro.
 */
import type { Escolha, Pedido, TipoGrafico } from './tipos';

export const GRAFICOS: TipoGrafico[] = ['barras', 'linhas', 'pizza', 'dispersao', 'tabela', 'cartao'];

export const ROTULO_GRAFICO: Record<TipoGrafico, string> = {
  barras: 'Barras', linhas: 'Linhas', pizza: 'Pizza', dispersao: 'Dispersão', tabela: 'Tabela', cartao: 'Cartão de número',
  'dois-eixos': 'Colunas e linha com dois eixos',
};

const e = (x: Partial<Escolha> & Pick<Escolha, 'medida' | 'dimensao' | 'grafico'>): Escolha =>
  ({ ordenacao: 'natural', eixoZero: true, mostrarContagem: false, ...x });

export const PEDIDOS: readonly Pedido[] = [
  {
    id: 'segmentos', numero: 1, area: 'Marketing', titulo: 'Clientes por segmento',
    pergunta: 'Quantos clientes o banco tem em cada segmento? A reunião é de comparação: qual segmento é o maior e por quanto.',
    medidas: [
      { id: 'soma-renda', rotulo: 'Soma da renda mensal', tipo: 'soma', unidade: 'reais', nota: 'A soma da renda mede dinheiro, não quantas pessoas.' },
      { id: 'contagem', rotulo: 'Contagem de clientes (cada CPF uma vez)', tipo: 'contagem', unidade: 'qtd' },
      { id: 'media-renda', rotulo: 'Média da renda mensal', tipo: 'media', unidade: 'reais', nota: 'A média descreve o cliente típico, não quantos são.' },
    ],
    dimensoes: [
      { id: 'segmento-cadastro', rotulo: 'Segmento como está no cadastro', natureza: 'categoria', suja: true },
      { id: 'segmento', rotulo: 'Segmento padronizado', natureza: 'categoria' },
    ],
    graficos: GRAFICOS,
    respondem: { medidas: ['contagem'], dimensoes: ['segmento'] },
    recomendado: e({ medida: 'contagem', dimensao: 'segmento', grafico: 'barras', ordenacao: 'valor-desc' }),
    porQueGrafico: 'Barras comparam categorias pelo comprimento; com três segmentos a pizza até se lê, mas o olho compara comprimentos melhor que ângulos.',
    explicacao: [
      'Contagem de clientes por segmento padronizado, em barras do maior para o menor: o varejo aparece primeiro e a diferença para o private fica visível no comprimento.',
      'Cada CPF conta uma vez: o cadastro tem 6 clientes duplicados, com o mesmo CPF e o mesmo nome.',
    ],
    armadilha: { escolha: e({ medida: 'contagem', dimensao: 'segmento-cadastro', grafico: 'pizza', ordenacao: 'valor-desc' }), regra: 'rotulos-sujos' },
  },
  {
    id: 'mensal', numero: 2, area: 'Canais digitais', titulo: 'Movimento mês a mês',
    pergunta: 'Como o valor movimentado nas transações mudou mês a mês em 2024? A diretoria quer ver a tendência do ano.',
    medidas: [
      { id: 'contagem', rotulo: 'Contagem de transações', tipo: 'contagem', unidade: 'qtd', nota: 'A contagem diz quantas transações, não quanto dinheiro passou.' },
      { id: 'soma-valor', rotulo: 'Soma do valor das transações', tipo: 'soma', unidade: 'reais' },
      { id: 'media-valor', rotulo: 'Média do valor por transação', tipo: 'media', unidade: 'reais', nota: 'A média mostra o tamanho da transação típica, não o total movimentado.' },
    ],
    dimensoes: [
      { id: 'canal', rotulo: 'Canal', natureza: 'categoria', nota: 'A pergunta é sobre o tempo: quebrar por canal some com os meses.' },
      { id: 'mes', rotulo: 'Mês de 2024', natureza: 'tempo' },
    ],
    graficos: GRAFICOS,
    respondem: { medidas: ['soma-valor'], dimensoes: ['mes'] },
    recomendado: e({ medida: 'soma-valor', dimensao: 'mes', grafico: 'linhas' }),
    porQueGrafico: 'Linhas mostram a forma da série ao longo do tempo, que é a tendência pedida; colunas também servem para comparar um mês com outro.',
    explicacao: [
      'Soma do valor por mês, em linha e na ordem do calendário: a linha liga um mês ao seguinte, e essa ligação existe de verdade.',
      'O ano oscila entre perto de R$ 1,0 milhão e R$ 1,4 milhão por mês, sem subida contínua.',
    ],
    armadilha: { escolha: e({ medida: 'soma-valor', dimensao: 'mes', grafico: 'pizza' }), regra: 'pizza-muitas-fatias' },
  },
  {
    id: 'canais-taxa', numero: 3, area: 'Produtos', titulo: 'Aceite por canal',
    pergunta: 'Qual canal de oferta tem a maior taxa de aceite, e quão maior ela é do que a dos outros?',
    medidas: [
      { id: 'aceites', rotulo: 'Contagem de aceites', tipo: 'contagem', unidade: 'qtd', nota: 'O canal com mais ofertas junta mais aceites mesmo com taxa menor.' },
      { id: 'taxa', rotulo: 'Taxa de aceite (aceites ÷ ofertas)', tipo: 'taxa', unidade: 'pct' },
    ],
    dimensoes: [
      { id: 'segmento', rotulo: 'Segmento', natureza: 'categoria', nota: 'A pergunta é sobre o canal de oferta.' },
      { id: 'canal', rotulo: 'Canal de oferta', natureza: 'categoria' },
    ],
    graficos: GRAFICOS,
    respondem: { medidas: ['taxa'], dimensoes: ['canal'] },
    recomendado: e({ medida: 'taxa', dimensao: 'canal', grafico: 'barras', ordenacao: 'valor-desc', mostrarContagem: true }),
    porQueGrafico: 'Barras com o eixo no zero mostram quão maior é uma taxa do que a outra pelo comprimento.',
    explicacao: [
      'Taxa de aceite por canal, em barras do maior para o menor, com o eixo no zero e o número de ofertas ao lado.',
      'O sms lidera com 11,9%, contra 7,4% do email: 1,6 vez, e não as quase 10 vezes que um eixo cortado sugere.',
    ],
    armadilha: { escolha: e({ medida: 'taxa', dimensao: 'canal', grafico: 'barras', ordenacao: 'valor-desc', eixoZero: false, mostrarContagem: true }), regra: 'eixo-cortado' },
  },
  {
    id: 'taxa-geral', numero: 4, area: 'Diretoria comercial', titulo: 'Taxa de aceite do ano',
    pergunta: 'Qual foi a taxa de aceite das 8 campanhas juntas? É um número só, no topo do painel.',
    medidas: [
      { id: 'soma-taxas', rotulo: 'Soma das taxas das campanhas', tipo: 'soma-taxas', unidade: 'pct' },
      { id: 'taxa', rotulo: 'Taxa geral (todos os aceites ÷ todas as ofertas)', tipo: 'taxa', unidade: 'pct' },
      { id: 'media-taxas', rotulo: 'Média simples das taxas das campanhas', tipo: 'media-taxas', unidade: 'pct' },
    ],
    dimensoes: [
      { id: 'campanha', rotulo: 'Campanha', natureza: 'categoria', nota: 'A pergunta pede um número só, para todas as campanhas juntas.' },
      { id: 'nenhuma', rotulo: 'Nenhuma (o total)', natureza: 'nenhuma' },
    ],
    graficos: GRAFICOS,
    respondem: { medidas: ['taxa'], dimensoes: ['nenhuma'] },
    recomendado: e({ medida: 'taxa', dimensao: 'nenhuma', grafico: 'cartao', mostrarContagem: true }),
    porQueGrafico: 'Um número só pede o cartão de número, com a base logo abaixo.',
    explicacao: [
      'Cartão com a taxa geral: 116 aceites em 1.197 ofertas, 9,7%. A conta junta tudo antes de dividir.',
      'A média simples das 8 taxas daria 14,8%, puxada pelo Consórcio Auto, que teve 6 aceites em só 12 ofertas.',
    ],
    armadilha: { escolha: e({ medida: 'soma-taxas', dimensao: 'nenhuma', grafico: 'cartao', mostrarContagem: true }), regra: 'soma-de-taxas' },
  },
  {
    id: 'saldo', numero: 5, area: 'Tesouraria', titulo: 'Saldo médio por situação da conta',
    pergunta: 'Qual o saldo médio das contas em cada situação: ativa, bloqueada e encerrada?',
    medidas: [
      { id: 'soma-saldo', rotulo: 'Soma do saldo', tipo: 'soma', unidade: 'reais', nota: 'A soma cresce com o número de contas: a situação com mais contas ganha sempre.' },
      { id: 'contagem', rotulo: 'Contagem de contas', tipo: 'contagem', unidade: 'qtd', nota: 'A contagem diz quantas contas, não o saldo delas.' },
      { id: 'media-saldo', rotulo: 'Média do saldo', tipo: 'media', unidade: 'reais' },
    ],
    dimensoes: [
      { id: 'status', rotulo: 'Situação da conta', natureza: 'categoria' },
      { id: 'tipo', rotulo: 'Tipo de conta', natureza: 'categoria', nota: 'A pergunta é sobre a situação da conta, não o tipo.' },
    ],
    graficos: GRAFICOS,
    respondem: { medidas: ['media-saldo'], dimensoes: ['status'] },
    recomendado: e({ medida: 'media-saldo', dimensao: 'status', grafico: 'barras', ordenacao: 'valor-desc', mostrarContagem: true }),
    porQueGrafico: 'Barras comparam as médias das três situações; a contagem ao lado diz quanto confiar em cada barra.',
    explicacao: [
      'Média do saldo por situação, com a contagem ao lado: as contas bloqueadas parecem ter o maior saldo médio, mas são só 13.',
      'Com tão poucas contas, uma ou duas de saldo alto mudam a média. A barra mostra o valor; a contagem mostra quanto ele pesa.',
    ],
    armadilha: { escolha: e({ medida: 'media-saldo', dimensao: 'status', grafico: 'barras', ordenacao: 'valor-desc' }), regra: 'media-sem-contagem' },
  },
  {
    id: 'renda-limite', numero: 6, area: 'Cartões', titulo: 'Renda e limite do cartão',
    pergunta: 'Clientes com renda maior recebem limite maior? Quero ver a relação, cartão a cartão.',
    medidas: [
      { id: 'media-limite', rotulo: 'Média do limite', tipo: 'media', unidade: 'reais', nota: 'Uma medida só não mostra a relação entre duas: falta a renda.' },
      { id: 'par', rotulo: 'Renda mensal e limite (dois números por cartão)', tipo: 'par', unidade: 'reais', eixos: { x: 'Renda mensal', y: 'Limite do cartão' } },
    ],
    dimensoes: [
      { id: 'segmento', rotulo: 'Segmento do cliente', natureza: 'categoria', nota: 'Três médias escondem o que acontece cartão a cartão.' },
      { id: 'nenhuma', rotulo: 'Nenhuma (o total)', natureza: 'nenhuma', nota: 'Um total só não mostra relação nenhuma.' },
      { id: 'cartao', rotulo: 'Cada cartão (com renda informada)', natureza: 'individuo' },
    ],
    graficos: GRAFICOS,
    respondem: { medidas: ['par'], dimensoes: ['cartao'] },
    recomendado: e({ medida: 'par', dimensao: 'cartao', grafico: 'dispersao' }),
    porQueGrafico: 'A dispersão põe a renda no eixo x e o limite no eixo y: cada cartão vira um ponto, e a nuvem mostra se as duas sobem juntas.',
    explicacao: [
      'Dispersão com um ponto por cartão: renda no x, limite no y.',
      'A nuvem não sobe para a direita: no Banco Aurora o limite não acompanha a renda. É dado sintético, mas a leitura é a mesma num banco real.',
    ],
    armadilha: { escolha: e({ medida: 'media-limite', dimensao: 'segmento', grafico: 'barras', ordenacao: 'valor-desc', mostrarContagem: true }), regra: 'medida-fora' },
  },
  {
    id: 'custo-aceites', numero: 7, area: 'Marketing', titulo: 'Custo e aceites das campanhas',
    pergunta: 'As campanhas que custaram mais trouxeram mais aceites?',
    medidas: [
      { id: 'custo', rotulo: 'Custo da campanha', tipo: 'soma', unidade: 'reais', nota: 'O custo sozinho não diz nada sobre os aceites.' },
      { id: 'aceites', rotulo: 'Contagem de aceites', tipo: 'contagem', unidade: 'qtd', nota: 'Os aceites sozinhos não dizem nada sobre o custo.' },
      { id: 'par', rotulo: 'Custo e aceites (dois números por campanha)', tipo: 'par', unidade: 'reais', eixos: { x: 'Custo da campanha', y: 'Aceites', unidadeX: 'reais', unidadeY: 'qtd' } },
    ],
    dimensoes: [{ id: 'campanha', rotulo: 'Campanha', natureza: 'categoria' }],
    graficos: [...GRAFICOS, 'dois-eixos'],
    respondem: { medidas: ['par'], dimensoes: ['campanha'] },
    recomendado: e({ medida: 'par', dimensao: 'campanha', grafico: 'dispersao' }),
    porQueGrafico: 'A dispersão põe o custo no x e os aceites no y, cada um no próprio eixo e começando no zero; a tabela com as duas colunas também responde.',
    explicacao: [
      'Dispersão com uma campanha por ponto: custo no x, aceites no y.',
      'A campanha mais cara, o Cartão Aurora Mais, teve 12 aceites; a Portabilidade de Salário, a mais barata, teve 20. Custo maior não trouxe mais aceites.',
    ],
    armadilha: { escolha: e({ medida: 'par', dimensao: 'campanha', grafico: 'dois-eixos', ordenacao: 'valor-desc', eixoZero: false }), regra: 'dois-eixos' },
  },
  {
    id: 'categorias', numero: 8, area: 'Cartões', titulo: 'Gasto no crédito por categoria',
    pergunta: 'Em que tipo de estabelecimento os clientes mais gastam no crédito?',
    medidas: [
      { id: 'media-valor', rotulo: 'Valor médio por compra (ticket médio)', tipo: 'media', unidade: 'reais', nota: 'Ticket alto com poucas compras não é onde mais se gasta.' },
      { id: 'contagem', rotulo: 'Contagem de compras', tipo: 'contagem', unidade: 'qtd', nota: 'Restaurante tem mais compras, mas de valor baixo: mais compras não é mais gasto.' },
      { id: 'soma-valor', rotulo: 'Soma do valor das compras aprovadas', tipo: 'soma', unidade: 'reais' },
    ],
    dimensoes: [
      { id: 'mes', rotulo: 'Mês de 2024', natureza: 'tempo', nota: 'A pergunta é sobre o tipo de estabelecimento, não o mês.' },
      { id: 'categoria', rotulo: 'Categoria do estabelecimento', natureza: 'categoria' },
    ],
    graficos: GRAFICOS,
    respondem: { medidas: ['soma-valor'], dimensoes: ['categoria'] },
    recomendado: e({ medida: 'soma-valor', dimensao: 'categoria', grafico: 'barras', ordenacao: 'valor-desc' }),
    porQueGrafico: 'Barras ordenadas do maior para o menor respondem "onde mais" de cara: a primeira barra é a resposta.',
    explicacao: [
      'Soma das compras aprovadas por categoria, em barras do maior para o menor: eletrônicos e viagem concentram a maior parte do gasto.',
      'Compras sem estabelecimento cadastrado ficam numa barra própria, "(sem categoria)", em vez de sumir.',
    ],
    armadilha: { escolha: e({ medida: 'soma-valor', dimensao: 'categoria', grafico: 'linhas' }), regra: 'linha-sem-ordem' },
  },
];

export function pedidoPorId(id: string): Pedido | undefined {
  return PEDIDOS.find((p) => p.id === id);
}

/** Ponto de partida de cada pedido: a primeira medida e dimensão da lista, em tabela (você monta o resto). */
export function escolhaInicial(p: Pedido): Escolha {
  return { medida: p.medidas[0].id, dimensao: p.dimensoes[0].id, grafico: 'tabela', ordenacao: 'natural', eixoZero: true, mostrarContagem: false };
}

/** Fontes conferidas, mostradas no pé da tela. */
export const FONTE_POWER_BI = {
  nome: 'Visão geral das visualizações no Power BI (Microsoft Learn)',
  url: 'https://learn.microsoft.com/pt-br/power-bi/visuals/power-bi-visualization-types-for-reports-and-q-and-a',
  conferida: '28/12/2026',
  resumo: 'pizza e rosca mostram partes de um todo e servem para poucas categorias; linhas mostram a tendência ao longo do tempo; barras e colunas comparam categorias; a dispersão cruza dois valores numéricos; o cartão destaca uma métrica-chave; o gráfico de combinação pode ter um ou dois eixos Y.',
};

export interface District {
  numero: number;
  nome: string;
  tema: string;
  /** Área do Banco Aurora em que os casos do distrito acontecem. */
  area: string;
  /** Título curto do caso-chefe do distrito. */
  chefe: string;
  x: number;
  y: number;
}

/**
 * Os 13 distritos do roteiro (spec, "Roteiro aprofundado (emenda 20/12)"), dispostos num caminho pela cidade
 * (mapa 960x540). O chefe dos dois saques fica no D2 porque precisa de GROUP BY/HAVING.
 */
export const DISTRICTS: District[] = [
  { numero: 1, nome: 'Agência Central', tema: 'SELECT, filtros, ordenação e NULL · atendimento e cadastro',
    area: 'Atendimento e cadastro', chefe: 'O cadastro fantasma', x: 110, y: 450 },
  { numero: 2, nome: 'Tesouraria', tema: 'Agregações, GROUP BY, HAVING, CASE · marketing e produtos',
    area: 'Marketing e produtos', chefe: 'Dois saques no mesmo dia em cidades diferentes', x: 260, y: 420 },
  { numero: 3, nome: 'Câmara de Compensação', tema: 'JOINs e chaves · transações e cartões',
    area: 'Transações e cartões', chefe: 'Conciliação de duas fontes que não batem', x: 410, y: 455 },
  { numero: 4, nome: 'Arquivo Morto', tema: 'Datas, textos e qualidade de dados · cobrança',
    area: 'Cobrança', chefe: 'Fila de cobrança priorizada', x: 560, y: 420 },
  { numero: 5, nome: 'Subsolo', tema: 'Subconsultas e CTEs · fraude',
    area: 'Fraude', chefe: 'Rede de contas laranja', x: 710, y: 450 },
  { numero: 6, nome: 'Torre de Risco', tema: 'Funções de janela, coortes e safras · crédito e risco',
    area: 'Crédito e risco', chefe: 'Qual safra piorou e desde quando', x: 850, y: 330 },
  { numero: 7, nome: 'Sala de Máquinas', tema: 'Desempenho, índices e modelagem · engenharia de dados',
    area: 'Engenharia de dados', chefe: 'Redesenhar a tabela de transações para o painel diário', x: 700, y: 270 },
  { numero: 8, nome: 'Laboratório Python', tema: 'Lógica de programação em Python',
    area: 'Concessão de crédito', chefe: 'Motor de regras de aprovação em Python', x: 550, y: 300 },
  { numero: 9, nome: 'Mesa de Análise', tema: 'pandas e NumPy',
    area: 'Análise de dados', chefe: 'Analisar o próprio registro de estudo', x: 400, y: 265 },
  { numero: 10, nome: 'Observatório', tema: 'Estatística, testes de hipótese e A/B',
    area: 'Marketing de cartões', chefe: 'O A/B da campanha de cartão que "deu certo"', x: 250, y: 300 },
  { numero: 11, nome: 'Galeria', tema: 'Visualização e comunicação',
    area: 'Diretoria', chefe: 'Uma página de resultado para a diretoria', x: 110, y: 200 },
  { numero: 12, nome: 'Central de Modelos', tema: 'Machine learning: score de crédito, fraude, churn',
    area: 'Modelagem de crédito', chefe: 'Score de crédito com relatório de validação', x: 300, y: 150 },
  { numero: 13, nome: 'Conselho', tema: 'Portfólio, Git, produção e regulação',
    area: 'Regulação e compliance', chefe: 'Projeto de portfólio publicado no GitHub', x: 540, y: 120 },
];

/** Prédio especial do mapa, sem número de distrito: sempre aberto. */
export interface Predio { id: string; nome: string; tema: string; href: string; x: number; y: number }

/** Centro de Seleção (Trilha de Seleção): leva às três salas de preparação para processos seletivos. */
export const CENTRO_SELECAO: Predio = {
  id: 'selecao', nome: 'Centro de Seleção', tema: 'Testes de raciocínio, estudos de caso e entrevista',
  href: '#/selecao', x: 830, y: 150,
};

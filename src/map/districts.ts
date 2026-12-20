export interface District { numero: number; nome: string; tema: string; x: number; y: number }

/** Os 13 distritos do roteiro (spec, seção 5.1), dispostos num caminho pela cidade (mapa 960x540). */
export const DISTRICTS: District[] = [
  { numero: 1, nome: 'Agência Central', tema: 'SELECT, filtros, ordenação e NULL · atendimento e cadastro', x: 110, y: 450 },
  { numero: 2, nome: 'Tesouraria', tema: 'Agregações, GROUP BY, HAVING, CASE · marketing e produtos', x: 260, y: 420 },
  { numero: 3, nome: 'Câmara de Compensação', tema: 'JOINs e chaves · transações e cartões', x: 410, y: 455 },
  { numero: 4, nome: 'Arquivo Morto', tema: 'Datas, textos e qualidade de dados · cobrança', x: 560, y: 420 },
  { numero: 5, nome: 'Subsolo', tema: 'Subconsultas e CTEs · fraude', x: 710, y: 450 },
  { numero: 6, nome: 'Torre de Risco', tema: 'Funções de janela, coortes e safras · crédito e risco', x: 850, y: 330 },
  { numero: 7, nome: 'Sala de Máquinas', tema: 'Desempenho, índices e modelagem · engenharia de dados', x: 700, y: 270 },
  { numero: 8, nome: 'Laboratório Python', tema: 'Lógica de programação em Python', x: 550, y: 300 },
  { numero: 9, nome: 'Mesa de Análise', tema: 'pandas e NumPy', x: 400, y: 265 },
  { numero: 10, nome: 'Observatório', tema: 'Estatística, testes de hipótese e A/B', x: 250, y: 300 },
  { numero: 11, nome: 'Galeria', tema: 'Visualização e comunicação', x: 110, y: 200 },
  { numero: 12, nome: 'Central de Modelos', tema: 'Machine learning: score de crédito, fraude, churn', x: 300, y: 150 },
  { numero: 13, nome: 'Conselho', tema: 'Portfólio, Git, produção e regulação', x: 540, y: 120 },
];

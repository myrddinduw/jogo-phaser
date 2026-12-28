/**
 * Glossário do Manual: palavras do dia a dia de dados num banco, em verbetes curtos (até duas frases), sem citar
 * norma e sem algarismo na definição (tests/os/glossario.test.ts). Ordem: do dado que chega ao chamado que se fecha.
 */
export interface Verbete { termo: string; definicao: string }

export const GLOSSARIO: readonly Verbete[] = [
  { termo: 'D-1', definicao: 'O dado de ontem: a carga de hoje traz o movimento do dia anterior. Por isso o painel da manhã nunca mostra o dia corrente.' },
  { termo: 'Lote', definicao: 'Um pedaço da carga processado de uma vez, em geral de madrugada. Quando um lote falha, só aquele pedaço fica faltando.' },
  { termo: 'Job', definicao: 'Uma tarefa agendada que move ou transforma dados, como levar a camada bruta para a tratada. Cada execução deixa registro na tabela de controle.' },
  { termo: 'Reprocessar', definicao: 'Rodar de novo a carga de um dia ou lote que falhou, a partir da fonte. É o caminho certo, em vez de preencher o buraco com média.' },
  { termo: 'Partição', definicao: 'A divisão de uma tabela grande por uma coluna, quase sempre a data da carga. Filtrar pela partição faz a consulta ler só o pedaço que importa.' },
  { termo: 'Granularidade', definicao: 'O que cada linha da tabela representa: uma transação, um cliente por dia, um mês por segmento. Juntar tabelas de granularidades diferentes pode multiplicar valores.' },
  { termo: 'Data-base (foto do mês)', definicao: 'A data a que o número se refere, congelada no fechamento. A foto de outubro não muda depois, mesmo que o cadastro de hoje mude.' },
  { termo: 'Safra', definicao: 'O grupo de contratos que começaram no mesmo mês. Comparar safras na mesma idade mostra se a concessão melhorou ou piorou.' },
  { termo: 'Over90', definicao: 'Contrato com parcela em atraso há mais de noventa dias. É a medida mais comum de inadimplência séria.' },
  { termo: 'Roll rate', definicao: 'A fatia dos contratos que passa de uma faixa de atraso para a seguinte de um mês para o outro. Mostra para onde a carteira está rolando.' },
  { termo: 'Dono do dado', definicao: 'A área responsável por uma tabela: define o que cada coluna significa e aprova quem pode ler. Dúvida de definição vai para ela.' },
  { termo: 'Quarentena', definicao: 'Lugar separado para as linhas que falham numa regra de qualidade. Elas não são apagadas nem consertadas por conta própria: a área dona é avisada.' },
  { termo: 'Homologação e produção', definicao: 'Homologação é o ambiente de teste, com dados de mentira ou mascarados. Produção é o ambiente de verdade, onde os relatórios e os clientes dependem do dado.' },
  { termo: 'Mudança com plano de volta (rollback)', definicao: 'Toda alteração em produção sai com teste, janela combinada e um jeito de desfazer. Se algo der errado, volta-se ao estado anterior.' },
  { termo: 'Chamado', definicao: 'O pedido registrado de uma área, com número, prioridade e histórico. O trabalho começa e termina nele, e a resposta fica escrita.' },
  { termo: 'SLA', definicao: 'O prazo combinado para atender um tipo de chamado, conforme a prioridade. Ajuda a decidir o que atender primeiro.' },
];

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Busca no termo e na definição, sem acento e sem caixa. Termo vazio devolve todos. */
export function buscarVerbetes(termo: string, verbetes: readonly Verbete[] = GLOSSARIO): Verbete[] {
  const t = normal(termo);
  if (!t) return [...verbetes];
  return verbetes.filter((v) => normal(v.termo).includes(t) || normal(v.definicao).includes(t));
}

import type { Case } from '../../content/schema';
import { consultasDasEtapas } from '../../ui/etapas';

/** Tabelas do Banco Aurora pelo andar (distrito) em que aparecem pela primeira vez. */
export const TABELAS_POR_ANDAR: Record<number, string[]> = {
  1: ['agencias', 'clientes', 'contas', 'cartoes', 'transacoes'],
  2: ['campanhas', 'ofertas'],
  3: ['estabelecimentos', 'cartoes_transacoes', 'liquidacoes'],
  4: ['tratada_clientes_contato', 'analitica_clientes_segmento', 'bruta_pix_carga', 'analitica_pix_diario', 'controle_cargas',
    'bruta_recebimentos', 'bruta_razao_cartoes', 'tratada_parcelas', 'tratada_estornos'],
};

/** Andar da tabela; tabela desconhecida fica no andar 1 (nunca trancada). */
export function andarDaTabela(t: string): number {
  for (const [andar, tabelas] of Object.entries(TABELAS_POR_ANDAR)) if (tabelas.includes(t)) return Number(andar);
  return 1;
}

/** Nome do grupo de tabelas nos Arquivos: o andar 4 (tabelas das missões) é o Portal de Dados. */
export function rotuloDoAndar(n: number): string {
  return n === 4 ? 'Portal de Dados' : `Andar ${n}`;
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Consultas de um caso: oficial, das etapas SQL, a de prever-saída e a errada (achar-erro). */
function consultasDoCaso(c: Case): string[] {
  return [c.consultaOficial, ...consultasDasEtapas(c), c.consulta, c.consultaErrada]
    .filter((s): s is string => typeof s === 'string');
}

/** Quantos casos citam a tabela como palavra inteira (`cartoes` não conta `cartoes_transacoes`). */
export function casosQueCitam(tabela: string, cases: Case[]): number {
  const re = new RegExp(`(?<![\\w])${escapar(tabela)}(?![\\w])`, 'i');
  return cases.filter((c) => consultasDoCaso(c).some((sql) => re.test(sql))).length;
}

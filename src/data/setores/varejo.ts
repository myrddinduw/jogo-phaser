import type { Table } from '../aurora';
import { sorteios, tabela } from './util';

export const VAR_LOJAS: [number, string, string][] = [[1, 'Shopping Norte', 'Recife'], [2, 'Centro', 'Recife'], [3, 'Boa Viagem', 'Recife'],
  [4, 'Olinda', 'Olinda'], [5, 'Jaboatão', 'Jaboatão'], [6, 'Caruaru', 'Caruaru']];
export const VAR_MESES = ['2024-04', '2024-05', '2024-06', '2024-07', '2024-08', '2024-09'];
const CATEGORIAS: [string, number, number][] = [['maquiagem', 30, 120], ['cabelo', 25, 90], ['perfumaria', 120, 320], ['skincare', 40, 150]];

/**
 * Cosméticos Lumiara (fictícia): vendas de 6 lojas de abril a setembro de 2024.
 * Padrão plantado: na loja Shopping Norte a perfumaria quase some em agosto e setembro (ruptura de estoque).
 */
export function gerarVarejo(seed: number): Table[] {
  const { int, money } = sorteios(seed * 101 + 5);
  const lojas = tabela('var_lojas', ['id INTEGER', 'nome VARCHAR', 'cidade VARCHAR']);
  lojas.rows = VAR_LOJAS.map((l) => [...l]);
  const vendas = tabela('var_vendas', ['id INTEGER', 'loja_id INTEGER', 'mes VARCHAR', 'categoria VARCHAR', 'valor DECIMAL(12,2)']);
  for (const mes of VAR_MESES) for (const [loja] of VAR_LOJAS) for (const [cat, min, max] of CATEGORIAS) {
    const ruptura = loja === 1 && cat === 'perfumaria' && mes >= '2024-08';
    const n = ruptura ? int(0, 2) : int(8, 12);
    for (let k = 0; k < n; k++) vendas.rows.push([vendas.rows.length + 1, loja, mes, cat, money(min, max)]);
  }
  return [lojas, vendas];
}

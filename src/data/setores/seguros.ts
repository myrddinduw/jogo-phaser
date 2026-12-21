import type { Table } from '../aurora';
import { sorteios, tabela } from './util';

/**
 * Seguradora Abrigo Certo (fictícia): apólices e sinistros de 2024.
 * Padrão plantado: algumas apólices de auto com 3 a 5 sinistros no ano; nenhuma outra passa de 2.
 */
export function gerarSeguros(seed: number): Table[] {
  const { int, pick, chance, money, date, rnd } = sorteios(seed * 101 + 3);
  const apolices = tabela('seg_apolices', ['id INTEGER', 'tipo VARCHAR', 'uf VARCHAR', 'premio_anual DECIMAL(12,2)']);
  const sinistros = tabela('seg_sinistros', ['id INTEGER', 'apolice_id INTEGER', 'data_sinistro DATE', 'evento VARCHAR', 'valor DECIMAL(12,2)']);
  for (let id = 1; id <= 800; id++) {
    const tipo = pick(['auto', 'auto', 'auto', 'residencial', 'residencial', 'vida']);
    apolices.rows.push([id, tipo, pick(['SP', 'RJ', 'MG', 'PR', 'RS', 'BA']), money(600, 4000)]);
  }
  const eventos: Record<string, string[]> = { auto: ['colisao', 'roubo', 'vidros'], residencial: ['incendio', 'agua', 'roubo'], vida: ['morte', 'invalidez'] };
  const planted = new Set<number>();
  const nPlantadas = int(6, 10);
  while (planted.size < nPlantadas) {
    const id = int(1, 800);
    if (apolices.rows[id - 1][1] === 'auto') planted.add(id);
  }
  const brutos: [number, string, string, number][] = [];
  for (const a of apolices.rows) {
    const id = a[0] as number, tipo = a[1] as string;
    const n = planted.has(id) ? int(3, 5) : chance(0.35) ? (chance(0.25) ? 2 : 1) : 0;
    for (let k = 0; k < n; k++) brutos.push([id, date(2024, 1, 12), pick(eventos[tipo]), money(800, tipo === 'auto' ? 25000 : 60000)]);
  }
  brutos.sort((x, y) => x[1].localeCompare(y[1]) || x[0] - y[0] || rnd() - 0.5);
  sinistros.rows = brutos.map((b, i) => [i + 1, ...b]);
  return [apolices, sinistros];
}

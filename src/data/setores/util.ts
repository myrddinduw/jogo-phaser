import { mulberry32 } from '../rng';
import type { ColumnType, Table } from '../aurora';

/** Sorteios de uma base de setor (mesmo gerador do Aurora: mulberry32). */
export function sorteios(seed: number) {
  const rnd = mulberry32(seed);
  const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
  return {
    rnd, int,
    pick: <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)],
    chance: (p: number) => rnd() < p,
    money: (min: number, max: number) => Math.round((min + rnd() * (max - min)) * 100) / 100,
    date: (y: number, m0: number, m1: number) => `${y}-${String(int(m0, m1)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
  };
}

/** Atalho para declarar colunas: tabela('x', ['id INTEGER', 'nome VARCHAR']). */
export function tabela(name: string, cols: string[]): Table {
  return { name, columns: cols.map((c) => { const [n, ...t] = c.split(' '); return { name: n, type: t.join(' ') as ColumnType }; }), rows: [] };
}

import { generateAurora } from './aurora';

export interface TableSchema { name: string; columns: { name: string; type: string }[] }
let cached: TableSchema[] | null = null;
/** Esquema do Banco Aurora (igual em todas as sementes). */
export function auroraSchema(): TableSchema[] {
  cached ??= generateAurora(1).map((t) => ({ name: t.name, columns: t.columns }));
  return cached;
}

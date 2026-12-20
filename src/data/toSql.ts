import type { AuroraDb, Cell } from './aurora';

function literal(v: Cell): string {
  if (v === null) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return `'${v.replace(/'/g, "''")}'`;
}

/** Converte o banco em SQL (CREATE TABLE + INSERT em lotes de 500 linhas). */
export function auroraToSql(db: AuroraDb): string {
  const out: string[] = [];
  for (const t of db) {
    out.push(`CREATE TABLE ${t.name} (${t.columns.map((c) => `${c.name} ${c.type}`).join(', ')});`);
    for (let i = 0; i < t.rows.length; i += 500) {
      const values = t.rows.slice(i, i + 500).map((r) => `(${r.map(literal).join(', ')})`);
      out.push(`INSERT INTO ${t.name} VALUES ${values.join(', ')};`);
    }
  }
  return out.join('\n');
}

import { serializeRows, type MiniTabela } from '../../src/content/schema';
import type { NodeRunner } from './duckNode';

const lit = (v: string | number | null) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`);

/**
 * Cria as tabelas de exemplo (a `tabela` e, nos casos de JOIN, a `tabela_2`) como TEMP TABLE, roda a consulta e
 * devolve a saída no texto das opções. `linhas` troca as linhas da primeira tabela (para testar outra ordem física).
 * As tabelas são apagadas no fim, mesmo com erro.
 */
export async function rodarNasMinis(db: NodeRunner, tabelas: (MiniTabela | undefined)[], sql: string, linhas?: MiniTabela['linhas']): Promise<string> {
  const ts = tabelas.filter((t): t is MiniTabela => !!t);
  try {
    for (const [i, t] of ts.entries()) {
      const ls = i === 0 && linhas ? linhas : t.linhas;
      await db.exec(`CREATE OR REPLACE TEMP TABLE ${t.nome} (${t.colunas.join(', ')})`);
      if (ls.length) await db.exec(`INSERT INTO ${t.nome} VALUES ${ls.map((r) => `(${r.map(lit).join(', ')})`).join(', ')}`);
    }
    return serializeRows((await db.run(sql)).rows);
  } finally {
    for (const t of ts) await db.exec(`DROP TABLE IF EXISTS ${t.nome}`);
  }
}

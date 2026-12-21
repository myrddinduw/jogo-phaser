import { checkUserSql } from './guard';
import type { Exec, Prepare, QueryResult } from './types';

/** Erro de consulta já com texto para quem joga. */
export class QueryError extends Error {}

export function translateDuckError(msg: string): string {
  const first = msg.split('\n')[0];
  if (/Permission Error|disabled (by|through) configuration/i.test(first)) {
    return 'Aqui não dá para ler arquivos ou endereços de fora do Banco Aurora.';
  }
  if (/Parser Error/i.test(first)) return `Erro na consulta (sintaxe): ${first}`;
  if (/Catalog Error/i.test(first)) return `Erro na consulta (tabela ou coluna não existe): ${first}`;
  if (/Binder Error/i.test(first)) return `Erro na consulta (nome ou agrupamento inválido): ${first}`;
  return `Erro na consulta: ${first}`;
}

export const MSG_UMA_CONSULTA = 'Envie só uma consulta por vez.';

/**
 * Roda uma consulta de quem joga com segurança e devolve tudo como texto.
 * `prepare`: se dado, a instrução é preparada antes de rodar; o DuckDB recusa preparar mais de uma instrução, então
 * nada roda se a guarda deixar passar uma segunda (defesa em profundidade).
 */
export async function runSelect(exec: Exec, input: string, prepare?: Prepare): Promise<QueryResult> {
  const g = checkUserSql(input);
  if (!g.ok) throw new QueryError(g.erro);
  const sql = `CREATE OR REPLACE TEMP TABLE _r AS (${g.sql}\n)`;
  try {
    if (prepare) await prepare(sql);
    await exec(sql);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/multiple statements/i.test(msg)) throw new QueryError(MSG_UMA_CONSULTA);
    throw new QueryError(translateDuckError(msg));
  }
  try {
    const desc = await exec('SELECT column_name, column_type FROM (DESCRIBE _r)');
    const data = await exec('SELECT COLUMNS(*)::VARCHAR FROM _r');
    return {
      columns: desc.rows.map((r) => String(r[0])),
      types: desc.rows.map((r) => String(r[1])),
      rows: data.rows.map((r) => r.map((v) => (v === null || v === undefined ? null : String(v)))),
    };
  } finally {
    await exec('DROP TABLE IF EXISTS _r');
  }
}

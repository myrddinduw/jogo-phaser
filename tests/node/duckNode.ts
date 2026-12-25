import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateAurora, type Table } from '../../src/data/aurora';
import { mulberry32 } from '../../src/data/rng';
import { auroraToSql } from '../../src/data/toSql';
import { LOCKDOWN_SQL } from '../../src/engine/lockdown';
import { runSelect } from '../../src/engine/runner';
import type { Exec, Prepare, RunQuery } from '../../src/engine/types';

const require = createRequire(import.meta.url);
const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../../node_modules/@duckdb/duckdb-wasm/dist') + '/';

export interface NodeRunner { run: RunQuery; exec: Exec }

/**
 * DuckDB (mesmo motor WASM do navegador) rodando em Node, com o Banco Aurora da semente dada.
 * `embaralhar`: mesmos dados, linhas inseridas noutra ordem física (pega ORDER BY com empate e LIMIT sem desempate).
 * `extra`: tabelas a mais (ex.: uma base de setor da Sala de Cases), carregadas antes da trava; também embaralhadas.
 */
export async function createNodeRunner(seed: number, opts: { embaralhar?: number; extra?: Table[] } = {}): Promise<NodeRunner> {
  const duckdb = require(DIST + 'duckdb-node-blocking.cjs');
  const bundles = {
    mvp: { mainModule: DIST + 'duckdb-mvp.wasm', mainWorker: DIST + 'duckdb-node-mvp.worker.cjs' },
    eh: { mainModule: DIST + 'duckdb-eh.wasm', mainWorker: DIST + 'duckdb-node-eh.worker.cjs' },
  };
  const db = await duckdb.createDuckDB(bundles, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  const conn = db.connect();
  const exec: Exec = async (sql) => {
    const t = conn.query(sql);
    const columns: string[] = t.schema.fields.map((f: { name: string }) => f.name);
    const rows: unknown[][] = [];
    // Vetores de cada lote pegos uma vez (getChildAt por célula deixava 92 mil linhas × 14 colunas em ~5 s).
    for (const b of t.batches) {
      const vs = columns.map((_, c) => b.getChildAt(c));
      for (let r = 0; r < b.numRows; r++) rows.push(vs.map((v: { get(i: number): unknown } | null) => v?.get(r) ?? null));
    }
    return { columns, rows };
  };
  const prepare: Prepare = async (sql) => { conn.prepare(sql).close(); };
  // Cópia rasa das tabelas extras: embaralhar não pode mexer nas linhas de quem chamou.
  const aurora = [...generateAurora(seed), ...(opts.extra ?? []).map((t) => ({ ...t, rows: t.rows.slice() }))];
  if (opts.embaralhar !== undefined) {
    const rnd = mulberry32(opts.embaralhar);
    for (const t of aurora) {
      for (let i = t.rows.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [t.rows[i], t.rows[j]] = [t.rows[j], t.rows[i]];
      }
    }
  }
  await exec(auroraToSql(aurora));
  await exec(LOCKDOWN_SQL);
  return { exec, run: (sql) => runSelect(exec, sql, prepare) };
}

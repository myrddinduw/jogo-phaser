import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateAurora } from '../../src/data/aurora';
import { auroraToSql } from '../../src/data/toSql';
import { runSelect } from '../../src/engine/runner';
import type { Exec, RunQuery } from '../../src/engine/types';

const require = createRequire(import.meta.url);
const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../../node_modules/@duckdb/duckdb-wasm/dist') + '/';

export interface NodeRunner { run: RunQuery; exec: Exec }

/** DuckDB (mesmo motor WASM do navegador) rodando em Node, com o Banco Aurora da semente dada. */
export async function createNodeRunner(seed: number): Promise<NodeRunner> {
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
    for (let r = 0; r < t.numRows; r++) rows.push(columns.map((_, c) => t.getChildAt(c)?.get(r) ?? null));
    return { columns, rows };
  };
  await exec(auroraToSql(generateAurora(seed)));
  return { exec, run: (sql) => runSelect(exec, sql) };
}

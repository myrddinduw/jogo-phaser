import * as duckdb from '@duckdb/duckdb-wasm';
import mvpWasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import mvpWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import ehWasm from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import ehWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import { generateAurora } from '../data/aurora';
import { auroraToSql } from '../data/toSql';
import { LOCKDOWN_SQL } from './lockdown';
import { runSelect } from './runner';
import type { Exec, RunQuery } from './types';

const BUNDLES: duckdb.DuckDBBundles = {
  mvp: { mainModule: mvpWasm, mainWorker: mvpWorker },
  eh: { mainModule: ehWasm, mainWorker: ehWorker },
};

/** Build para página hospedada (limite por arquivo): só o pacote "eh", com o .wasm em gzip. */
const WASM_GZ = import.meta.env.VITE_WASM_GZ === '1';
let wasmBlobUrl: Promise<string> | null = null;
function gunzipWasm(url: string): Promise<string> {
  wasmBlobUrl ??= fetch(url).then(async (r) => {
    const stream = r.body!.pipeThrough(new DecompressionStream('gzip'));
    const blob = new Blob([await new Response(stream).arrayBuffer()], { type: 'application/wasm' });
    return URL.createObjectURL(blob);
  });
  return wasmBlobUrl;
}

async function create(seed: 1 | 2): Promise<RunQuery> {
  const bundle = WASM_GZ ? BUNDLES.eh! : await duckdb.selectBundle(BUNDLES);
  const worker = new Worker(bundle.mainWorker!);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  const mainModule = WASM_GZ ? await gunzipWasm(bundle.mainModule) : bundle.mainModule;
  await db.instantiate(mainModule, null);
  const conn = await db.connect();
  const exec: Exec = async (sql) => {
    const t = await conn.query(sql);
    const columns = t.schema.fields.map((f) => f.name);
    const rows: unknown[][] = [];
    for (let r = 0; r < t.numRows; r++) rows.push(columns.map((_, c) => t.getChildAt(c)?.get(r) ?? null));
    return { columns, rows };
  };
  await exec(auroraToSql(generateAurora(seed)));
  await exec(LOCKDOWN_SQL);
  // Uma consulta por vez: o runner usa uma tabela temporária compartilhada.
  let queue: Promise<unknown> = Promise.resolve();
  return (sql) => {
    const job = queue.then(() => runSelect(exec, sql));
    queue = job.catch(() => undefined);
    return job;
  };
}

const cache = new Map<1 | 2, Promise<RunQuery>>();
/** Banco Aurora no navegador. Semente 1 = base de treino; 2 = base de conferência anti-decoreba. */
export function getBrowserRunner(seed: 1 | 2): Promise<RunQuery> {
  if (!cache.has(seed)) cache.set(seed, create(seed));
  return cache.get(seed)!;
}

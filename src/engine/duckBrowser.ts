import * as duckdb from '@duckdb/duckdb-wasm';
import mvpWasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import mvpWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import ehWasm from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import ehWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import type { Setor } from '../selecao/cases';
import { chaveInstancia, sqlDeCarga } from './carga';
import { cacheDeInstancias, manterMesmaBase } from './instancias';
import { runSelect } from './runner';
import { serialRunner } from './serialRunner';
import type { Exec, Prepare, RunQuery } from './types';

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

interface Instancia { run: RunQuery; cancel: () => void; fechar: () => void }

async function create(seed: 1 | 2, base: Setor | undefined, descartar: () => void): Promise<Instancia> {
  const bundle = WASM_GZ ? BUNDLES.eh! : await duckdb.selectBundle(BUNDLES);
  const worker = new Worker(bundle.mainWorker!);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  const mainModule = WASM_GZ ? await gunzipWasm(bundle.mainModule) : bundle.mainModule;
  await db.instantiate(mainModule, null);
  const conn = await db.connect();
  // Carga inicial (várias instruções): query comum. Dados (Aurora + setor) primeiro, a trava por último.
  for (const sql of sqlDeCarga(seed, base)) await conn.query(sql);
  // Consultas de quem joga: send() roda em partes no worker, o que permite cancelSent() no meio.
  const exec: Exec = async (sql) => {
    const reader = await conn.send(sql);
    if (!reader) throw new Error('O banco foi desligado.');
    const rows: unknown[][] = [];
    let columns: string[] | null = null;
    for await (const batch of reader) {
      columns ??= batch.schema.fields.map((f) => f.name);
      // Vetores do lote pegos uma vez, não a cada célula (resultado grande, perto de LIMITE_RESULTADO, não trava a aba).
      const vs = columns.map((_, c) => batch.getChildAt(c));
      for (let r = 0; r < batch.numRows; r++) rows.push(vs.map((v) => v?.get(r) ?? null));
    }
    return { columns: columns ?? reader.schema.fields.map((f) => f.name), rows };
  };
  // Só uma instrução: o DuckDB recusa preparar mais de uma (defesa extra além da guarda).
  const prepare: Prepare = async (sql) => { await (await conn.prepare(sql)).close(); };
  const fila = serialRunner({
    run: (sql) => runSelect(exec, sql, prepare),
    cancel: () => conn.cancelSent(),
    // O banco não parou nem cancelado: descarta esta instância (só ela); a próxima consulta cria outra.
    onStuck: () => { descartar(); void worker.terminate(); },
  });
  // Base que deixou de ser usada (outro setor aberto): termina o worker e libera a memória.
  return { ...fila, fechar: () => { void db.terminate().catch(() => undefined); worker.terminate(); } };
}

/** Pedido de cada chave, para `create` saber semente e setor. */
const pedidos = new Map<string, { seed: 1 | 2; base?: Setor }>();
const instancias = cacheDeInstancias<Instancia>((chave, descartar) => {
  const { seed, base } = pedidos.get(chave)!;
  return create(seed, base, descartar);
}, { manter: manterMesmaBase }); // vivas: a base em uso (sementes 1 e 2) e o Projeto 1; as de outros setores fecham
const instancia = (seed: 1 | 2, base?: Setor): Promise<Instancia> => {
  const chave = chaveInstancia(seed, base);
  pedidos.set(chave, { seed, base });
  return instancias.obter(chave);
};

/**
 * Banco Aurora no navegador. Semente 1 = base de treino; 2 = base de conferência anti-decoreba.
 * `base`: setor de um case da Sala de Cases; as tabelas dele entram junto com o Aurora, antes da trava (outra
 * instância, criada só quando o case pede). Ao abrir uma base, as instâncias de outros setores são terminadas.
 * Cada consulta tem tempo máximo de 10 s (TEMPO_MAXIMO_MS); uma por vez em cada base.
 */
export async function getBrowserRunner(seed: 1 | 2, base?: Setor): Promise<RunQuery> {
  const i = await instancia(seed, base);
  return i.run;
}

/**
 * Botão Cancelar: interrompe a consulta em andamento nas bases já abertas e, se o banco ainda está carregando,
 * libera quem espera na hora ("Consulta cancelada."); a carga segue e a próxima execução a aproveita.
 */
export function cancelBrowserQueries(): void {
  instancias.cancelar();
}

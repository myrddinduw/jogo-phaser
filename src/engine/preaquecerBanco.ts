import type { Tipo } from '../content/schema';

/**
 * Pré-aquece o DuckDB quando um caso que executa SQL abre no computador: a primeira consulta esperava a carga do
 * .wasm (2,4 s no servidor local, 9,4 s em 4G). Nunca no modo leve, que não pode baixar .wasm.
 */
const TIPOS_COM_SQL: readonly Tipo[] = ['investigacao', 'dados-sujos', 'achar-erro'];

export function casoPrecisaDeBanco(tipo: Tipo, leve: boolean): boolean {
  return !leve && TIPOS_COM_SQL.includes(tipo);
}

interface Ocioso {
  requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
}

/** Chama `carregar` quando o navegador estiver ocioso (ou em 1,5 s sem requestIdleCallback). Devolve o cancelamento. */
export function agendarPreaquecimento(carregar: () => Promise<unknown>, w: Ocioso = globalThis as Ocioso): () => void {
  let cancelado = false;
  const vai = () => { if (!cancelado) carregar().catch(() => undefined); };
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(vai, { timeout: 3000 });
    return () => { cancelado = true; w.cancelIdleCallback?.(id); };
  }
  const t = setTimeout(vai, 1500);
  return () => { cancelado = true; clearTimeout(t); };
}

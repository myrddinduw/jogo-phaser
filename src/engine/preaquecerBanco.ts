import type { Tipo } from '../content/schema';

/**
 * Pré-aquece o DuckDB quando um caso que executa SQL abre no computador: a primeira consulta esperava a carga do
 * .wasm (2,4 s no servidor local, 9,4 s em 4G). Nunca no modo leve, que não pode baixar .wasm.
 */
const TIPOS_COM_SQL: readonly Tipo[] = ['investigacao', 'dados-sujos', 'achar-erro'];

export function casoPrecisaDeBanco(tipo: Tipo, leve: boolean): boolean {
  return !leve && TIPOS_COM_SQL.includes(tipo);
}

/**
 * Sementes a pré-aquecer, na ordem. A da tela primeiro; depois, se a entrega certa confere também a base de
 * conferência (anti-decoreba na base de treino), a semente 2: sem isso, a primeira entrega certa esperava criar a
 * segunda instância do DuckDB (2,5 a 3 s no servidor local).
 */
export function sementesParaPreaquecer(tipo: Tipo, antiDecoreba: boolean, leve: boolean, semente: 1 | 2): (1 | 2)[] {
  if (!casoPrecisaDeBanco(tipo, leve)) return [];
  return antiDecoreba && semente === 1 ? [1, 2] : [semente];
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

/**
 * Agenda as cargas uma depois da outra, cada uma no ocioso e só depois que a anterior terminou (a segunda não disputa
 * a rede nem a CPU com a primeira). Uma que falha encerra a fila. Devolve o cancelamento (cancela a que estiver
 * agendada e nenhuma seguinte é chamada).
 */
export function agendarEmSequencia(cargas: readonly (() => Promise<unknown>)[], w: Ocioso = globalThis as Ocioso): () => void {
  let cancelado = false;
  let cancelarAtual: () => void = () => undefined;
  const proxima = (i: number) => {
    const carga = cargas[i];
    if (!carga || cancelado) return;
    cancelarAtual = agendarPreaquecimento(() => carga().then(() => proxima(i + 1)), w);
  };
  proxima(0);
  return () => { cancelado = true; cancelarAtual(); };
}

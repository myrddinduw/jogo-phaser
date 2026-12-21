import { QueryError } from './runner';
import type { QueryResult, RunQuery } from './types';

export const TEMPO_MAXIMO_MS = 10_000;
export const MSG_TEMPO = 'A consulta demorou demais. Será que faltou um filtro ou um JOIN gerou linhas demais?';
export const MSG_CANCELADA = 'Consulta cancelada.';

export interface SerialOptions {
  /** Executa uma consulta de verdade (no navegador: runSelect sobre o DuckDB). */
  run: (sql: string) => Promise<QueryResult>;
  /** Pede ao banco para interromper a consulta em andamento (no navegador: conn.cancelSent()). */
  cancel: () => Promise<unknown>;
  timeoutMs?: number;
  /** Quanto esperar, depois de cancelar, até concluir que o banco não obedeceu. */
  graceMs?: number;
  /** O banco não parou mesmo cancelado: quem chama deve descartar esta instância. A fila é liberada. */
  onStuck?: () => void;
}

/**
 * Fila de consultas, uma por vez (o runner usa a tabela temporária _r), com tempo máximo e cancelamento.
 * Ao estourar o tempo ou cancelar, a promessa de quem chamou falha na hora; a fila espera a consulta
 * interrompida terminar (para não misturar a _r) e então segue.
 */
export function serialRunner(o: SerialOptions): { run: RunQuery; cancel: () => void } {
  const timeoutMs = o.timeoutMs ?? TEMPO_MAXIMO_MS;
  const graceMs = o.graceMs ?? 3_000;
  let tail: Promise<void> = Promise.resolve();
  let interromper: ((msg: string) => void) | null = null;

  const run: RunQuery = (sql) => {
    const anterior = tail;
    let liberar: () => void = () => undefined;
    // A próxima consulta só começa quando esta terminar de fato (ou quando desistirmos dela).
    tail = new Promise<void>((ok) => { liberar = ok; });
    return anterior.then(() => new Promise<QueryResult>((resolve, reject) => {
      let encerrado = false;
      let terminou = false;
      let grace: ReturnType<typeof setTimeout> | undefined;
      const interrompe = (msg: string) => {
        if (encerrado) return;
        encerrado = true;
        clearTimeout(timer);
        interromper = null;
        reject(new QueryError(msg));
        void o.cancel().catch(() => undefined);
        grace = setTimeout(() => { if (!terminou) { o.onStuck?.(); liberar(); } }, graceMs);
      };
      const timer = setTimeout(() => interrompe(MSG_TEMPO), timeoutMs);
      interromper = interrompe;
      const fim = () => { terminou = true; clearTimeout(timer); clearTimeout(grace); if (interromper === interrompe) interromper = null; liberar(); };
      o.run(sql).then(
        (r) => { if (!encerrado) { encerrado = true; resolve(r); } fim(); },
        (e: unknown) => { if (!encerrado) { encerrado = true; reject(e); } fim(); },
      );
    }));
  };

  return { run, cancel: () => interromper?.(MSG_CANCELADA) };
}

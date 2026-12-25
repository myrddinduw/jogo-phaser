/** Abas com teclado (padrão ARIA APG): ←/→ andam e dão a volta, Home/End vão às pontas. null = tecla sem efeito. */
export function abaPelaTecla<T extends string>(ids: readonly T[], atual: T, tecla: string): T | null {
  const i = ids.indexOf(atual);
  const n = ids.length;
  if (tecla === 'ArrowRight') return ids[(i + 1) % n];
  if (tecla === 'ArrowLeft') return ids[(i - 1 + n) % n];
  if (tecla === 'Home') return ids[0];
  if (tecla === 'End') return ids[n - 1];
  return null;
}

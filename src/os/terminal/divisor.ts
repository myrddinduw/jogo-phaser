/** Divisor entre o editor e o resultado do Terminal: posição em px a partir do topo da área dividida. */

/** Altura mínima de cada painel (editor em cima, resultado embaixo). */
export const MIN_PAINEL = 120;
/** Quanto uma seta do teclado move o divisor. */
export const PASSO_TECLADO = 24;

/** Prende a posição entre os mínimos dos dois painéis; área baixa demais para os dois divide ao meio. */
export function limitarDivisor(y: number, altura: number): number {
  if (altura < 2 * MIN_PAINEL) return altura / 2;
  return Math.min(Math.max(y, MIN_PAINEL), altura - MIN_PAINEL);
}

/** Teclado no divisor (role="separator"): setas andam um passo; Home e End vão aos limites. */
export function passoDoTeclado(atual: number, tecla: 'ArrowUp' | 'ArrowDown' | 'Home' | 'End', altura: number): number {
  switch (tecla) {
    case 'ArrowUp': return limitarDivisor(atual - PASSO_TECLADO, altura);
    case 'ArrowDown': return limitarDivisor(atual + PASSO_TECLADO, altura);
    case 'Home': return limitarDivisor(0, altura);
    case 'End': return limitarDivisor(altura, altura);
  }
}

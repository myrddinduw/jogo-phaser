/** Lógica pura do jogo fica em src/logic (sem Phaser), para ser testável com Vitest. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

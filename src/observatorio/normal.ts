/**
 * Normal padrão sem dependência. Φ(z) = (1 + erf(z/√2)) / 2, com erf pela aproximação polinomial de Abramowitz e
 * Stegun (7.1.26, erro absoluto até 1,5 × 10⁻⁷). Conferida em tests/observatorio.test.ts contra a tabela do NIST/SEMATECH
 * e-Handbook of Statistical Methods, seção 1.3.6.7.1 (área sob a normal padrão de 0 a z).
 */
function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

/** P(Z ≤ z) para Z normal padrão. */
export function cdfNormal(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/** p-valor bilateral: P(|Z| ≥ |z|), limitado a [0, 1]. */
export function pBilateral(z: number): number {
  return Math.min(1, Math.max(0, 2 * (1 - cdfNormal(Math.abs(z)))));
}

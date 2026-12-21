import type { CompareRules, QueryResult, Verdict } from './types';

type Cell = string | null;

function asNumber(v: Cell): number | null {
  if (v === null) return null;
  const t = v.trim();
  return t !== '' && !isNaN(Number(t)) ? Number(t) : null;
}

/** Chave exata (números normalizados: 10.50 = 10.5); serve para o caminho rápido, sem tolerância. */
function cellKey(v: Cell): string {
  if (v === null) return '\u0000NULL';
  const n = asNumber(v);
  return n !== null ? `#${n.toString()}` : `s${v}`;
}

/** |x − y| ≤ tolerância, com folga para o erro de ponto flutuante (0.305 − 0.3 = 0.00500000000000000444). */
const numEq = (x: number, y: number, tol: number) => Math.abs(x - y) <= tol + 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));

/** Números: diferença dentro da tolerância. Texto e NULL: iguais de fato. */
function cellEq(a: Cell, b: Cell, tol: number): boolean {
  const x = asNumber(a);
  const y = asNumber(b);
  if (x !== null && y !== null) return numEq(x, y, tol);
  if (x !== null || y !== null) return false;
  return a === b;
}

const rowKey = (r: Cell[]) => r.map(cellKey).join('\u0001');
const rowEq = (a: Cell[], b: Cell[], tol: number) => a.every((c, i) => cellEq(c, b[i], tol));
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

/** Compara o resultado de quem joga com o esperado. Nunca revela a resposta, só o que está diferente. */
export function compareResults(user: QueryResult, expected: QueryResult, rules: CompareRules): Verdict {
  const problemas: string[] = [];
  if (user.columns.length !== expected.columns.length) {
    problemas.push(`Seu resultado tem ${plural(user.columns.length, 'coluna', 'colunas')}; o esperado tem ${expected.columns.length}.`);
    return { ok: false, problemas };
  }
  if (rules.nomesColunas) {
    const want = expected.columns.map((c) => c.toLowerCase());
    if (user.columns.some((c, i) => c.toLowerCase() !== want[i])) {
      problemas.push(`Os nomes das colunas devem ser: ${expected.columns.join(', ')}.`);
    }
  }
  const tol = rules.tolerancia;
  const diag = diagnose(user.rows, expected.rows, tol);
  if (user.rows.length !== expected.rows.length) {
    problemas.push(`Seu resultado tem ${plural(user.rows.length, 'linha', 'linhas')}; o esperado tem ${expected.rows.length}.`);
    pushDiag(problemas, diag);
    return { ok: false, problemas, ...diag };
  }
  const sameSet = diag.extras.total === 0;
  if (!sameSet) {
    problemas.push('Há linhas diferentes do esperado.');
    pushDiag(problemas, diag);
    const colunaSuspeita = suspectColumn(user, expected, tol);
    if (colunaSuspeita !== undefined) problemas.push(`A ${colunaSuspeita + 1}ª coluna tem valores diferentes do esperado.`);
    return { ok: false, problemas, ...diag, colunaSuspeita };
  }
  if (rules.ordem && user.rows.some((r, i) => !rowEq(r, expected.rows[i], tol))) problemas.push('A ordem das linhas importa neste caso.');
  return { ok: problemas.length === 0, problemas, ...diag };
}

/**
 * Diferença de multiconjuntos: extras (linhas de quem joga) e quantas linhas esperadas faltam.
 * Primeiro casa as linhas iguais de fato (rápido); as que sobram casam com tolerância, uma a uma.
 */
function diagnose(user: Cell[][], expected: Cell[][], tol: number) {
  const restantes = new Map<string, Cell[][]>();
  for (const r of expected) {
    const k = rowKey(r);
    const l = restantes.get(k);
    if (l) l.push(r); else restantes.set(k, [r]);
  }
  const semPar: Cell[][] = [];
  for (const r of user) {
    const l = restantes.get(rowKey(r));
    if (l && l.length > 0) l.pop(); else semPar.push(r);
  }
  const sobras = [...restantes.values()].flat();
  const usadas = new Array<boolean>(sobras.length).fill(false);
  const extras: Cell[][] = [];
  for (const r of semPar) {
    const j = sobras.findIndex((e, i) => !usadas[i] && rowEq(r, e, tol));
    if (j >= 0) usadas[j] = true; else extras.push(r);
  }
  const faltando = usadas.filter((u) => !u).length;
  return { extras: { total: extras.length, amostra: extras.slice(0, 5) }, faltando };
}

function pushDiag(problemas: string[], d: ReturnType<typeof diagnose>): void {
  if (d.extras.total > 0) {
    problemas.push(d.extras.total === 1 ? '1 linha do seu resultado não deveria estar aí.'
      : `${d.extras.total} linhas do seu resultado não deveriam estar aí.`);
  }
  if (d.faltando > 0) problemas.push(d.faltando === 1 ? 'Falta 1 linha.' : `Faltam ${d.faltando} linhas.`);
}

function suspectColumn(user: QueryResult, expected: QueryResult, tol: number): number | undefined {
  for (let c = 0; c < expected.columns.length; c++) {
    if (!sameColumn(user.rows.map((r) => r[c]), expected.rows.map((r) => r[c]), tol)) return c;
  }
  return undefined;
}

/** Mesmos valores numa coluna, como multiconjunto: números em ordem, um a um, com tolerância; o resto exato. */
function sameColumn(a: Cell[], b: Cell[], tol: number): boolean {
  const split = (xs: Cell[]) => {
    const nums: number[] = [];
    const outros: string[] = [];
    for (const x of xs) { const n = asNumber(x); if (n !== null) nums.push(n); else outros.push(cellKey(x)); }
    return { nums: nums.sort((p, q) => p - q), outros: outros.sort().join('\u0001') };
  };
  const x = split(a);
  const y = split(b);
  return x.outros === y.outros && x.nums.length === y.nums.length
    && x.nums.every((n, i) => numEq(n, y.nums[i], tol));
}

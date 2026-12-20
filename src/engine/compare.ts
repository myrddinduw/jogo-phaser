import type { CompareRules, QueryResult, Verdict } from './types';

function cellKey(v: string | null, tol: number): string {
  if (v === null) return '\u0000NULL';
  const t = v.trim();
  if (t !== '' && !isNaN(Number(t))) {
    const n = Number(t);
    if (tol > 0) { const d = Math.max(0, Math.ceil(-Math.log10(tol))); return `#${(Math.round(n * 10 ** d) / 10 ** d).toString()}`; }
    return `#${n.toString()}`;
  }
  return `s${v}`;
}

const rowKey = (r: (string | null)[], tol: number) => r.map((c) => cellKey(c, tol)).join('\u0001');
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

/** Compara o resultado da jogadora com o esperado. Nunca revela a resposta, só o que está diferente. */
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
  if (user.rows.length !== expected.rows.length) {
    problemas.push(`Seu resultado tem ${plural(user.rows.length, 'linha', 'linhas')}; o esperado tem ${expected.rows.length}.`);
    return { ok: false, problemas };
  }
  const tol = rules.tolerancia;
  const u = user.rows.map((r) => rowKey(r, tol));
  const e = expected.rows.map((r) => rowKey(r, tol));
  const sameSet = [...u].sort().join('\n') === [...e].sort().join('\n');
  if (!sameSet) problemas.push('Há linhas diferentes do esperado.');
  else if (rules.ordem && u.join('\n') !== e.join('\n')) problemas.push('A ordem das linhas importa neste caso.');
  return { ok: problemas.length === 0, problemas };
}

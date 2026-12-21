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
  const u = user.rows.map((r) => rowKey(r, tol));
  const e = expected.rows.map((r) => rowKey(r, tol));
  const diag = diagnose(user, u, e);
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
  if (rules.ordem && u.join('\n') !== e.join('\n')) problemas.push('A ordem das linhas importa neste caso.');
  return { ok: problemas.length === 0, problemas, ...diag };
}

/** Diferença de multiconjuntos: extras (linhas de quem joga) e quantas linhas esperadas faltam. */
function diagnose(user: QueryResult, u: string[], e: string[]) {
  const restantes = new Map<string, number>();
  for (const k of e) restantes.set(k, (restantes.get(k) ?? 0) + 1);
  const extras: (string | null)[][] = [];
  u.forEach((k, i) => {
    const n = restantes.get(k) ?? 0;
    if (n > 0) restantes.set(k, n - 1);
    else extras.push(user.rows[i]);
  });
  let faltando = 0;
  for (const n of restantes.values()) faltando += n;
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
    const a = user.rows.map((r) => cellKey(r[c], tol)).sort().join('\u0001');
    const b = expected.rows.map((r) => cellKey(r[c], tol)).sort().join('\u0001');
    if (a !== b) return c;
  }
  return undefined;
}

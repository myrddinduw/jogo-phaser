/**
 * Aviso de portabilidade: aponta sintaxe que só o DuckDB entende e mostra o
 * equivalente em outros bancos. Só informa; nunca bloqueia a consulta.
 */

export type PortabilityId = 'qualify' | 'groupByAll' | 'ilike' | 'cast' | 'columns' | 'limit' | 'filter' | 'countIf' | 'divInteira';

export const PORTABILITY_NOTES: Record<PortabilityId, string> = {
  qualify: 'QUALIFY é do DuckDB. Em outros bancos, use uma subconsulta ou CTE com ROW_NUMBER().',
  groupByAll: 'GROUP BY ALL é do DuckDB. Em outros bancos, você precisa listar as colunas no GROUP BY.',
  ilike: 'ILIKE não existe em todo banco. Para ignorar maiúsculas em qualquer lugar, você pode usar LOWER(col) LIKE.',
  cast: 'O :: para converter tipos não é padrão. Em outros bancos, você usa CAST(x AS tipo).',
  columns: 'COLUMNS(...) é do DuckDB. Em outros bancos, você precisa listar as colunas.',
  limit: 'LIMIT não vale em todo banco: em SQL Server é TOP; no padrão, FETCH FIRST n ROWS ONLY.',
  filter: 'FILTER (WHERE …) depois de uma agregação não existe em todo banco (SQL Server e MySQL não têm). Para contar com condição em qualquer lugar, use SUM(CASE WHEN … THEN 1 ELSE 0 END).',
  countIf: 'count_if é do DuckDB. Em outros bancos, use SUM(CASE WHEN … THEN 1 ELSE 0 END).',
  divInteira: 'O // (divisão inteira) é do DuckDB. Cuidado: em outros bancos, divisão de inteiros já trunca; aqui / dá decimal.',
};

const PATTERNS: Array<[PortabilityId, RegExp]> = [
  ['qualify', /\bqualify\b/gi],
  ['groupByAll', /\bgroup\s+by\s+all\b/gi],
  ['ilike', /\bilike\b/gi],
  ['cast', /::/g],
  ['columns', /\bcolumns\s*\(/gi],
  ['limit', /\blimit\b/gi],
  ['filter', /\bfilter\s*\(\s*where\b/gi],
  ['countIf', /\bcount_if\s*\(/gi],
  ['divInteira', /\/\//g],
];

/** Troca o conteúdo de strings, identificadores entre aspas e comentários por espaços. */
function maskNonCode(sql: string): string {
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    const next = sql[i + 1];
    if (c === '-' && next === '-') {
      const end = sql.indexOf('\n', i);
      const stop = end === -1 ? sql.length : end;
      out += ' '.repeat(stop - i);
      i = stop;
    } else if (c === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2);
      const stop = end === -1 ? sql.length : end + 2;
      out += ' '.repeat(stop - i);
      i = stop;
    } else if (c === "'" || c === '"') {
      // Aspas repetidas ('' ou "") dentro do texto são escape e não fecham.
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === c) {
          if (sql[j + 1] === c) j += 2;
          else break;
        } else j++;
      }
      const stop = Math.min(j + 1, sql.length);
      out += ' '.repeat(stop - i);
      i = stop;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/**
 * Devolve as notas de portabilidade da consulta, na ordem em que cada sintaxe
 * aparece, sem repetir. `opts.ignorar` omite notas que a tela já mostrou
 * (ex.: a de LIMIT, que aparece só na primeira vez no caso).
 */
export function portabilityNotes(sql: string, opts?: { ignorar?: PortabilityId[] }): string[] {
  const code = maskNonCode(sql);
  const ignorar = new Set(opts?.ignorar ?? []);
  const found: Array<{ pos: number; id: PortabilityId }> = [];
  for (const [id, re] of PATTERNS) {
    if (ignorar.has(id)) continue;
    re.lastIndex = 0;
    const m = re.exec(code);
    if (m) found.push({ pos: m.index, id });
  }
  return found.sort((a, b) => a.pos - b.pos).map((f) => PORTABILITY_NOTES[f.id]);
}

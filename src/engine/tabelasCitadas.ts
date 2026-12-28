/**
 * Tabelas citadas numa consulta: dos nomes pedidos, os que aparecem como identificador (sem caixa, também entre aspas
 * duplas ou depois de um esquema, como `main.t`). Strings ('…', E'…', $$…$$, $tag$…$tag$) e comentários (-- e blocos
 * aninhados) não contam. É conservador: um apelido com o mesmo nome de uma tabela também conta como citação.
 * Devolve na ordem da primeira aparição, sem repetir.
 */
export function tabelasCitadas(sql: string, nomes: readonly string[]): string[] {
  const procurados = new Set(nomes.map((n) => n.toLowerCase()));
  const achados: string[] = [];
  const anotar = (id: string) => {
    const k = id.toLowerCase();
    if (procurados.has(k) && !achados.includes(k)) achados.push(k);
  };
  let i = 0;
  while (i < sql.length) {
    const c = sql[i], n = sql[i + 1];
    if (c === '-' && n === '-') { while (i < sql.length && sql[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') {
      let depth = 1;
      i += 2;
      while (i < sql.length && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') { depth++; i += 2; } else if (sql[i] === '*' && sql[i + 1] === '/') { depth--; i += 2; } else i++;
      }
      continue;
    }
    if (c === "'") { i = fimDaString(sql, i, false); continue; }
    if (c === '$') {
      const m = /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if (m) { const fecha = sql.indexOf(m[0], i + m[0].length); i = fecha < 0 ? sql.length : fecha + m[0].length; continue; }
    }
    if (c === '"') {
      let j = i + 1, id = '';
      while (j < sql.length) {
        if (sql[j] === '"') { if (sql[j + 1] === '"') { id += '"'; j += 2; continue; } break; }
        id += sql[j]; j++;
      }
      anotar(id); i = j + 1; continue;
    }
    if (/[A-Za-z_\u0080-\uffff]/.test(c)) {
      let j = i + 1;
      while (j < sql.length && /[A-Za-z0-9_$\u0080-\uffff]/.test(sql[j])) j++;
      if (j === i + 1 && (c === 'E' || c === 'e') && sql[j] === "'") { i = fimDaString(sql, j, true); continue; }
      anotar(sql.slice(i, j)); i = j; continue;
    }
    i++;
  }
  return achados;
}

/** Fim (exclusivo) de uma string entre aspas simples que começa em `i`; com `escape` (E'…'), \ escapa o próximo caractere. */
function fimDaString(sql: string, i: number, escape: boolean): number {
  let j = i + 1;
  while (j < sql.length) {
    if (escape && sql[j] === '\\') { j += 2; continue; }
    if (sql[j] === "'") { if (sql[j + 1] === "'") { j += 2; continue; } return j + 1; }
    j++;
  }
  return sql.length;
}

export type GuardResult = { ok: true; sql: string } | { ok: false; erro: string };

const SO_SELECT = 'Aqui só vale consultar: comece com SELECT ou WITH. Comandos que mudam o banco (CREATE, DROP, DELETE, UPDATE…) não são permitidos.';

/** Valida a consulta da jogadora: uma única instrução SELECT/WITH. Remove o ; final. */
export function checkUserSql(input: string): GuardResult {
  const semis: number[] = [];
  let code = ''; // texto sem comentários, para achar a primeira palavra
  let i = 0;
  while (i < input.length) {
    const c = input[i], n = input[i + 1];
    if (c === '-' && n === '-') { while (i < input.length && input[i] !== '\n') i++; code += ' '; continue; }
    if (c === '/' && n === '*') { const end = input.indexOf('*/', i + 2); i = end < 0 ? input.length : end + 2; code += ' '; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < input.length) { if (input[j] === c) { if (input[j + 1] === c) { j += 2; continue; } break; } j++; }
      code += input.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === ';') semis.push(i);
    code += c; i++;
  }
  const body = code.trim().replace(/;+\s*$/, '');
  if (!body) return { ok: false, erro: 'Escreva uma consulta antes de executar.' };
  const trailing = (pos: number) => input.slice(pos + 1).replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').replace(/;/g, '').trim() === '';
  if (semis.some((pos) => !trailing(pos))) return { ok: false, erro: 'Envie só uma consulta por vez (tem mais de um ; no meio).' };
  if (!/^\(*\s*(select|with)\b/i.test(body)) return { ok: false, erro: SO_SELECT };
  // remove os ; finais do texto original (preservando comentários internos)
  let sql = input;
  for (let k = semis.length - 1; k >= 0; k--) {
    if (trailing(semis[k])) sql = sql.slice(0, semis[k]) + sql.slice(semis[k] + 1);
  }
  return { ok: true, sql: sql.trim() };
}

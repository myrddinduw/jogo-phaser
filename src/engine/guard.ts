export type GuardResult = { ok: true; sql: string } | { ok: false; erro: string };

const SO_SELECT = 'Aqui só vale consultar: comece com SELECT ou WITH. Comandos que mudam o banco (CREATE, DROP, DELETE, UPDATE…) não são permitidos.';

const IDENT_START = /[A-Za-z_\u0080-\uffff]/;
const IDENT_CONT = /[A-Za-z0-9_$\u0080-\uffff]/;

/** Fim (exclusivo) de uma string entre aspas simples que começa em `i`. Com `escape` (E'…'), \ escapa o próximo caractere. */
function fimString(input: string, i: number, escape: boolean): number {
  let j = i + 1;
  while (j < input.length) {
    if (escape && input[j] === '\\') { j += 2; continue; }
    if (input[j] === "'") { if (input[j + 1] === "'") { j += 2; continue; } return j + 1; }
    j++;
  }
  return input.length;
}

/**
 * Valida a consulta de quem joga: uma única instrução SELECT/WITH. Remove o ; final.
 * A varredura segue o analisador do DuckDB para achar os ; fora de strings e comentários: '…' com '' dobrado,
 * E'…' com escape por barra invertida, $$…$$ e $tag$…$tag$, "…" e comentários de bloco aninhados.
 * (O runner ainda prepara a instrução antes de rodar; o DuckDB recusa preparar mais de uma.)
 */
export function checkUserSql(input: string): GuardResult {
  const semis: number[] = [];
  let code = ''; // texto sem comentários, para achar a primeira palavra
  let i = 0;
  while (i < input.length) {
    const c = input[i], n = input[i + 1];
    if (c === '-' && n === '-') { while (i < input.length && input[i] !== '\n') i++; code += ' '; continue; }
    if (c === '/' && n === '*') {
      let depth = 1;
      i += 2;
      while (i < input.length && depth > 0) {
        if (input[i] === '/' && input[i + 1] === '*') { depth++; i += 2; } else if (input[i] === '*' && input[i + 1] === '/') { depth--; i += 2; } else i++;
      }
      code += ' ';
      continue;
    }
    if (IDENT_START.test(c)) {
      // Identificador inteiro (para "nomeE'x'" não virar string com escape). Só E sozinho antes de ' abre E'…'.
      let j = i + 1;
      while (j < input.length && IDENT_CONT.test(input[j])) j++;
      if (j === i + 1 && (c === 'E' || c === 'e') && input[j] === "'") {
        const fim = fimString(input, j, true);
        code += input.slice(i, fim); i = fim; continue;
      }
      code += input.slice(i, j); i = j; continue;
    }
    if (c === '$') {
      const m = /^\$(?:[A-Za-z_\u0080-\uffff][A-Za-z0-9_\u0080-\uffff]*)?\$/.exec(input.slice(i));
      if (m) {
        const fecha = input.indexOf(m[0], i + m[0].length);
        const fim = fecha < 0 ? input.length : fecha + m[0].length;
        code += input.slice(i, fim); i = fim; continue;
      }
    }
    if (c === "'") { const fim = fimString(input, i, false); code += input.slice(i, fim); i = fim; continue; }
    if (c === '"') {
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

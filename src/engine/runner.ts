import { checkUserSql } from './guard';
import { maskNonCode } from './portability';
import type { Exec, Prepare, QueryResult } from './types';

/** Erro de consulta já com texto para quem joga. */
export class QueryError extends Error {}

/**
 * Traduz o erro do DuckDB para quem joga. `sql` (a consulta de quem joga, já sem o invólucro do runner) permite
 * reconhecer erros típicos de JOIN.
 */
export function translateDuckError(msg: string, sql = ''): string {
  const first = msg.split('\n')[0];
  if (/Permission Error|disabled (by|through) configuration/i.test(first)) {
    return 'Aqui não dá para ler arquivos ou endereços de fora do Banco Aurora.';
  }
  if (/Out of Memory Error/i.test(first)) {
    return 'A consulta precisou de memória demais. Confira se um JOIN ou um FROM com vírgula não está multiplicando linhas.';
  }
  const ambigua = /Ambiguous reference to column name "([^"]+)"(?: \(use: "([^"]+)")?/i.exec(first);
  if (ambigua) {
    const exemplo = ambigua[2] ?? `a.${ambigua[1]}`;
    return `Erro na consulta (coluna ambígua): A coluna ${ambigua[1]} existe em mais de uma tabela da consulta; escreva o apelido antes dela, como ${exemplo}.`;
  }
  if (/Parser Error/i.test(first)) {
    const codigo = maskNonCode(sql);
    // JOIN sem ON nem USING: o DuckDB acusa um ")" que é do invólucro do runner, não de quem joga.
    if (/\bjoin\b/i.test(codigo) && !/\b(on|using)\b/i.test(codigo) && !/\b(cross|natural|positional)\s+join\b/i.test(codigo)) {
      return 'Erro na consulta (sintaxe): faltou o ON depois do JOIN. Diga qual coluna liga as tabelas, como ON k.cliente_id = c.id.';
    }
    return `Erro na consulta (sintaxe): ${first}`;
  }
  if (/Catalog Error/i.test(first)) return `Erro na consulta (tabela ou coluna não existe): ${first}`;
  if (/Binder Error/i.test(first)) return `Erro na consulta (nome ou agrupamento inválido): ${first}`;
  return `Erro na consulta: ${first}`;
}

/** Máximo de linhas que uma consulta de quem joga pode devolver (acima disso, quase sempre é um JOIN incompleto). */
export const LIMITE_RESULTADO = 100_000;
/** Até onde a trava conta as linhas de uma consulta que passou do limite, para dizer o total. */
const LIMITE_CONTAGEM = 10_000_000;

const milhar = (n: number) => n.toLocaleString('pt-BR');

export const MSG_UMA_CONSULTA = 'Envie só uma consulta por vez.';

/**
 * Roda uma consulta de quem joga com segurança e devolve tudo como texto.
 * `prepare`: se dado, a instrução é preparada antes de rodar; o DuckDB recusa preparar mais de uma instrução, então
 * nada roda se a guarda deixar passar uma segunda (defesa em profundidade).
 */
export async function runSelect(exec: Exec, input: string, prepare?: Prepare): Promise<QueryResult> {
  const g = checkUserSql(input);
  if (!g.ok) throw new QueryError(g.erro);
  // O LIMIT no invólucro guarda no máximo LIMITE_RESULTADO + 1 linhas: um produto acidental (FROM a, b sem WHERE)
  // para cedo em vez de materializar milhões de linhas (o que estoura a memória ou trava a conversão para texto).
  const sql = `CREATE OR REPLACE TEMP TABLE _r AS (SELECT * FROM (${g.sql}\n) LIMIT ${LIMITE_RESULTADO + 1})`;
  try {
    if (prepare) await prepare(sql);
    await exec(sql);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/multiple statements/i.test(msg)) throw new QueryError(MSG_UMA_CONSULTA);
    throw new QueryError(translateDuckError(msg, g.sql));
  }
  try {
    const n = Number((await exec('SELECT count(*) FROM _r')).rows[0][0]);
    if (n > LIMITE_RESULTADO) throw new QueryError(await mensagemDeLinhasDemais(exec, g.sql));
    const desc = await exec('SELECT column_name, column_type FROM (DESCRIBE _r)');
    const data = await exec('SELECT COLUMNS(*)::VARCHAR FROM _r');
    return {
      columns: desc.rows.map((r) => String(r[0])),
      types: desc.rows.map((r) => String(r[1])),
      rows: data.rows.map((r) => r.map((v) => (v === null || v === undefined ? null : String(v)))),
    };
  } finally {
    await exec('DROP TABLE IF EXISTS _r');
  }
}

/** Conta (até LIMITE_CONTAGEM) as linhas da consulta que passou do limite, sem materializá-las. */
async function mensagemDeLinhasDemais(exec: Exec, sql: string): Promise<string> {
  let total: string;
  try {
    const r = await exec(`SELECT count(*) FROM (SELECT 1 FROM (${sql}\n) LIMIT ${LIMITE_CONTAGEM + 1})`);
    const n = Number(r.rows[0][0]);
    total = n > LIMITE_CONTAGEM ? `mais de ${milhar(LIMITE_CONTAGEM)} de` : milhar(n);
  } catch {
    total = `mais de ${milhar(LIMITE_RESULTADO)}`;
  }
  return `Sua consulta gerou ${total} linhas. Um JOIN sem a condição completa multiplica linhas: confira o ON.`;
}

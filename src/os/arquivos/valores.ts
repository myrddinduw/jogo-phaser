import type { QueryResult, RunQuery } from '../../engine/types';

/** Coluna com mais valores distintos que isto não mostra a lista (não é um domínio pequeno, como segmento ou status). */
export const LIMITE_VALORES = 12;

const aspas = (c: string) => `"${c.replace(/"/g, '""')}"`;
const ehTexto = (tipo: string) => /^VARCHAR|^TEXT|^STRING/i.test(tipo);

/** Aviso abaixo da prévia: deixa claro que ela não é a tabela inteira. */
export function textoDaPrevia(mostradas: number, total: number): string {
  if (total === 0) return 'A tabela está vazia.';
  if (total <= mostradas) return total === 1 ? 'A única linha da tabela.' : `Todas as ${total} linhas da tabela.`;
  return `Primeiras ${mostradas} de ${total} linhas. Para ver tudo, consulte no Terminal.`;
}

/** Uma consulta que conta os valores distintos de cada coluna de texto; null se a tabela não tem texto. */
export function sqlContagemDistinta(tabela: string, colunas: { name: string; type: string }[]): string | null {
  const textos = colunas.filter((c) => ehTexto(c.type));
  if (textos.length === 0) return null;
  return `SELECT ${textos.map((c) => `count(DISTINCT ${aspas(c.name)}) AS ${aspas(c.name)}`).join(', ')} FROM ${tabela}`;
}

/** Colunas com 1 a LIMITE_VALORES valores distintos que se repetem (no máximo metade do número de linhas). */
export function colunasComPoucosValores(contagem: QueryResult, linhas: number, limite = LIMITE_VALORES): string[] {
  const linha = contagem.rows[0] ?? [];
  return contagem.columns.filter((_, i) => {
    const d = Number(linha[i]);
    return d >= 1 && d <= limite && d * 2 <= linhas;
  });
}

/** Valores distintos de uma coluna, sem NULL, em ordem; pede um a mais que o limite para saber se passou. */
export function sqlValoresDistintos(tabela: string, coluna: string, limite = LIMITE_VALORES): string {
  return `SELECT DISTINCT ${aspas(coluna)} FROM ${tabela} WHERE ${aspas(coluna)} IS NOT NULL ORDER BY 1 LIMIT ${limite + 1}`;
}

/** "Valores: 'a', 'b'" (aspas simples, como no SQL, para espaço e maiúscula aparecerem); null se vazio ou acima do limite. */
export function textoDosValores(valores: string[], limite = LIMITE_VALORES): string | null {
  if (valores.length === 0 || valores.length > limite) return null;
  return `Valores: ${valores.map((v) => `'${v}'`).join(', ')}`;
}

/** Texto dos valores de cada coluna de texto com domínio pequeno, calculado por consulta na base dada. */
export async function valoresDaTabela(
  tabela: string, colunas: { name: string; type: string }[], linhas: number, run: RunQuery,
): Promise<Record<string, string>> {
  const sql = sqlContagemDistinta(tabela, colunas);
  if (!sql) return {};
  const saida: Record<string, string> = {};
  for (const c of colunasComPoucosValores(await run(sql), linhas)) {
    const r = await run(sqlValoresDistintos(tabela, c));
    const txt = textoDosValores(r.rows.map((x) => String(x[0])));
    if (txt) saida[c] = txt;
  }
  return saida;
}

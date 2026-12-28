/**
 * Cópia "decorada" da base A, para os testes de anti-decoreba (casos em tests/content.test.ts, missões em
 * tests/missoes.test.ts). Sem GROUP BY, quem decora troca as regras do WHERE pelos ids que achou (a primeira coluna
 * do resultado precisa ser o `id`). Com GROUP BY isso não roda (a chave do grupo não é `id`, e o SELECT tem
 * agregações), então a cópia é a resposta da base A escrita à mão: um VALUES com as mesmas linhas, na mesma ordem.
 * Com JOIN também (o `id` sem apelido seria ambíguo e a primeira coluna nem sempre é o id da tabela filtrada), e
 * quando a primeira coluna não é `id` (tabelas das missões como `bruta_pix_carga` nem têm coluna `id`) e com WITH
 * (trilha expressa): o primeiro WHERE pode ser o da CTE, e trocá-lo pelos ids quebraria a consulta.
 */
export function copiaDecorada(sql: string, a: { columns: string[]; rows: (string | null)[][] }): string {
  if (!/\b(GROUP\s+BY|JOIN)\b/i.test(sql) && !/^\s*WITH\b/i.test(sql) && a.columns[0] === 'id') {
    const ids = a.rows.map((r) => r[0]).join(', ');
    return sql.replace(/WHERE[\s\S]*?(ORDER BY)/, `WHERE id IN (${ids})\n$1`);
  }
  const lit = (v: string | null) => (v === null ? 'NULL' : `'${v.replace(/'/g, "''")}'`);
  const cols = a.columns.map((n) => `"${n.replace(/"/g, '""')}"`);
  const linhas = a.rows.map((r, i) => `(${[String(i), ...r.map(lit)].join(', ')})`).join(', ');
  return `SELECT ${cols.join(', ')} FROM (VALUES ${linhas}) AS t(_n, ${cols.join(', ')}) ORDER BY CAST(_n AS INTEGER)`;
}

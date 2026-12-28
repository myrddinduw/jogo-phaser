// Trilha expressa, lote 1 (x-01 a x-04): cada número da história, da pergunta, das pistas e da explicação conferido
// no DuckDB na semente 1 (base de treino), e o padrão que o caso usa conferido também na semente 2. Os testes gerais
// (SQL roda, estabilidade, anti-decoreba, texto) ficam em tests/expressa.test.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import { expressaById } from '../src/content/index';
import type { Case } from '../src/content/schema';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner;
beforeAll(async () => {
  [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]);
}, 60000);

const caso = (id: string): Case => {
  const c = expressaById(id);
  if (!c) throw new Error(`caso ${id} não encontrado`);
  return c;
};
const texto = (c: Case) => [c.historia, c.pergunta, c.explicacao, ...c.pistas, ...c.dicas, ...(c.etapas ?? []).map((e) => e.pergunta)].join('\n');
const linhas = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows;
const oficial = (db: NodeRunner, id: string) => linhas(db, caso(id).consultaOficial!);

/** [caso, trecho do texto, consulta na semente 1, valor esperado (linhas serializadas com " | " e ", ")]. */
const NUMEROS: [string, string, string, string][] = [
  ['x-01', '5 cópias (ids 1096 a 1100)', `WITH n AS (SELECT t.id, ROW_NUMBER() OVER (PARTITION BY t.cartao_id, t.estabelecimento_id, t.data_compra, t.valor ORDER BY t.id) AS k FROM cartoes_transacoes t)
    SELECT COUNT(*), MIN(id), MAX(id) FROM n WHERE k > 1`, '5, 1096, 1100'],
  ['x-01', 'a 1099, por exemplo, repete a 392, do cartão 62, de R$ 93,93 em 29/08/2024',
    `SELECT o.id, o.cartao_id, o.valor, o.data_compra FROM cartoes_transacoes o JOIN cartoes_transacoes c ON c.cartao_id = o.cartao_id AND c.estabelecimento_id = o.estabelecimento_id
     AND c.data_compra = o.data_compra AND c.valor = o.valor AND c.id <> o.id WHERE c.id = 1099`, '392, 62, 93.93, 2024-08-29'],
  ['x-02', 'Porto Alegre lidera com 32 clientes', `SELECT a.nome, COUNT(*) FROM clientes c JOIN agencias a ON a.id = c.agencia_id GROUP BY a.nome ORDER BY 2 DESC, 1 LIMIT 1`, 'Agência Porto Alegre, 32'],
  ['x-02', 'Niterói e Rio de Janeiro empatam com 29', `SELECT a.nome FROM clientes c JOIN agencias a ON a.id = c.agencia_id GROUP BY a.nome HAVING COUNT(*) = 29 ORDER BY 1`, 'Agência Niterói | Agência Rio de Janeiro'],
  ['x-02', 'Recife, Salvador e São Paulo, com 27', `SELECT a.nome FROM clientes c JOIN agencias a ON a.id = c.agencia_id GROUP BY a.nome HAVING COUNT(*) = 27 ORDER BY 1`, 'Agência Recife | Agência Salvador | Agência São Paulo'],
  ['x-02', 'no RANK elas são 4ª', `SELECT DISTINCT posicao_rank, posicao_dense FROM (${'§x-02'}) q WHERE clientes = 27`, '4, 3'],
  ['x-02', 'Campinas, com 14, é 12ª no RANK e 8ª no DENSE_RANK', `SELECT nome, clientes, posicao_rank, posicao_dense FROM (${'§x-02'}) q WHERE nome = 'Agência Campinas'`, 'Agência Campinas, 14, 12, 8'],
  ['x-03', 'R$ 305.176,86 em fevereiro e caiu para R$ 243.525,04 em março: −20,2%', `SELECT mes, total, variacao_pct FROM (${'§x-03'}) q WHERE mes IN (2, 3) ORDER BY mes`, '2, 305176.86, 3.1 | 3, 243525.04, -20.2'],
  ['x-03', 'a maior queda do ano', `SELECT mes FROM (${'§x-03'}) q WHERE variacao_pct IS NOT NULL ORDER BY variacao_pct LIMIT 1`, '3'],
  ['x-03', 'A maior alta foi outubro, +26,7%', `SELECT mes, variacao_pct FROM (${'§x-03'}) q WHERE variacao_pct IS NOT NULL ORDER BY variacao_pct DESC LIMIT 1`, '10, 26.7'],
  ['x-04', 'fecha o ano em R$ 1.061.566,17', `SELECT SUM(valor) FROM cartoes_transacoes WHERE status = 'aprovada'`, '1061566.17'],
  ['x-04', 'em novembro estava em R$ 976.598,04', `SELECT mes, acumulado FROM (${'§x-04'}) q WHERE mes IN (11, 12) ORDER BY mes`, '11, 976598.04 | 12, 1061566.17'],
];

const ser = (rows: (string | null)[][]) => rows.map((r) => r.map((v) => v ?? 'NULL').join(', ')).join(' | ');
/** Troca §x-NN pela consulta oficial do caso (sem o ORDER BY final, que não vale dentro de subconsulta em todo banco). */
const expandir = (sql: string) => sql.replace(/§(x-\d{2})/g, (_, id: string) => caso(id).consultaOficial!.trim());

describe('trilha expressa, lote 1: números do texto na base de treino (semente 1)', () => {
  it.each(NUMEROS)('%s: "%s"', async (id, trecho, sql, esperado) => {
    expect(texto(caso(id))).toContain(trecho);
    expect(ser(await linhas(A, expandir(sql)))).toBe(esperado);
  });
});

describe('trilha expressa, lote 1: padrões nas sementes 1 e 2', () => {
  it('x-01: as cópias plantadas mudam entre as bases (5 na A, 7 na B), e cada uma tem a original de id menor', async () => {
    const [a, b] = [await oficial(A, 'x-01'), await oficial(B, 'x-01')];
    expect([a.length, b.length]).toEqual([5, 7]);
    for (const db of [A, B]) {
      const semOriginal = await linhas(db, `SELECT c.id FROM (${caso('x-01').consultaOficial}) c
        LEFT JOIN cartoes_transacoes o ON o.cartao_id = c.cartao_id AND o.data_compra = c.data_compra AND o.valor = c.valor AND o.id < c.id WHERE o.id IS NULL`);
      expect(semOriginal).toEqual([]);
    }
  });
  it('x-02: as duas bases têm empate no ranking (RANK pula, DENSE_RANK não)', async () => {
    for (const db of [A, B]) {
      const r = await oficial(db, 'x-02');
      expect(r).toHaveLength(12);
      expect(new Set(r.map((l) => l[2])).size).toBeLessThan(12);
      expect(Number(r[11][2])).toBeGreaterThan(Number(r[11][3]));
    }
  });
  it('x-03 e x-04: 12 meses nas duas bases; janeiro sem anterior; acumulado fecha no total do ano', async () => {
    for (const db of [A, B]) {
      const pix = await oficial(db, 'x-03');
      expect(pix.map((l) => l[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
      expect([pix[0][2], pix[0][3]]).toEqual([null, null]);
      const acc = await oficial(db, 'x-04');
      const total = (await linhas(db, "SELECT SUM(valor) FROM cartoes_transacoes WHERE status = 'aprovada'"))[0][0];
      expect(acc[11][2]).toBe(total);
      expect(Number(acc[10][2])).toBeLessThan(1_000_000);
      expect(Number(acc[11][2])).toBeGreaterThan(1_000_000);
    }
  });
});

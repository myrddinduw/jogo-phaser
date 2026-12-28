// Trilha expressa, lote 2 (x-05 a x-08): números do texto na semente 1 e padrões nas sementes 1 e 2. Também fixa a
// lista da trilha (8 casos, títulos e conceitos). Os testes gerais ficam em tests/expressa.test.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import { allExpressa, expressaById } from '../src/content/index';
import type { Case, EtapaSql } from '../src/content/schema';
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
/** Consulta oficial do caso (ou da última etapa). */
const sqlDe = (id: string) => {
  const c = caso(id);
  return c.etapas ? (c.etapas[c.etapas.length - 1] as EtapaSql).consultaOficial : c.consultaOficial!;
};
const ser = (rows: (string | null)[][]) => rows.map((r) => r.map((v) => v ?? 'NULL').join(', ')).join(' | ');
const expandir = (sql: string) => sql.replace(/§(x-\d{2})/g, (_, id: string) => sqlDe(id).trim());

/** [caso, trecho do texto, consulta na semente 1, valor esperado]. */
const NUMEROS: [string, string, string, string][] = [
  ['x-05', 'R$ 79.052,12 (junho) a R$ 127.948,63 (agosto)', `SELECT (SELECT mes FROM (§x-05) q ORDER BY total LIMIT 1), MIN(total), (SELECT mes FROM (§x-05) q ORDER BY total DESC LIMIT 1), MAX(total) FROM (§x-05) q`, '6, 79052.12, 8, 127948.63'],
  ['x-05', 'a partir de março, a média móvel fica entre R$ 92.045,61 e R$ 114.128,19', `SELECT MIN(media_3m), MAX(media_3m) FROM (§x-05) q WHERE mes >= 3`, '92045.61, 114128.19'],
  ['x-05', 'Março, por exemplo, tem média R$ 108.487,44 = (85.443,70 + 127.088,99 + 112.929,63) / 3', `SELECT string_agg(CAST(total AS VARCHAR), ', ' ORDER BY mes), MAX(CASE WHEN mes = 3 THEN media_3m END), ROUND((85443.70 + 127088.99 + 112929.63) / 3, 2) FROM (§x-05) q WHERE mes <= 3`, '85443.70, 127088.99, 112929.63, 108487.44, 108487.44'],
  ['x-06', 'Salvador tem a maior média por cliente: R$ 59.704,91, entre 24 clientes', `SELECT nome, clientes, media_por_cliente FROM (§x-06) q ORDER BY media_por_cliente DESC LIMIT 1`, 'Agência Salvador, 24, 59704.91'],
  ['x-06', 'Salvador daria R$ 40.940,51, porque os 24 clientes têm 35 contas ativas', `SELECT ROUND(AVG(k.saldo), 2), COUNT(*), COUNT(DISTINCT c.id) FROM clientes c JOIN contas k ON k.cliente_id = c.id JOIN agencias a ON a.id = c.agencia_id WHERE k.status = 'ativa' AND a.nome = 'Agência Salvador'`, '40940.51, 35, 24'],
  ['x-07', 'são 52 clientes no período (25 em 2023 e 27 em 2024), em 22 linhas', `SELECT SUM(novos_clientes), SUM(CASE WHEN ano = 2023 THEN novos_clientes END), SUM(CASE WHEN ano = 2024 THEN novos_clientes END), COUNT(*) FROM (§x-07) q`, '52, 25, 27, 22'],
  ['x-07', 'agosto e outubro de 2023 não aparecem', `SELECT string_agg(CAST(m AS VARCHAR), ', ' ORDER BY m) FROM range(1, 13) r(m) WHERE m NOT IN (SELECT mes FROM (§x-07) q WHERE ano = 2023)`, '8, 10'],
  ['x-07', 'janeiro daria 4 (2 de cada ano)', `SELECT string_agg(CAST(novos_clientes AS VARCHAR), ', ' ORDER BY ano), SUM(novos_clientes) FROM (§x-07) q WHERE mes = 1`, '2, 2, 4'],
  ['x-08', 'são 36 linhas, 3 por agência', `SELECT COUNT(*), COUNT(DISTINCT agencia_id), MIN(c), MAX(c) FROM (SELECT agencia_id, COUNT(*) OVER (PARTITION BY agencia_id) AS c FROM (§x-08) q) z`, '36, 12, 3, 3'],
  ['x-08', 'Na agência 3, os dois primeiros quase empatam: R$ 144.207,64 (cliente 160) e R$ 143.645,55 (cliente 99)', `SELECT cliente_id, renda_mensal FROM (§x-08) q WHERE agencia_id = 3 AND posicao <= 2 ORDER BY posicao`, '160, 144207.64 | 99, 143645.55'],
];

describe('trilha expressa, lote 2: números do texto na base de treino (semente 1)', () => {
  it.each(NUMEROS)('%s: "%s"', async (id, trecho, sql, esperado) => {
    expect(texto(caso(id))).toContain(trecho);
    expect(ser(await linhas(A, expandir(sql)))).toBe(esperado);
  });
});

describe('trilha expressa, lote 2: padrões nas sementes 1 e 2', () => {
  it('x-05: 12 meses; janeiro tem a média igual ao total (janela de 1 linha)', async () => {
    for (const db of [A, B]) {
      const r = await linhas(db, sqlDe('x-05'));
      expect(r).toHaveLength(12);
      expect(Number(r[0][2])).toBeCloseTo(Number(r[0][1]), 2);
    }
  });
  it('x-06: a média por cliente difere da média por conta em toda agência com cliente de mais de uma conta ativa', async () => {
    for (const db of [A, B]) {
      const r = await linhas(db, `SELECT p.nome, p.media_por_cliente, ROUND(AVG(k.saldo), 2) FROM (${sqlDe('x-06')}) p JOIN agencias a ON a.nome = p.nome
        JOIN clientes c ON c.agencia_id = a.id JOIN contas k ON k.cliente_id = c.id WHERE k.status = 'ativa' GROUP BY p.nome, p.media_por_cliente`);
      expect(r).toHaveLength(12);
      expect(r.some((l) => l[1] !== l[2])).toBe(true);
    }
  });
  it('x-07: nas duas bases, algum mês do período fica sem cadastro (a linha some)', async () => {
    for (const db of [A, B]) expect((await linhas(db, sqlDe('x-07'))).length).toBeLessThan(24);
  });
  it('x-08: 3 por agência nas duas bases (toda agência tem 3 clientes ou mais)', async () => {
    for (const db of [A, B]) expect(await linhas(db, sqlDe('x-08'))).toHaveLength(36);
  });
});

describe('trilha expressa: a lista', () => {
  it('8 casos, nesta ordem, com estes conceitos', () => {
    expect(allExpressa().map((c) => `${c.id} ${c.titulo}: ${c.conceitos.join(', ')}`)).toEqual([
      'x-01 Cópias da mesma compra: row-number, cte',
      'x-02 Ranking das agências: rank-dense-rank',
      'x-03 Pix mês a mês: lag-lead, cte',
      'x-04 Acumulado do ano no cartão: soma-acumulada, cte',
      'x-05 Média móvel dos depósitos: media-movel, cte',
      'x-06 Média por cliente, em dois passos: cte',
      'x-07 Novos clientes por mês: datas-por-mes',
      'x-08 As 3 maiores rendas de cada agência: top-n-por-grupo, row-number, cte',
    ]);
  });
});

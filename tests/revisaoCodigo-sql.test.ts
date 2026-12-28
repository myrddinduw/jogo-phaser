// Revisão de código de colega (content/revisao): o SQL de cada caso no DuckDB. A consulta de colega e a corrigida rodam
// nas sementes 1 e 2 e dão resultados diferentes; trocar só uma linha marcada já muda o resultado; trocar todas dá o
// resultado da corrigida; cada número do texto confere na semente 1. Formato, correção e telas: tests/revisaoCodigo.test.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { allRevisaoCodigo, revisaoCodigoById } from '../src/content/index';
import { aplicarTrocas } from '../src/content/revisaoCodigo';
import type { Case } from '../src/content/schema';
import { checkUserSql } from '../src/engine/guard';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner;
const casos = allRevisaoCodigo();
const lit = (v: string | number | null) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`);

beforeAll(async () => {
  [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]);
  // A mini-tabela do caso (r-06) fica criada nas duas bases durante o arquivo todo.
  for (const db of [A, B]) {
    for (const c of casos) {
      const t = c.tabela;
      if (!t) continue;
      await db.exec(`CREATE OR REPLACE TEMP TABLE ${t.nome} (${t.colunas.join(', ')})`);
      await db.exec(`INSERT INTO ${t.nome} VALUES ${t.linhas.map((r) => `(${r.map(lit).join(', ')})`).join(', ')}`);
    }
  }
}, 60000);
afterAll(async () => {
  for (const db of [A, B]) for (const c of casos) if (c.tabela) await db.exec(`DROP TABLE IF EXISTS ${c.tabela.nome}`);
});

/** Resultado como texto, sem depender da ordem das linhas (a consulta de colega pode ter ORDER BY com empate). */
const conjunto = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows.map((r) => JSON.stringify(r)).sort();
const ser = (rows: (string | null)[][]) => rows.map((r) => r.map((v) => v ?? 'NULL').join(', ')).join(' | ');
const rev = (c: Case) => c.revisao!;
const sementes: [string, () => NodeRunner][] = [['semente 1', () => A], ['semente 2', () => B]];

describe('revisão de código: SQL nas sementes 1 e 2', () => {
  it.each(casos.map((c) => [c.id, c] as [string, Case]))('%s: as duas consultas rodam, passam na guarda e dão resultados diferentes', async (_id, c) => {
    for (const sql of [rev(c).consultaColega, rev(c).consultaCorrigida]) expect(checkUserSql(sql).ok, sql).toBe(true);
    for (const [nome, db] of sementes) {
      const colega = await conjunto(db(), rev(c).consultaColega);
      const certa = await conjunto(db(), rev(c).consultaCorrigida);
      expect(certa.length, `${c.id} ${nome}`).toBeGreaterThan(0);
      expect(colega, `${c.id} ${nome}`).not.toEqual(certa);
    }
  });

  it.each(casos.map((c) => [c.id, c] as [string, Case]))('%s: trocar só uma linha marcada muda o resultado; trocar todas dá o da corrigida', async (_id, c) => {
    for (const [nome, db] of sementes) {
      const colega = await conjunto(db(), rev(c).consultaColega);
      for (const l of rev(c).linhas) {
        const so = aplicarTrocas(rev(c).consultaColega, [l]);
        expect(await conjunto(db(), so), `${c.id} linha ${l.linha} ${nome}`).not.toEqual(colega);
      }
      const todas = aplicarTrocas(rev(c).consultaColega, rev(c).linhas);
      expect(await conjunto(db(), todas), `${c.id} todas as trocas ${nome}`).toEqual(await conjunto(db(), rev(c).consultaCorrigida));
    }
  });

  it.each(casos.map((c) => [c.id, c] as [string, Case]))('%s: a corrigida dá o mesmo resultado com a ordem que ela mesma pede', async (_id, c) => {
    // ORDER BY com desempate na corrigida: rodar duas vezes dá a mesma sequência.
    const a = ser((await A.run(rev(c).consultaCorrigida)).rows);
    expect(ser((await A.run(rev(c).consultaCorrigida)).rows)).toBe(a);
  });
});

/** Texto onde os números aparecem: história, pergunta, dicas, explicação, comentários e "por que". */
const texto = (c: Case) => [c.historia, c.pergunta, c.explicacao, ...c.dicas, c.reflexao ?? '',
  ...rev(c).linhas.flatMap((l) => [...l.opcoes, ...Object.values(l.porQue)])].join('\n');
const caso = (id: string) => revisaoCodigoById(id)!;
const colega = (id: string) => rev(caso(id)).consultaColega;
const certa = (id: string) => rev(caso(id)).consultaCorrigida;

/** [caso, trecho do texto, consulta na semente 1, valor esperado (linhas com " | " e colunas com ", ")]. */
const NUMEROS: [string, string, string, string][] = [
  ['r-01', '97 clientes têm duas contas ativas', `SELECT COUNT(*) FROM (SELECT cliente_id FROM contas WHERE status = 'ativa' GROUP BY cliente_id HAVING COUNT(*) = 2) t`, '97'],
  ['r-01', 'a consulta revisada dá R$ 2.124.594,33; a soma certa é R$ 1.820.899,97',
    `SELECT a.renda_total, b.renda_total FROM (${colega('r-01')}) a JOIN (${certa('r-01')}) b ON b.segmento = a.segmento WHERE a.segmento = 'private'`, '2124594.33, 1820899.97'],
  ['r-02', 'a consulta revisada mostra 14 e 14; com a condição no ON, são 42 clientes, 14 com poupança',
    `SELECT a.clientes, a.com_poupanca, b.clientes, b.com_poupanca FROM (${colega('r-02')}) a JOIN (${certa('r-02')}) b ON b.uf = a.uf WHERE a.uf = 'SP'`, '14, 14, 42, 14'],
  ['r-03', 'a Agência São Paulo tem 35 contas e a de\nCampinas, 19',
    `SELECT a.nome, COUNT(*) FROM contas ct JOIN clientes c ON c.id = ct.cliente_id JOIN agencias a ON a.id = c.agencia_id WHERE a.uf = 'SP' GROUP BY a.nome ORDER BY a.nome`, 'Agência Campinas, 19 | Agência São Paulo, 35'],
  ['r-03', 'tenha 19 ou 40 contas',
    `SELECT MIN(n), MAX(n) FROM (SELECT COUNT(*) AS n FROM contas ct JOIN clientes c ON c.id = ct.cliente_id JOIN agencias a ON a.id = c.agencia_id WHERE a.uf IN ('RJ', 'SP') GROUP BY a.id) t`, '19, 40'],
  ['r-03', 'dá R$ 34.281,38, mas o saldo médio por conta de SP é R$ 35.732,48',
    `SELECT a.saldo_medio, b.saldo_medio FROM (${colega('r-03')}) a JOIN (${certa('r-03')}) b ON b.uf = a.uf WHERE a.uf = 'SP'`, '34281.38, 35732.48'],
  ['r-03', 'RJ, R$ 35.520,25 no lugar de R$ 35.707,20',
    `SELECT a.saldo_medio, b.saldo_medio FROM (${colega('r-03')}) a JOIN (${certa('r-03')}) b ON b.uf = a.uf WHERE a.uf = 'RJ'`, '35520.25, 35707.2'],
  ['r-03', 'RJ e SP são as únicas UFs com duas agências', `SELECT uf FROM agencias GROUP BY uf HAVING COUNT(*) = 2 ORDER BY uf`, 'RJ | SP'],
  ['r-04', '7 compras aprovadas não têm\nestabelecimento', `SELECT COUNT(*) FROM cartoes_transacoes WHERE status = 'aprovada' AND estabelecimento_id IS NULL`, '7'],
  ['r-04', 'em fevereiro, por exemplo, 68 no lugar de 70',
    `SELECT COUNT(estabelecimento_id), COUNT(*) FROM cartoes_transacoes WHERE status = 'aprovada' AND EXTRACT(MONTH FROM data_compra) = 2`, '68, 70'],
  ['r-04', 'cada mês vira até 6 linhas', `SELECT MAX(n) FROM (SELECT COUNT(DISTINCT parcelas) AS n FROM cartoes_transacoes WHERE status = 'aprovada' GROUP BY EXTRACT(MONTH FROM data_compra)) t`, '6'],
  ['r-04', 'uma compra em 6 vezes', `SELECT MAX(parcelas) FROM cartoes_transacoes`, '6'],
  ['r-04', 'aqui, 12', `SELECT COUNT(*) FROM (${certa('r-04')}) t`, '12'],
  ['r-05', 'no SMS, 21 aceites em 177 ofertas dão 11,9%, e a consulta mostra 11',
    `SELECT SUM(CASE WHEN o.aceita THEN 1 ELSE 0 END), COUNT(*), b.taxa_aceite, a.taxa_aceite FROM ofertas o JOIN (${colega('r-05')}) a ON a.canal = o.canal JOIN (${certa('r-05')}) b ON b.canal = o.canal WHERE o.canal = 'sms' GROUP BY a.taxa_aceite, b.taxa_aceite`, '21, 177, 11.9, 11'],
  ['r-05', '11,9% vira 11', `SELECT taxa_aceite FROM (${certa('r-05')}) t WHERE canal = 'sms'`, '11.9'],
  ['r-05', 'no e-mail, 7 no lugar\nde 7,4', `SELECT a.taxa_aceite, b.taxa_aceite FROM (${colega('r-05')}) a JOIN (${certa('r-05')}) b ON b.canal = a.canal WHERE a.canal = 'email'`, '7, 7.4'],
  ['r-06', 'amostra\n  com 10 acessos', `SELECT COUNT(*) FROM acessos_app_mini`, '10'],
  ['r-06', 'novembro tem 8 acessos (ids 2 a 9), mas a consulta revisada conta 4',
    `SELECT MIN(a.id), MAX(a.id), COUNT(*), (SELECT acessos FROM (${colega('r-06')}) x) FROM acessos_app_mini a WHERE a.momento >= '2024-11-01' AND a.momento < '2024-12-01'`, '2, 9, 8, 4'],
  ['r-06', 'o acesso das 00:00 entra e os das 08:15 e das 19:40 ficam de\n  fora',
    `SELECT strftime(a.momento, '%H:%M') FROM acessos_app_mini a WHERE CAST(a.momento AS DATE) = DATE '2024-11-30' ORDER BY a.momento`, '00:00 | 08:15 | 19:40'],
];

/**
 * Números do texto que não são dado da base (constantes de SQL, regras e exemplos genéricos), por caso, com o motivo.
 * Qualquer outro número do texto precisa estar num trecho de NUMEROS.
 */
const SEM_DADO: Record<string, string[]> = {
  'r-01': [],
  'r-02': [],
  'r-03': ['2'], // "com duas casas" / ROUND(…, 2): regra da pergunta
  'r-04': ['2024', '2'], // ano do relatório; "linhas 2 e 6" da dica (o 6 também é o máximo de parcelas, em NUMEROS)
  'r-05': ['100', '100.0', '1', '3', '0'], // constantes do SQL (100, 100.0, ELSE 0), ROUND(…, 1) e "linha 3" da dica
  'r-06': ['2024', '00', '1', '3', '31', '30', '11', '12', '01', '23', '59'], // datas e horas do enunciado e do SQL, "linhas 1 e 3"
};

describe('revisão de código: números do texto na semente 1', () => {
  it.each(NUMEROS)('%s: "%s"', async (id, trecho, sql, esperado) => {
    expect(texto(caso(id)).replace(/\s+/g, ' ')).toContain(trecho.replace(/\s+/g, ' '));
    expect(ser((await A.run(sql)).rows)).toBe(esperado);
  });

  it.each(casos.map((c) => [c.id, c] as [string, Case]))('%s: todo número do texto está em NUMEROS ou tem motivo em SEM_DADO', (id, c) => {
    const cobertos = NUMEROS.filter(([i]) => i === id).map(([, t]) => t.replace(/\s+/g, ' ')).join(' ');
    const achados = texto(c).match(/\d+(?:[.,]\d+)*/g) ?? [];
    const soltos = achados.filter((n) => !cobertos.includes(n) && !SEM_DADO[id].includes(n));
    expect([...new Set(soltos)], id).toEqual([]);
  });
});

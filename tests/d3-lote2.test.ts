// Distrito 3, lote 2 (d3-07 a d3-12): números das histórias e padrões plantados, conferidos no DuckDB.
// Semente 1 = base de treino (números do texto); semente 2 = base de conferência (os padrões mudam de valor).
import { beforeAll, describe, expect, it } from 'vitest';
import { casesOfDistrict } from '../src/content/index';
import { serializeRows, type Case } from '../src/content/schema';
import { createNodeRunner, type NodeRunner } from './node/duckNode';
import { compareResults } from '../src/engine/compare';

let A: NodeRunner, B: NodeRunner;
beforeAll(async () => {
  [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]);
});

const caso = (id: string): Case => {
  const c = casesOfDistrict(3).find((x) => x.id === id);
  if (!c) throw new Error(`caso ${id} não encontrado`);
  return c;
};
const texto = (c: Case) => [c.historia, c.pergunta, c.explicacao, ...(c.pistas ?? [])].join('\n');
const linhas = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows;
const LOTE = ['d3-07', 'd3-08', 'd3-09', 'd3-10', 'd3-11', 'd3-12'];
const TIPOS: Record<string, string> = {
  'd3-07': 'logica', 'd3-08': 'investigacao', 'd3-09': 'achar-erro', 'd3-10': 'investigacao', 'd3-11': 'logica', 'd3-12': 'achar-erro',
};
const CONCEITOS: Record<string, string[]> = {
  'd3-07': ['cardinalidade', 'left-join'], 'd3-08': ['left-join'], 'd3-09': ['left-join'],
  'd3-10': ['anti-join', 'left-join'], 'd3-11': ['anti-join'], 'd3-12': ['anti-join'],
};

describe('Distrito 3, lote 2: formato', () => {
  it('os 6 casos existem, com ordem = número, área, reflexão, conceitos e tipos do spec', () => {
    for (const id of LOTE) {
      const c = caso(id);
      expect(c.distrito, id).toBe(3);
      expect(c.ordem, id).toBe(Number(id.slice(3)));
      expect(c.tipo, id).toBe(TIPOS[id]);
      expect(c.conceitos, id).toEqual(CONCEITOS[id]);
      expect(c.area, id).toBe('cartoes');
      expect(c.reflexao, id).toBeTruthy();
      expect(c.dicas, id).toHaveLength(3);
    }
  });

  it('lógica com 90 s e ≥ 2 variantes; resposta certa em posições variadas no YAML', () => {
    for (const id of ['d3-07', 'd3-11']) {
      expect(caso(id).tempoLimite, id).toBe(90);
      expect(caso(id).variantes.length, id).toBeGreaterThanOrEqual(2);
    }
    const posicoes = ['d3-07', 'd3-11'].flatMap((id) => [caso(id).resposta!, ...caso(id).variantes.map((v) => v.resposta)]);
    expect(new Set(posicoes).size).toBeGreaterThanOrEqual(3);
    expect(caso('d3-07').resposta).not.toBe(caso('d3-11').resposta);
  });

  it('consultas com JOIN explícito e ON; subconsulta só na consulta_errada do d3-12', () => {
    for (const id of LOTE) {
      const c = caso(id);
      for (const q of [c.consultaOficial, c.consultaErrada].filter((x): x is string => !!x)) {
        expect(q, id).not.toMatch(/\bUSING\b|\bNATURAL\b|\bRIGHT\b|\bFULL\b|SELECT\s+\*|\bWITH\b/i);
        expect(q, id).not.toMatch(/\bFROM\s+\w+\s+\w+\s*,/i);
        const joins = q.match(/\bJOIN\b/gi)?.length ?? 0;
        expect(q.match(/\bON\b/gi)?.length ?? 0, id).toBeGreaterThanOrEqual(joins);
      }
      if (c.consultaOficial) expect(c.consultaOficial, id).not.toMatch(/\(\s*SELECT/i);
    }
    expect(caso('d3-12').consultaErrada).toMatch(/NOT IN \(SELECT/);
    for (const id of LOTE.filter((x) => x !== 'd3-12')) expect(caso(id).consultaErrada ?? '', id).not.toMatch(/\(\s*SELECT/i);
  });
});

describe('Distrito 3, lote 2: números e padrões (sementes 1 e 2)', () => {
  it('d3-07: respostas da pergunta e das 2 variantes conferidas com tabelas geradas (400, 420, 6)', async () => {
    const c = caso('d3-07');
    // 300 clientes e 400 contas; toda conta de um cliente e todo cliente com pelo menos 1 conta.
    const [[n, semConta]] = await linhas(A, `
      SELECT COUNT(*), (SELECT COUNT(*) FROM range(1, 301) cl(id) WHERE cl.id NOT IN (SELECT (i % 300) + 1 FROM range(400) r(i)))
      FROM range(1, 301) cl(id) JOIN (SELECT i AS id, (i % 300) + 1 AS cliente_id FROM range(400) r(i)) co ON co.cliente_id = cl.id`);
    expect([n, semConta]).toEqual(['400', '0']);
    expect(c.opcoes![c.resposta!]).toBe('400');
    expect(c.opcoes).toEqual(expect.arrayContaining(['300', '700', '120.000']));
    for (const x of ['300 clientes', '400 contas']) expect(c.historia + c.pergunta).toContain(x);

    // Variante 1: LEFT, 20 dos 300 clientes sem conta; as 400 contas ficam com os outros 280.
    const v1 = c.variantes[0];
    const [[n1]] = await linhas(A, `
      SELECT COUNT(*) FROM range(1, 301) cl(id)
      LEFT JOIN (SELECT i AS id, (i % 280) + 1 AS cliente_id FROM range(400) r(i)) co ON co.cliente_id = cl.id`);
    expect(n1).toBe('420');
    expect(v1.opcoes[v1.resposta]).toBe('420');
    for (const x of ['LEFT JOIN', '20', '400 contas']) expect(v1.pergunta).toContain(x);

    // Variante 2: Ana com 2 contas e 3 cartões; clientes JOIN contas JOIN cartoes.
    const v2 = c.variantes[1];
    const [[n2]] = await linhas(A, `
      SELECT COUNT(*) FROM (VALUES (1, 'Ana')) cl(id, nome)
      JOIN (VALUES (10, 1), (11, 1)) co(id, cliente_id) ON co.cliente_id = cl.id
      JOIN (VALUES (20, 1), (21, 1), (22, 1)) k(id, cliente_id) ON k.cliente_id = cl.id`);
    expect(n2).toBe('6');
    expect(v2.opcoes[v2.resposta]).toBe('6');
    for (const x of ['2 contas', '3 cartões']) expect(v2.pergunta).toContain(x);
    for (const conj of [c.opcoes!, ...c.variantes.map((v) => v.opcoes)]) expect(new Set(conj).size).toBe(conj.length);
  });

  it('d3-08: há cliente com 0 cartões e COUNT(*) daria 1 para ele (sementes 1 e 2)', async () => {
    const c = caso('d3-08');
    expect(c.correcao.antiDecoreba).toBe(true);
    const a = await linhas(A, c.consultaOficial!);
    const b = await linhas(B, c.consultaOficial!);
    expect(a).toHaveLength(19);
    expect(b).toHaveLength(28);
    expect(a.filter((r) => r[2] === '0').map((r) => r[0])).toEqual(['62', '160']);
    expect(b.filter((r) => r[2] === '0').length).toBeGreaterThanOrEqual(1);
    const comStar = c.consultaOficial!.replace('COUNT(k.id)', 'COUNT(*)');
    expect(comStar).not.toBe(c.consultaOficial);
    for (const [db, of] of [[A, a], [B, b]] as const) {
      const s = await linhas(db, comStar);
      const zeros = of.filter((r) => r[2] === '0').map((r) => r[0]);
      for (const id of zeros) expect(s.find((r) => r[0] === id)?.[2]).toBe('1');
    }
    // Com JOIN (INNER), os sem cartão somem: 17 linhas na semente 1.
    const inner = c.consultaOficial!.replace('LEFT JOIN', 'JOIN');
    expect(await linhas(A, inner)).toHaveLength(17);
    for (const x of ['19', '62', '160', '17']) expect(texto(c)).toContain(x);
  });

  it('d3-09: a errada perde exatamente os clientes sem cartão ativo', async () => {
    const c = caso('d3-09');
    const tam: Record<number, [number, number]> = { 1: [74, 85], 2: [56, 64] };
    for (const [s, db] of [[1, A], [2, B]] as const) {
      const errada = await linhas(db, c.consultaErrada!);
      const certa = await linhas(db, c.consultaOficial!);
      expect([errada.length, certa.length]).toEqual(tam[s]);
      const semAtivo = certa.filter((r) => r[2] === '0').map((r) => r[0]);
      const perdidos = certa.map((r) => r[0]).filter((id) => !errada.some((e) => e[0] === id));
      expect(perdidos).toEqual(semAtivo);
      // Quem ficou na errada tem a mesma contagem que na certa.
      for (const e of errada) expect(certa.find((r) => r[0] === e[0])).toEqual(e);
    }
    expect(c.consultaErrada!.split('\n')[c.linhaDoErro! - 1]).toMatch(/WHERE .*k\.status = 'ativo'/);
    expect(c.consultaOficial).toMatch(/LEFT JOIN cartoes k ON k\.cliente_id = c\.id AND k\.status = 'ativo'/);
    expect(c.consultaOficial).toMatch(/WHERE c\.segmento = 'alta_renda'/);
    for (const x of ['74', '85', '78']) expect(texto(c)).toContain(x);
  });

  it('d3-09: o conserto errado (OR k.status IS NULL) é recusado nas duas sementes', async () => {
    const c = caso('d3-09');
    const consertos = [
      c.consultaErrada!.replace("AND k.status = 'ativo'", "AND (k.status = 'ativo' OR k.status IS NULL)"),
      c.consultaErrada!.replace("AND k.status = 'ativo'", "AND (k.status = 'ativo' OR k.id IS NULL)"),
    ];
    // Tamanho do conserto errado: some quem só tem cartão bloqueado (7 na semente 1, 2 na semente 2).
    const tam: Record<number, number> = { 1: 78, 2: 62 };
    for (const q of consertos) {
      expect(q).not.toBe(c.consultaErrada);
      for (const [s, db] of [[1, A], [2, B]] as const) {
        const r = await db.run(q);
        expect(r.rows, `semente ${s}`).toHaveLength(tam[s]);
        expect(compareResults(r, await db.run(c.consultaOficial!), c.correcao).ok, `semente ${s}`).toBe(false);
      }
    }
  });

  it('d3-10: os clientes listados não têm cartão e são alta_renda; ids diferem entre as sementes', async () => {
    const c = caso('d3-10');
    // A cópia decorada (a lista da base A) falha na B: ids e tamanho mudam (o teste anti-decoreba de content.test.ts roda nele).
    expect(c.correcao.antiDecoreba).toBe(true);
    const ids = async (db: NodeRunner) => (await linhas(db, c.consultaOficial!)).map((r) => r[0]);
    const a = await ids(A);
    const b = await ids(B);
    expect(a).toEqual(['3', '113', '139', '196']);
    expect(b).toHaveLength(6);
    expect(b).not.toEqual(a);
    for (const [db, lista] of [[A, a], [B, b]] as const) {
      const confer = await linhas(db, `SELECT c.id, c.segmento, (SELECT COUNT(*) FROM cartoes k WHERE k.cliente_id = c.id) FROM clientes c WHERE c.id IN (${lista.join(', ')}) ORDER BY c.id`);
      expect(confer.map((r) => r[0])).toEqual(lista);
      for (const r of confer) expect([r[1], r[2]]).toEqual(['alta_renda', '0']);
    }
    expect(await linhas(A, "SELECT COUNT(*) FROM clientes WHERE segmento = 'alta_renda'")).toEqual([['85']]);
    // INNER JOIN + IS NULL não acha ninguém: quem não tem cartão já sumiu antes do WHERE.
    expect(await linhas(A, c.consultaOficial!.replace('LEFT JOIN', 'JOIN'))).toHaveLength(0);
    for (const x of ['85', '4']) expect(texto(c)).toContain(x);
  });

  it('d3-11: as 3 respostas são a saída real (NULL, NULL, false) e as opções não se repetem', async () => {
    const c = caso('d3-11');
    const conjuntos = [
      { pergunta: c.historia + c.pergunta, opcoes: c.opcoes!, resposta: c.resposta! },
      ...c.variantes.map((v) => ({ pergunta: v.pergunta, opcoes: v.opcoes, resposta: v.resposta })),
    ];
    const esperado = ['NULL', 'NULL', 'false'];
    expect(conjuntos).toHaveLength(3);
    for (const [i, k] of conjuntos.entries()) {
      const sql = k.pergunta.match(/SELECT [^\n]*\)/)?.[0];
      expect(sql, `conjunto ${i}`).toBeTruthy();
      const real = serializeRows(await linhas(A, sql!));
      expect(real).toBe(esperado[i]);
      expect(k.opcoes[k.resposta]).toBe(real);
      expect(new Set(k.opcoes).size).toBe(k.opcoes.length);
    }
    // Não repete o exemplo do cartão anti-join (7 NOT IN (1, 2, NULL)).
    expect(conjuntos.map((k) => k.pergunta).join('\n')).not.toContain('7 NOT IN (1, 2, NULL)');
  });

  it("d3-12: NOT IN devolve 0 linhas porque há estabelecimento_id NULL; LEFT … IS NULL devolve os sem compra", async () => {
    const c = caso('d3-12');
    for (const db of [A, B]) expect(await linhas(db, c.consultaErrada!)).toHaveLength(0);
    expect((await linhas(A, c.consultaOficial!)).map((r) => r[0])).toEqual(['1', '13', '16', '17', '20', '33']);
    expect((await linhas(B, c.consultaOficial!)).map((r) => r[0])).toEqual(['5', '7', '15', '18', '28', '31', '33']);
    for (const db of [A, B]) {
      expect(await linhas(db, 'SELECT COUNT(*) FROM cartoes_transacoes WHERE estabelecimento_id IS NULL')).toEqual([['7']]);
      // Sem os NULL na lista, o NOT IN acharia os mesmos estabelecimentos.
      const semNull = c.consultaErrada!.replace('FROM cartoes_transacoes)', 'FROM cartoes_transacoes WHERE estabelecimento_id IS NOT NULL)');
      expect(semNull).not.toBe(c.consultaErrada);
      expect(await linhas(db, semNull)).toEqual(await linhas(db, c.consultaOficial!));
    }
    expect(c.consultaErrada!.split('\n')[c.linhaDoErro! - 1]).toMatch(/NOT IN/);
    // Tirar os NULL da lista também conserta, e a correção aceita; então a pergunta não exige LEFT JOIN.
    expect(c.pergunta).not.toMatch(/com LEFT JOIN/);
    for (const x of ['6', '7']) expect(texto(c)).toContain(x);
  });
});

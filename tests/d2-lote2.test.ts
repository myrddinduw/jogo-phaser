// Distrito 2, lote 2 (d2-07 a d2-12): números das histórias e padrões plantados, conferidos no DuckDB.
// Semente 1 = base de treino (números do texto); semente 2 = base de conferência (os padrões mudam de valor).
import { beforeAll, describe, expect, it } from 'vitest';
import { casesOfDistrict } from '../src/content/index';
import type { Case } from '../src/content/schema';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner;
beforeAll(async () => {
  [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]);
});

const caso = (id: string): Case => {
  const c = casesOfDistrict(2).find((x) => x.id === id);
  if (!c) throw new Error(`caso ${id} não encontrado`);
  return c;
};
const texto = (c: Case) => [c.historia, c.pergunta, c.explicacao, ...(c.pistas ?? [])].join('\n');
const linhas = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows;
const LOTE = ['d2-07', 'd2-08', 'd2-09', 'd2-10', 'd2-11', 'd2-12'];

describe('Distrito 2, lote 2: formato', () => {
  it('os 6 casos existem, com ordem = número, área, reflexão e tipos do spec', () => {
    const tipos = { 'd2-07': 'prever-saida', 'd2-08': 'investigacao', 'd2-09': 'achar-erro', 'd2-10': 'investigacao', 'd2-11': 'investigacao', 'd2-12': 'logica' } as Record<string, string>;
    for (const id of LOTE) {
      const c = caso(id);
      expect(c.ordem, id).toBe(Number(id.slice(3)));
      expect(c.tipo, id).toBe(tipos[id]);
      expect(c.area, id).toBeTruthy();
      expect(c.reflexao, id).toBeTruthy();
      expect(c.dicas, id).toHaveLength(3);
    }
  });

  it('a resposta certa não fica sempre na mesma posição (caso e variantes)', () => {
    const posicoes = ['d2-07', 'd2-12'].flatMap((id) => [caso(id).resposta!, ...caso(id).variantes.map((v) => v.resposta)]);
    expect(new Set(posicoes).size).toBeGreaterThanOrEqual(3);
    expect(caso('d2-07').resposta).not.toBe(caso('d2-12').resposta);
  });

  it('d2-07 e d2-12 têm pelo menos 2 variantes; d2-12 com 90 s', () => {
    expect(caso('d2-07').variantes.length).toBeGreaterThanOrEqual(2);
    expect(caso('d2-12').variantes.length).toBeGreaterThanOrEqual(2);
    expect(caso('d2-12').tempoLimite).toBe(90);
  });
});

describe('Distrito 2, lote 2: números e padrões (sementes 1 e 2)', () => {
  it('d2-08: campanhas escolhidas diferem entre as sementes e a 6 nunca entra', async () => {
    const c = caso('d2-08');
    const ids = async (db: NodeRunner) => (await linhas(db, c.consultaOficial!)).map((r) => r[0]);
    expect(await ids(A)).toEqual(['4', '5', '7']);
    expect(await ids(B)).toEqual(['1', '5', '7']);
    // Sem o mínimo de 100 ofertas, a campanha 6 (12 ofertas, 50%) entraria: é o motivo do HAVING com duas condições.
    const semMinimo = 'SELECT campanha_id FROM ofertas GROUP BY campanha_id HAVING 100.0 * SUM(CASE WHEN aceita THEN 1 ELSE 0 END) / COUNT(*) > 10 ORDER BY campanha_id';
    expect((await linhas(A, semMinimo)).map((r) => r[0])).toEqual(['4', '5', '6', '7']);
    expect((await linhas(B, semMinimo)).map((r) => r[0])).toContain('6');
    expect(await linhas(A, 'SELECT COUNT(*), SUM(CASE WHEN aceita THEN 1 ELSE 0 END) FROM ofertas WHERE campanha_id = 6')).toEqual([['12', '6']]);
    expect(texto(c)).toContain('12 ofertas');
  });

  it('d2-09: a errada devolve 0 linhas e a certa os duplicados', async () => {
    const c = caso('d2-09');
    for (const db of [A, B]) expect(await linhas(db, c.consultaErrada!)).toHaveLength(0);
    const certaA = await linhas(A, c.consultaOficial!);
    const certaB = await linhas(B, c.consultaOficial!);
    expect(certaA.map((r) => `${r[0]}/${r[1]}`)).toEqual(['1/10', '2/250', '3/248', '7/282', '8/142', '8/268']);
    expect(certaB).toHaveLength(7);
    expect(certaA.every((r) => r[2] === '2')).toBe(true);
    expect(texto(c)).toContain('6 pares');
  });

  it('d2-10: 4 rendas inválidas e nenhuma faixa NULL', async () => {
    const c = caso('d2-10');
    const mapa = async (db: NodeRunner) => Object.fromEntries((await linhas(db, c.consultaOficial!)).map((r) => [String(r[0]), r[1]]));
    expect(await mapa(A)).toEqual({ 'inválida': '4', baixa: '74', 'média': '139', alta: '83' });
    const b = await mapa(B);
    expect(b['inválida']).toBe('4');
    expect(Object.keys(b)).not.toContain('null');
    // Sem o ELSE, as 83 rendas altas viram um grupo NULL.
    const semElse = c.consultaOficial!.replace(/\n\s*ELSE 'alta'/, '');
    expect(semElse).not.toContain("ELSE 'alta'");
    const r = await linhas(A, semElse);
    expect(r.find((x) => x[0] === null)?.[1]).toBe('83');
    for (const n of ['83', '4']) expect(texto(c)).toContain(n);
  });

  it('d2-11: taxas por campanha batem com a contagem manual (aceitas/ofertas)', async () => {
    const c = caso('d2-11');
    for (const db of [A, B]) {
      const oficial = await linhas(db, c.consultaOficial!);
      expect(oficial).toHaveLength(8);
      const tot = Object.fromEntries((await linhas(db, 'SELECT campanha_id, COUNT(*) FROM ofertas GROUP BY campanha_id')).map((r) => [r[0], Number(r[1])]));
      const ac = Object.fromEntries((await linhas(db, 'SELECT campanha_id, COUNT(*) FROM ofertas WHERE aceita GROUP BY campanha_id')).map((r) => [r[0], Number(r[1])]));
      for (const [id, ofertas, aceitas, taxa] of oficial) {
        expect(Number(ofertas)).toBe(tot[id!]);
        expect(Number(aceitas)).toBe(ac[id!]);
        expect(Number(taxa)).toBeCloseTo(Math.round((1000 * ac[id!]) / tot[id!]) / 10, 5);
      }
    }
    const a = await linhas(A, c.consultaOficial!);
    expect(a.find((r) => r[0] === '8')).toEqual(['8', '245', '14', '5.7']);
    expect(a.find((r) => r[0] === '7')).toEqual(['7', '139', '20', '14.4']);
    for (const n of ['245', '14', '5,7%', '12 ofertas', '50%']) expect(texto(c)).toContain(n);
    expect(a.find((r) => r[0] === '6')).toEqual(['6', '12', '6', '50.0']);
    expect(await linhas(A, 'SELECT nome FROM campanhas WHERE id = 8')).toEqual([['Pix Parcelado']]);
    // "No Postgres, 14 / 245 dá 0": o // do DuckDB faz a mesma divisão inteira.
    expect(c.explicacao).toContain('14 / 245 dá 0');
    expect((await linhas(A, 'SELECT 14 // 245'))[0][0]).toBe('0');
  });

  it('d2-12: média das taxas ≠ taxa geral (números do enunciado conferidos com SELECT de VALUES)', async () => {
    const c = caso('d2-12');
    const pct = (v: string | null) => `${Number(v).toFixed(1).replace('.', ',')}%`;
    const conta = async (valores: string) => (await linhas(A,
      `SELECT AVG(100.0 * aceitas / ofertas), 100.0 * SUM(aceitas) / SUM(ofertas) FROM (VALUES ${valores}) AS t(ofertas, aceitas)`))[0];
    const [media, geral] = await conta('(13, 7), (400, 20)');
    expect(pct(media)).toBe('29,4%');
    expect(pct(geral)).toBe('6,5%');
    expect(c.opcoes![c.resposta!]).toBe('6,5%');
    expect(c.opcoes).toContain('29,4%');
    for (const n of ['13 ofertas', '7 aceitas', '400 ofertas', '20 aceitas', '29,4%']) expect(c.historia + c.pergunta).toContain(n);

    const v1 = c.variantes[0];
    const [m1, g1] = await conta('(20, 10), (180, 18)');
    expect(Number(m1)).toBe(30);
    expect(`${Number(g1)}%`).toBe(v1.opcoes[v1.resposta]);
    expect(v1.pergunta).toContain('180 ofertas');

    const v2 = c.variantes[1];
    const [ticketMedio] = (await linhas(A, 'SELECT SUM(qtd * media) / SUM(qtd) FROM (VALUES (2, 1000), (98, 100)) AS t(qtd, media)'))[0];
    expect(`R$ ${Number(ticketMedio)}`).toBe(v2.opcoes[v2.resposta]);

    // Divisão inteira: no DuckDB "/" dá decimal; "//" imita o "/" entre inteiros do Postgres e do SQL Server.
    const v3 = c.variantes[2];
    expect(v3.pergunta).toMatch(/Postgres/);
    expect(v3.pergunta).toContain('SELECT 27 / 413 * 100');
    expect((await linhas(A, 'SELECT 27 // 413 * 100'))[0][0]).toBe(v3.opcoes[v3.resposta]);
    expect((await linhas(A, 'SELECT 27 * 100 // 413'))[0][0]).toBe('6');
    expect(Number((await linhas(A, 'SELECT 27 / 413 * 100'))[0][0])).toBeCloseTo(6.54, 2);
    expect(c.explicacao).toMatch(/Postgres/);
  });
});

// Distrito 2, lote 1 (d2-01 a d2-06): números citados nas histórias e explicações, conferidos na base de treino
// (semente 1) e, quando o caso usa um padrão plantado, também na base de conferência (semente 2).
import { beforeAll, describe, expect, it } from 'vitest';
import { casesOfDistrict } from '../src/content/index';
import { serializeRows, type MiniTabela } from '../src/content/schema';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner;
beforeAll(async () => {
  [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]);
});

const caso = (id: string) => {
  const c = casesOfDistrict(2).find((x) => x.id === id);
  if (!c) throw new Error(`caso ${id} não encontrado`);
  return c;
};
const linhas = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows;

async function rodarNaMini(t: MiniTabela, sql: string): Promise<string> {
  const lit = (v: string | number | null) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`);
  await A.exec(`CREATE OR REPLACE TEMP TABLE ${t.nome} (${t.colunas.join(', ')})`);
  try {
    if (t.linhas.length) await A.exec(`INSERT INTO ${t.nome} VALUES ${t.linhas.map((r) => `(${r.map(lit).join(', ')})`).join(', ')}`);
    return serializeRows((await A.run(sql)).rows);
  } finally {
    await A.exec(`DROP TABLE IF EXISTS ${t.nome}`);
  }
}

describe('Distrito 2, lote 1 (d2-01 a d2-06)', () => {
  it('os seis casos existem, em ordem 1..6, com área e reflexão', () => {
    const ids = ['d2-01', 'd2-02', 'd2-03', 'd2-04', 'd2-05', 'd2-06'];
    ids.forEach((id, i) => {
      const c = caso(id);
      expect(c.distrito).toBe(2);
      expect(c.ordem).toBe(i + 1);
      expect(c.reflexao, id).toBeTruthy();
    });
    expect(ids.map((id) => caso(id).tipo)).toEqual(['investigacao', 'prever-saida', 'investigacao', 'achar-erro', 'investigacao', 'dados-sujos']);
  });

  it('nenhuma consulta oficial do lote cita JOIN, subconsulta ou duas tabelas', () => {
    for (const id of ['d2-01', 'd2-03', 'd2-04', 'd2-05', 'd2-06']) {
      const sql = caso(id).consultaOficial!;
      expect(sql, id).not.toMatch(/\bJOIN\b|\(\s*SELECT\b|\bWITH\b/i);
      expect(sql.match(/\bFROM\b/gi), id).toHaveLength(1);
    }
  });

  it('d2-01: 388 contas ativas na semente 1 (R$ 13.933.192,48) e 399 na semente 2', async () => {
    expect(await linhas(A, caso('d2-01').consultaOficial!)).toEqual([['388', '13933192.48']]);
    expect((await linhas(B, caso('d2-01').consultaOficial!))[0][0]).toBe('399');
    expect(await linhas(A, "SELECT COUNT(*) FROM contas")).toEqual([['415']]);
  });

  it('d2-02: opção certa e 2 variantes são a saída real; COUNT(*), COUNT(x) e COUNT(DISTINCT x) dão 3 números diferentes', async () => {
    const c = caso('d2-02');
    const saida = await rodarNaMini(c.tabela!, c.consulta!);
    expect(saida).toBe(c.opcoes![c.resposta!]);
    expect(new Set(saida.split(', ')).size).toBe(3);
    expect(c.variantes).toHaveLength(2);
    for (const v of c.variantes) expect(await rodarNaMini(v.tabela!, v.consulta!)).toBe(v.opcoes[v.resposta]);
    // a certa não fica sempre na 1ª posição
    expect(new Set([c.resposta, ...c.variantes.map((v) => v.resposta)]).size).toBeGreaterThan(1);
  });

  it('d2-03: 8 campanhas; a 8 tem mais ofertas (245) e a 6 só 12, de 1.203 na semente 1', async () => {
    const r = await linhas(A, caso('d2-03').consultaOficial!);
    expect(r).toHaveLength(8);
    expect(r.find((x) => x[0] === '8')![1]).toBe('245');
    expect(r.find((x) => x[0] === '6')![1]).toBe('12');
    expect(r.reduce((s, x) => s + Number(x[1]), 0)).toBe(1203);
  });

  it('d2-04: errada dá 27 linhas e a certa 8', async () => {
    const c = caso('d2-04');
    for (const db of [A, B]) {
      expect(await linhas(db, c.consultaErrada!)).toHaveLength(27);
      expect(await linhas(db, c.consultaOficial!)).toHaveLength(8);
    }
  });

  it('d2-05: em pelo menos uma campanha COUNT(*) ≠ COUNT(DISTINCT cliente_id), nas sementes 1 e 2', async () => {
    for (const db of [A, B]) {
      const r = await linhas(db, caso('d2-05').consultaOficial!);
      expect(r.some((x) => x[1] !== x[2])).toBe(true);
    }
    // números da explicação (semente 1): 6 disparos a mais, campanha 8 com 245 ofertas para 243 clientes
    const r = await linhas(A, caso('d2-05').consultaOficial!);
    expect(r.reduce((s, x) => s + Number(x[1]) - Number(x[2]), 0)).toBe(6);
    expect(r.find((x) => x[0] === '8')!.slice(1)).toEqual(['245', '243']);
    expect(r.filter((x) => x[1] !== x[2]).map((x) => x[0])).toEqual(['1', '2', '3', '7', '8']);
  });

  it('d2-06: 6 CPFs repetidos nas sementes 1 e 2, com ids diferentes', async () => {
    const ids = async (db: NodeRunner) => (await linhas(db,
      'SELECT id FROM clientes WHERE cpf_mascarado IN (SELECT cpf_mascarado FROM clientes GROUP BY cpf_mascarado HAVING COUNT(*) > 1) ORDER BY id',
    )).map((x) => x[0]);
    for (const db of [A, B]) {
      const r = await linhas(db, caso('d2-06').consultaOficial!);
      expect(r).toHaveLength(6);
      expect(r.every((x) => x[1] === '2')).toBe(true);
    }
    const [ia, ib] = [await ids(A), await ids(B)];
    expect(ia).toHaveLength(12);
    expect(ia).not.toEqual(ib);
    // números da história e da explicação (semente 1): 300 cadastros, 294 CPFs diferentes; Bruno Almeida com ids 32 e 296
    expect(await linhas(A, 'SELECT COUNT(*), COUNT(DISTINCT cpf_mascarado) FROM clientes')).toEqual([['300', '294']]);
    const cpfBruno = await linhas(A, "SELECT DISTINCT cpf_mascarado FROM clientes WHERE id IN (32, 296) AND nome = 'Bruno Almeida'");
    expect(cpfBruno).toHaveLength(1);
    expect((await linhas(A, caso('d2-06').consultaOficial!)).map((x) => x[0])).toContain(cpfBruno[0][0]);
  });
});

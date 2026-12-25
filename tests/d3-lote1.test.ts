// Distrito 3, lote 1 (d3-01 a d3-06): números citados nas histórias e explicações, conferidos na base de treino
// (semente 1) e na de conferência (semente 2), e as respostas dos prever-saida rodadas nas duas mini-tabelas.
import { beforeAll, describe, expect, it } from 'vitest';
import { casesOfDistrict } from '../src/content/index';
import { serializeRows, type MiniTabela } from '../src/content/schema';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner;
beforeAll(async () => {
  [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]);
});

const caso = (id: string) => {
  const c = casesOfDistrict(3).find((x) => x.id === id);
  if (!c) throw new Error(`caso ${id} não encontrado`);
  return c;
};
const linhas = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows;

/** Cria as mini-tabelas (uma ou duas), roda a consulta e devolve a saída no texto das opções. */
async function rodarNasMinis(tabelas: (MiniTabela | undefined)[], sql: string): Promise<string> {
  const ts = tabelas.filter((t): t is MiniTabela => !!t);
  const lit = (v: string | number | null) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`);
  try {
    for (const t of ts) {
      await A.exec(`CREATE OR REPLACE TEMP TABLE ${t.nome} (${t.colunas.join(', ')})`);
      if (t.linhas.length) await A.exec(`INSERT INTO ${t.nome} VALUES ${t.linhas.map((r) => `(${r.map(lit).join(', ')})`).join(', ')}`);
    }
    return serializeRows((await A.run(sql)).rows);
  } finally {
    for (const t of ts) await A.exec(`DROP TABLE IF EXISTS ${t.nome}`);
  }
}

const soma = (r: (string | null)[][], col: number) => r.reduce((s, x) => s + Number(x[col]), 0);

describe('Distrito 3, lote 1 (d3-01 a d3-06)', () => {
  const ids = ['d3-01', 'd3-02', 'd3-03', 'd3-04', 'd3-05', 'd3-06'];

  it('os seis casos existem, em ordem 1..6, com área, reflexão e os tipos do spec', () => {
    ids.forEach((id, i) => {
      const c = caso(id);
      expect(c.distrito).toBe(3);
      expect(c.ordem).toBe(i + 1);
      expect(c.reflexao, id).toBeTruthy();
      expect(c.area, id).toBeTruthy();
    });
    expect(ids.map((id) => caso(id).tipo)).toEqual(['investigacao', 'prever-saida', 'investigacao', 'achar-erro', 'prever-saida', 'investigacao']);
    expect(ids.map((id) => caso(id).area)).toEqual(['cartoes', 'cartoes', 'cartoes', 'produtos', 'cartoes', 'cartoes']);
  });

  it('JOIN sempre com ON explícito e colunas com apelido nas consultas do lote', () => {
    for (const id of ids) {
      const c = caso(id);
      for (const sql of [c.consultaOficial, c.consultaErrada, c.consulta, ...c.variantes.map((v) => v.consulta)].filter((s): s is string => !!s)) {
        expect(sql, id).not.toMatch(/\bUSING\b|\bNATURAL\b|\bRIGHT\b|\bFULL\b|SELECT\s+\*|\(\s*SELECT\b|\bWITH\b/i);
        const joins = sql.match(/\bJOIN\b/gi)?.length ?? 0;
        expect(sql.match(/\bON\b/g)?.length ?? 0, id).toBe(joins);
        expect(sql, id).not.toMatch(/\bFROM\s+\w+(\s+\w+)?\s*,/i);
      }
    }
  });

  it('d3-01: linhas = ids e compras < linhas nas sementes 1 e 2', async () => {
    const sql = caso('d3-01').consultaOficial!;
    expect(await linhas(A, sql)).toEqual([['1617', '1617', '991']]);
    expect(await linhas(B, sql)).toEqual([['1792', '1792', '1057']]);
    // até 6 parcelas por compra (citado na explicação)
    expect(await linhas(A, 'SELECT MAX(n) FROM (SELECT transacao_id, COUNT(*) AS n FROM liquidacoes GROUP BY transacao_id) x')).toEqual([['6']]);
  });

  it('d3-02: opção certa e 2 variantes são a saída real, com respostas diferentes entre si', async () => {
    const c = caso('d3-02');
    expect(c.tabela2).toBeDefined();
    const saidas = [await rodarNasMinis([c.tabela, c.tabela2], c.consulta!)];
    expect(saidas[0]).toBe(c.opcoes![c.resposta!]);
    expect(c.variantes).toHaveLength(2);
    for (const v of c.variantes) {
      const s = await rodarNasMinis([v.tabela, v.tabela2], v.consulta!);
      expect(s).toBe(v.opcoes[v.resposta]);
      saidas.push(s);
    }
    expect(new Set(saidas).size).toBe(3);
    expect(saidas).toEqual(['10, Ana | 11, Ana', '10, Ana | 11, Ana | 12, NULL', 'Ana, 10 | Ana, 11 | Bia, NULL']);
  });

  it('d3-03: 8 categorias e soma das compras = aprovadas − compras sem estabelecimento', async () => {
    const sql = caso('d3-03').consultaOficial!;
    for (const [db, aprovadas, semEstab, total] of [[A, 990, 7, 983], [B, 1056, 7, 1049]] as const) {
      const r = await linhas(db, sql);
      expect(r).toHaveLength(8);
      expect(soma(r, 1)).toBe(total);
      expect(await linhas(db, "SELECT COUNT(*) FROM cartoes_transacoes WHERE status = 'aprovada'")).toEqual([[String(aprovadas)]]);
      expect(await linhas(db, "SELECT COUNT(*) FROM cartoes_transacoes WHERE status = 'aprovada' AND estabelecimento_id IS NULL")).toEqual([[String(semEstab)]]);
      expect(total).toBe(aprovadas - semEstab);
    }
    const r = await linhas(A, sql);
    expect(r.find((x) => x[0] === 'eletronicos')).toEqual(['eletronicos', '150', '444719.24']);
    expect(r.find((x) => x[0] === 'viagem')).toEqual(['viagem', '143', '352888.91']);
  });

  it('d3-04: errada roda, dá 3 linhas e contas diferentes da certa nas sementes 1 e 2', async () => {
    const c = caso('d3-04');
    const esperado = {
      1: { errada: ['85', '19', '191'], certa: ['124', '23', '261'] },
      2: { errada: ['64', '28', '203'], certa: ['92', '37', '288'] },
    };
    for (const [db, s] of [[A, 1], [B, 2]] as const) {
      const e = await linhas(db, c.consultaErrada!);
      const o = await linhas(db, c.consultaOficial!);
      expect(e.map((x) => x[0])).toEqual(['alta_renda', 'private', 'varejo']);
      expect(e.map((x) => x[1])).toEqual(esperado[s].errada);
      expect(o.map((x) => x[1])).toEqual(esperado[s].certa);
      // a errada dá uma "conta" por cliente: o número de clientes de cada segmento
      const cli = await linhas(db, "SELECT segmento, COUNT(*) FROM clientes WHERE segmento IN ('varejo', 'alta_renda', 'private') GROUP BY segmento ORDER BY segmento");
      expect(cli.map((x) => x[1])).toEqual(esperado[s].errada);
    }
    const o = await linhas(A, c.consultaOficial!);
    expect(o.find((x) => x[0] === 'private')).toEqual(['private', '23', '986321.12']);
    expect((await linhas(A, c.consultaErrada!)).find((x) => x[0] === 'private')).toEqual(['private', '19', '695273.61']);
  });

  it('d3-05: COUNT e SUM do JOIN 1:N diferem do da tabela de compras', async () => {
    const c = caso('d3-05');
    const saida = await rodarNasMinis([c.tabela, c.tabela2], c.consulta!);
    expect(saida).toBe(c.opcoes![c.resposta!]);
    expect(saida).toBe('4, 350');
    const semJoin = await rodarNasMinis([c.tabela], `SELECT COUNT(*), SUM(valor) FROM ${c.tabela!.nome}`);
    expect(semJoin).toBe('3, 230');
    expect(c.opcoes).toContain(semJoin);
    expect(c.variantes).toHaveLength(2);
    const vs: string[] = [];
    for (const v of c.variantes) {
      const s = await rodarNasMinis([v.tabela, v.tabela2], v.consulta!);
      expect(s).toBe(v.opcoes[v.resposta]);
      vs.push(s);
    }
    expect(vs).toEqual(['5, 430', '3, 4']);
  });

  it('d3-06: COUNT(*) > COUNT(DISTINCT cliente) em toda categoria e o JOIN com cartoes perde as compras órfãs', async () => {
    const sql = caso('d3-06').consultaOficial!;
    for (const [db, total, d303] of [[A, 980, 983], [B, 1046, 1049]] as const) {
      const r = await linhas(db, sql);
      expect(r).toHaveLength(8);
      for (const x of r) expect(Number(x[1]), x[0]!).toBeGreaterThan(Number(x[2]));
      expect(soma(r, 1)).toBe(total);
      const orfas = await linhas(db, "SELECT COUNT(*) FROM cartoes_transacoes t LEFT JOIN cartoes k ON k.id = t.cartao_id WHERE t.status = 'aprovada' AND t.estabelecimento_id IS NOT NULL AND k.id IS NULL");
      expect(Number(orfas[0][0])).toBe(d303 - total);
      expect(d303 - total).toBe(3);
    }
    expect((await linhas(A, sql)).find((x) => x[0] === 'eletronicos')).toEqual(['eletronicos', '149', '108']);
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { allCases } from '../src/content/index';
import { serializeRows, type Case } from '../src/content/schema';
import { compareResults } from '../src/engine/compare';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner;
beforeAll(async () => { [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]); });

const cases = allCases();
const withQuery = cases.filter((c) => c.consultaOficial);

describe('conteúdo', () => {
  it('existe pelo menos um caso e os ids são únicos', () => {
    expect(cases.length).toBeGreaterThan(0);
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  });

  it.each(withQuery.map((c) => [c.id, c] as [string, Case]))('%s: consulta oficial roda nas bases A e B', async (_id, c) => {
    for (const db of [A, B]) {
      const r = await db.run(c.consultaOficial!);
      if (!c.permiteVazio) expect(r.rows.length, `${c.id} vazio`).toBeGreaterThan(0);
    }
  });

  it.each(cases.filter((c) => c.tipo === 'achar-erro').map((c) => [c.id, c] as [string, Case]))('%s: a consulta errada dá resultado diferente', async (_id, c) => {
    const errada = await A.run(c.consultaErrada!);
    const certa = await A.run(c.consultaOficial!);
    expect(compareResults(errada, certa, c.correcao).ok).toBe(false);
    expect(c.linhaDoErro!).toBeLessThanOrEqual(c.consultaErrada!.split('\n').length);
  });

  it.each(cases.filter((c) => c.tipo === 'prever-saida').map((c) => [c.id, c] as [string, Case]))('%s: a opção certa é a saída real', async (_id, c) => {
    const t = c.tabela!;
    const lit = (v: string | number | null) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`);
    await A.exec(`CREATE OR REPLACE TEMP TABLE ${t.nome} (${t.colunas.join(', ')})`);
    if (t.linhas.length) await A.exec(`INSERT INTO ${t.nome} VALUES ${t.linhas.map((r) => `(${r.map(lit).join(', ')})`).join(', ')}`);
    const r = await A.run(c.consulta!);
    await A.exec(`DROP TABLE ${t.nome}`);
    expect(serializeRows(r.rows)).toBe(c.opcoes![c.resposta!]);
    expect(new Set(c.opcoes).size).toBe(c.opcoes!.length);
  });

  it.each(cases.filter((c) => c.tipo === 'montar-pecas').map((c) => [c.id, c] as [string, Case]))('%s: as peças certas formam a consulta oficial', async (_id, c) => {
    const montada = c.respostaPecas!.map((i) => c.pecas![i]).join(' ');
    const v = compareResults(await A.run(montada), await A.run(c.consultaOficial!), c.correcao);
    expect(v.problemas).toEqual([]);
  });
});

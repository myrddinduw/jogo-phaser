import { describe, expect, it } from 'vitest';
import { generateAurora } from '../src/data/aurora';
import { PREFIXOS, setorTables } from '../src/data/setores/index';
import { auroraToSql } from '../src/data/toSql';
import { SETORES } from '../src/selecao/cases';
import { createNodeRunner } from './node/duckNode';

describe('bases de setor', () => {
  it.each(SETORES.map((s) => [s]))('%s: determinística, muda com a semente, tabelas com prefixo, até 2.000 linhas, colunas coerentes', (s) => {
    expect(auroraToSql(setorTables(s, 1))).toBe(auroraToSql(setorTables(s, 1)));
    expect(auroraToSql(setorTables(s, 1))).not.toBe(auroraToSql(setorTables(s, 2)));
    const aurora = new Set(generateAurora(1).map((t) => t.name));
    for (const t of setorTables(s, 1)) {
      expect(t.name.startsWith(PREFIXOS[s]), t.name).toBe(true);
      expect(aurora.has(t.name)).toBe(false);
      expect(t.rows.length, t.name).toBeGreaterThan(0);
      expect(t.rows.length, t.name).toBeLessThanOrEqual(2000);
      for (const r of t.rows) expect(r.length, t.name).toBe(t.columns.length);
    }
  });

  it('o banco usa clientes do Aurora: todo cliente_id de ban_emprestimos existe em clientes', () => {
    const ids = new Set(generateAurora(2).find((t) => t.name === 'clientes')!.rows.map((r) => r[0]));
    for (const r of setorTables('banco', 2)[0].rows) expect(ids.has(r[1])).toBe(true);
  });

  it('locação: um carro nunca tem duas locações ao mesmo tempo e nada passa de 31/03', () => {
    for (const seed of [1, 2]) {
      const [, loc] = setorTables('locacao', seed);
      const ocupado = new Set<string>();
      for (const [, carro, data, dias] of loc.rows) {
        const d0 = Number(String(data).slice(8));
        expect(d0 + Number(dias) - 1).toBeLessThanOrEqual(31);
        for (let d = d0; d < d0 + Number(dias); d++) {
          expect(ocupado.has(`${carro}|${d}`)).toBe(false);
          ocupado.add(`${carro}|${d}`);
        }
      }
    }
  });
});

describe('DuckDB em Node com tabelas extras', () => {
  it('carrega as tabelas extras junto com o Aurora, embaralha também as extras, e a trava continua valendo', async () => {
    const extra = setorTables('telecom', 1);
    const [a, emb] = await Promise.all([createNodeRunner(1, { extra }), createNodeRunner(1, { extra, embaralhar: 99 })]);
    const sql = 'SELECT count(*) AS n, sum(cancelou) AS c FROM tel_clientes';
    expect((await a.run(sql)).rows).toEqual((await emb.run(sql)).rows);
    expect((await a.run('SELECT count(*) FROM clientes')).rows[0][0]).toBe('300');
    const ordemA = (await a.run('SELECT id FROM tel_clientes LIMIT 5')).rows;
    const ordemEmb = (await emb.run('SELECT id FROM tel_clientes LIMIT 5')).rows;
    expect(ordemA).not.toEqual(ordemEmb);
    expect(extra[1].rows[0][0]).toBe(1); // embaralhar não mexe no array de quem chamou
    await expect(a.exec("SET enable_external_access = true")).rejects.toThrow();
  });
});

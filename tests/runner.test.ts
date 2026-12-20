import { beforeAll, describe, expect, it } from 'vitest';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let db: NodeRunner;
beforeAll(async () => { db = await createNodeRunner(1); });

describe('runSelect (DuckDB)', () => {
  it('converte tudo para texto e mantém NULL', async () => {
    const r = await db.run("SELECT NULL AS a, DATE '2024-01-02' AS d, 10.50::DECIMAL(12,2) AS v");
    expect(r.columns).toEqual(['a', 'd', 'v']);
    expect(r.rows).toEqual([[null, '2024-01-02', '10.50']]);
  });
  it('preserva a ordem do ORDER BY', async () => {
    const r = await db.run('SELECT id FROM agencias ORDER BY id DESC LIMIT 3');
    expect(r.rows).toEqual([['12'], ['11'], ['10']]);
  });
  it('recusa comandos e o banco continua intacto', async () => {
    await expect(db.run('DROP TABLE clientes')).rejects.toThrow(/SELECT/);
    await expect(db.run('SELECT 1; DROP TABLE clientes')).rejects.toThrow();
    const r = await db.run('SELECT count(*) FROM clientes');
    expect(r.rows).toEqual([['300']]);
  });
  it('traduz erro de sintaxe mantendo a mensagem original', async () => {
    await expect(db.run('SELECT nome FROM WHERE')).rejects.toThrow(/Erro na consulta/);
  });
});

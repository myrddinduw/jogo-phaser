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
  it('consulta com string E\'...\' ou comentário aninhado não roda um DELETE escondido', async () => {
    const ataques = [
      "SELECT E'\\'') ; DELETE FROM clientes WHERE id > 10; SELECT (''",
      "SELECT (1 /* /* */ ' */ ) ) ; DELETE FROM clientes WHERE id > 10; SELECT (1 -- '",
    ];
    for (const sql of ataques) await expect(db.run(sql)).rejects.toThrow(/uma consulta/);
    expect((await db.run('SELECT count(*) FROM clientes')).rows).toEqual([['300']]);
  });
  it('traduz erro de sintaxe mantendo a mensagem original', async () => {
    await expect(db.run('SELECT nome FROM WHERE')).rejects.toThrow(/Erro na consulta/);
  });
});

describe('segurança do DuckDB (emenda 20/12)', () => {
  it('recusa ler arquivos ou endereços de fora, com mensagem educativa', async () => {
    await expect(db.run("SELECT * FROM read_csv('https://example.com/x.csv')"))
      .rejects.toThrow('Aqui não dá para ler arquivos ou endereços de fora do Banco Aurora.');
    await expect(db.run("SELECT * FROM read_csv('/etc/passwd')"))
      .rejects.toThrow('Aqui não dá para ler arquivos ou endereços de fora do Banco Aurora.');
  });
  it('a configuração fica travada', async () => {
    await expect(db.exec('SET threads = 1')).rejects.toThrow(/locked/);
    await expect(db.exec('SET enable_external_access = true')).rejects.toThrow(/locked/);
  });
  it('não carrega extensões', async () => {
    await expect(db.exec('LOAD httpfs')).rejects.toThrow(/disabled/);
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { LIMITE_RESULTADO, translateDuckError } from '../src/engine/runner';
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

describe('trava de linhas e erros de JOIN (Distrito 3)', () => {
  const MSG_TRAVA = /^Sua consulta gerou 160\.000 linhas\. Um JOIN sem a condição completa multiplica linhas: confira o ON\.$/;
  it('consulta com mais de LIMITE_RESULTADO linhas dá erro amigável e não devolve linhas', async () => {
    expect(LIMITE_RESULTADO).toBe(100_000);
    await expect(db.run('SELECT a.range AS x, b.range AS y FROM range(400) a, range(400) b')).rejects.toThrow(MSG_TRAVA);
    // A tabela temporária foi apagada e o banco segue respondendo.
    expect((await db.exec("SELECT count(*) FROM duckdb_tables() WHERE table_name = '_r'")).rows[0][0]).toBe(0n);
    expect((await db.run('SELECT count(*) FROM clientes')).rows).toEqual([['300']]);
  });
  it('consulta logo abaixo do limite roda', async () => {
    const r = await db.run('SELECT a.range AS x, b.range AS y FROM range(400) a, range(250) b ORDER BY x DESC, y DESC');
    expect(r.rows).toHaveLength(LIMITE_RESULTADO);
    expect(r.rows[0]).toEqual(['399', '249']);
    expect(r.rows[LIMITE_RESULTADO - 1]).toEqual(['0', '0']);
  });
  it('produto acidental de tabelas do Aurora para em poucos segundos, com o total de linhas', async () => {
    const t0 = performance.now();
    await expect(db.run('SELECT * FROM transacoes t, clientes c')).rejects.toThrow(/^Sua consulta gerou 1\.801\.500 linhas\./);
    await expect(db.run('SELECT * FROM transacoes t, clientes c ORDER BY t.valor, c.nome')).rejects.toThrow(/1\.801\.500 linhas/);
    // 6.005 × 6.005 × 300: nem materializa nem conta tudo.
    await expect(db.run('SELECT * FROM transacoes a, transacoes b, clientes c')).rejects.toThrow(/^Sua consulta gerou mais de 10\.000\.000 de linhas\./);
    expect(performance.now() - t0).toBeLessThan(15_000);
  });
  it('self-join abaixo do limite roda e mantém id e id_1', async () => {
    const r = await db.run('SELECT a.id, b.id FROM transacoes a JOIN transacoes b ON a.conta_id = b.conta_id');
    expect(r.rows).toHaveLength(92_257);
    expect(r.columns).toEqual(['id', 'id_1']);
  });
  it('Ambiguous reference ganha a dica do apelido', async () => {
    const e = await db.run('SELECT id FROM clientes c JOIN contas k ON k.cliente_id = c.id').catch((x: Error) => x);
    expect(e).toBeInstanceOf(Error);
    const msg = (e as Error).message;
    expect(msg).toContain('Erro na consulta (coluna ambígua): a coluna id existe em mais de uma tabela da consulta');
    expect(msg).toMatch(/escreva o apelido antes dela, como (c|k)\.id\./);
    expect(msg).not.toMatch(/Ambiguous/);
  });
  it('JOIN sem ON ganha a dica do ON', async () => {
    await expect(db.run('SELECT c.nome FROM clientes c JOIN contas k')).rejects.toThrow(
      'Erro na consulta (sintaxe): faltou o ON depois do JOIN. Diga qual coluna liga as tabelas, como ON k.cliente_id = c.id.',
    );
    // Com ON, o erro de sintaxe comum continua igual.
    await expect(db.run('SELECT c.nome FROM clientes c JOIN contas k ON')).rejects.toThrow(/^Erro na consulta \(sintaxe\): Parser Error/);
    // JOIN só dentro de texto ou comentário não conta.
    await expect(db.run("SELECT 'join' FROM WHERE")).rejects.toThrow(/Parser Error/);
  });
  it('falta de memória vira mensagem para quem joga', () => {
    expect(translateDuckError('Out of Memory Error: could not allocate block of size 256.0 KiB (3.1 GiB/3.1 GiB used)')).toBe(
      'A consulta precisou de memória demais. Confira se um JOIN ou um FROM com vírgula não está multiplicando linhas.',
    );
  });
});

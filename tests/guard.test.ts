import { describe, expect, it } from 'vitest';
import { checkUserSql } from '../src/engine/guard';

describe('checkUserSql', () => {
  it('aceita SELECT com ; final e maiúsculas misturadas', () => {
    const r = checkUserSql('select nome FROM clientes;  ');
    expect(r).toEqual({ ok: true, sql: 'select nome FROM clientes' });
  });
  it('aceita comentários antes e WITH', () => {
    expect(checkUserSql('-- minha consulta\nSELECT 1').ok).toBe(true);
    expect(checkUserSql('/* x */ WITH a AS (SELECT 1) SELECT * FROM a').ok).toBe(true);
  });
  it('aceita ; dentro de texto', () => {
    expect(checkUserSql("SELECT 'a;b' AS x").ok).toBe(true);
  });
  it('recusa comandos que alteram o banco', () => {
    for (const s of ['DROP TABLE clientes', 'DELETE FROM clientes', 'CREATE TABLE x (a INT)', 'UPDATE contas SET saldo = 0']) {
      const r = checkUserSql(s);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro).toMatch(/SELECT/);
    }
  });
  it('recusa duas instruções', () => {
    const r = checkUserSql('SELECT 1; SELECT 2');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatch(/uma consulta/);
  });
  it('recusa texto vazio', () => {
    expect(checkUserSql('  -- nada\n').ok).toBe(false);
  });
});

describe('checkUserSql: strings e comentários que o DuckDB entende', () => {
  const ATAQUES = [
    "SELECT E'\\'') ; DELETE FROM clientes WHERE id > 10; SELECT (''",
    "SELECT e'\\'') ; DELETE FROM clientes WHERE id > 10; SELECT (''",
    "SELECT 1E'\\'') ; DELETE FROM clientes WHERE id > 10; SELECT (''",
    "SELECT $$ ' $$) ; DELETE FROM clientes WHERE id > 10; SELECT (' '",
    "SELECT $x$ ' $x$) ; DELETE FROM clientes WHERE id > 10; SELECT (' '",
    "SELECT (1 /* /* */ ' */ ) ) ; DELETE FROM clientes WHERE id > 10; SELECT (1 -- '",
  ];
  it.each(ATAQUES)('recusa a segunda instrução escondida: %s', (sql) => {
    const r = checkUserSql(sql);
    expect(r.ok).toBe(false);
  });
  it('strings normais com ; e \\ continuam aceitas', () => {
    for (const s of [
      "SELECT 'a;b' AS x", "SELECT 'C:\\pasta\\' AS caminho, 'x;y' AS y", "SELECT E'a\\'b;c' AS x", "SELECT e'\\\\' AS barra",
      "SELECT $$a;b$$ AS x", "SELECT $t$x;$$y$t$ AS x", "SELECT 1 /* /* ; */ ; */ AS x", "SELECT nomeE'x' FROM t",
      "SELECT 'it''s; ok' AS x;",
    ]) {
      expect(checkUserSql(s), s).toMatchObject({ ok: true });
    }
  });
  it('identificador terminado em E não abre string com escape', () => {
    // para o DuckDB, nomeE é um identificador e '\' é uma string comum; o ; seguinte está fora da string
    expect(checkUserSql("SELECT nomeE'\\' ; DELETE FROM clientes; SELECT '").ok).toBe(false);
  });
});

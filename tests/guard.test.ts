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

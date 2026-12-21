import { describe, expect, it } from 'vitest';
import { PORTABILITY_NOTES, portabilityNotes } from '../src/engine/portability';

describe('portabilityNotes', () => {
  it('avisa QUALIFY', () => {
    expect(
      portabilityNotes('SELECT * FROM contas QUALIFY ROW_NUMBER() OVER (PARTITION BY cliente_id ORDER BY saldo) = 1'),
    ).toEqual([PORTABILITY_NOTES.qualify]);
  });
  it('avisa GROUP BY ALL, com espaços e quebras de linha variados', () => {
    expect(portabilityNotes('SELECT uf, COUNT(*) FROM clientes group   by\n all')).toEqual([PORTABILITY_NOTES.groupByAll]);
  });
  it('não confunde GROUP BY comum com GROUP BY ALL', () => {
    expect(portabilityNotes('SELECT uf, COUNT(*) FROM clientes GROUP BY uf')).toEqual([]);
    expect(portabilityNotes('SELECT allx, COUNT(*) FROM t GROUP BY allx')).toEqual([]);
  });
  it('avisa ILIKE', () => {
    expect(portabilityNotes("SELECT * FROM clientes WHERE nome ilike '%ana%'")).toEqual([PORTABILITY_NOTES.ilike]);
  });
  it('avisa ::', () => {
    expect(portabilityNotes('SELECT saldo::INTEGER FROM contas')).toEqual([PORTABILITY_NOTES.cast]);
  });
  it('avisa COLUMNS(', () => {
    expect(portabilityNotes("SELECT COLUMNS('sal.*') FROM contas")).toEqual([PORTABILITY_NOTES.columns]);
    expect(portabilityNotes('SELECT columns (*) FROM contas')).toEqual([PORTABILITY_NOTES.columns]);
  });
  it('avisa LIMIT', () => {
    expect(portabilityNotes('SELECT * FROM contas ORDER BY saldo DESC LIMIT 5')).toEqual([PORTABILITY_NOTES.limit]);
  });
  it('usa palavra inteira', () => {
    expect(portabilityNotes('SELECT limite, qualifyx, ilike_col, columns_x FROM t')).toEqual([]);
  });
  it('não avisa padrões dentro de strings', () => {
    expect(portabilityNotes("SELECT 'a::b', 'qualify', 'group by all', 'it''s LIMIT 1' FROM t")).toEqual([]);
  });
  it('não avisa padrões dentro de identificadores entre aspas duplas', () => {
    expect(portabilityNotes('SELECT "limit", "a::b" FROM t')).toEqual([]);
  });
  it('não avisa padrões dentro de comentários', () => {
    expect(portabilityNotes('-- LIMIT 10 e a::b\nSELECT 1 /* QUALIFY\n ILIKE */')).toEqual([]);
  });
  it('consulta portátil comum devolve lista vazia', () => {
    expect(
      portabilityNotes(
        "SELECT c.nome, CAST(SUM(t.valor) AS INTEGER) AS total FROM clientes c JOIN transacoes t ON t.cliente_id = c.id WHERE LOWER(c.cidade) LIKE '%paulo%' GROUP BY c.nome HAVING COUNT(*) > 1 ORDER BY total DESC",
      ),
    ).toEqual([]);
  });
  it('não repete nota e mantém a ordem de aparição', () => {
    expect(portabilityNotes('SELECT a::INT, b::TEXT FROM t LIMIT 1 UNION ALL SELECT 1, 2 FROM t QUALIFY x LIMIT 2')).toEqual([
      PORTABILITY_NOTES.cast,
      PORTABILITY_NOTES.limit,
      PORTABILITY_NOTES.qualify,
    ]);
  });
  it('opts.ignorar omite notas já mostradas', () => {
    expect(portabilityNotes('SELECT a::INT FROM t LIMIT 1', { ignorar: ['limit'] })).toEqual([PORTABILITY_NOTES.cast]);
  });
  it('as notas falam com "você"', () => {
    expect(PORTABILITY_NOTES.qualify).toBe('QUALIFY é do DuckDB. Em outros bancos, use uma subconsulta ou CTE com ROW_NUMBER().');
  });
});

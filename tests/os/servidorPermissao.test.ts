import { describe, expect, it } from 'vitest';
import { tabelasCitadas } from '../../src/engine/tabelasCitadas';
import { erroDePermissao, tabelasSemPermissao } from '../../src/os/servidor/permissao';
import { emptyProgress, type Progress } from '../../src/progress/model';

const resolver = (p: Progress, id: string): Progress => ({
  ...p, records: { ...p.records, [id]: { caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, versaoRegra: 2,
    solvedAt: '2026-12-26T12:00:00Z', updatedAt: '2026-12-26T12:00:00Z' } },
});
const MSG = 'Sem permissão de leitura em tratada_clientes_contato. O acesso depende do pedido no Portal de Dados.';

describe('tabelasCitadas (extrator de tabelas da consulta)', () => {
  const nomes = ['tratada_clientes_contato', 'controle_cargas', 'clientes'];
  it('acha as tabelas citadas como identificador, sem caixa, com aspas duplas e com esquema', () => {
    expect(tabelasCitadas('SELECT * FROM tratada_clientes_contato', nomes)).toEqual(['tratada_clientes_contato']);
    expect(tabelasCitadas('select uf from TRATADA_CLIENTES_CONTATO t join clientes c on c.id = t.cliente_id', nomes))
      .toEqual(['tratada_clientes_contato', 'clientes']);
    expect(tabelasCitadas('SELECT * FROM "tratada_clientes_contato"', nomes)).toEqual(['tratada_clientes_contato']);
    expect(tabelasCitadas('SELECT * FROM main.tratada_clientes_contato', nomes)).toEqual(['tratada_clientes_contato']);
    expect(tabelasCitadas('WITH x AS (SELECT * FROM tratada_clientes_contato) SELECT * FROM x', nomes)).toEqual(['tratada_clientes_contato']);
  });
  it('ignora strings, comentários e nomes que só contêm a tabela', () => {
    expect(tabelasCitadas("SELECT 'tratada_clientes_contato' AS t", nomes)).toEqual([]);
    expect(tabelasCitadas('-- tratada_clientes_contato\nSELECT 1', nomes)).toEqual([]);
    expect(tabelasCitadas('/* tratada_clientes_contato /* aninhado */ */ SELECT 1', nomes)).toEqual([]);
    expect(tabelasCitadas('SELECT * FROM tratada_clientes_contato_x', nomes)).toEqual([]);
    expect(tabelasCitadas('SELECT $$tratada_clientes_contato$$', nomes)).toEqual([]);
    expect(tabelasCitadas('SELECT count(*) FROM controle_cargas', nomes)).toEqual(['controle_cargas']);
  });
});

describe('Servidor: permissão de leitura nas tabelas confidenciais', () => {
  it('confidencial com o pedido (m-01) sem resposta dá erro de permissão', () => {
    expect(tabelasSemPermissao(emptyProgress())).toEqual(['tratada_clientes_contato']);
    expect(erroDePermissao('SELECT uf, count(*) FROM tratada_clientes_contato GROUP BY uf', emptyProgress())).toBe(MSG);
  });
  it('com o m-01 resolvido, lê normalmente', () => {
    const p = resolver(emptyProgress(), 'm-01');
    expect(tabelasSemPermissao(p)).toEqual([]);
    expect(erroDePermissao('SELECT * FROM tratada_clientes_contato', p)).toBeNull();
  });
  it('interna, pública e banco de treinamento não pedem permissão', () => {
    for (const sql of ['SELECT count(*) FROM controle_cargas', 'SELECT * FROM analitica_clientes_segmento', 'SELECT * FROM clientes',
      "SELECT 'tratada_clientes_contato'"]) {
      expect(erroDePermissao(sql, emptyProgress()), sql).toBeNull();
    }
  });
});

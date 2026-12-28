import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auroraSchema } from '../../src/data/schema';
import {
  colunasComPoucosValores, LIMITE_VALORES, sqlContagemDistinta, sqlValoresDistintos, textoDaPrevia, textoDosValores, valoresDaTabela,
} from '../../src/os/arquivos/valores';
import { createNodeRunner, type NodeRunner } from '../node/duckNode';

const colunas = (t: string) => auroraSchema().find((x) => x.name === t)!.columns;

describe('Arquivos: texto da prévia', () => {
  it('diz que são só as primeiras linhas e aponta o Terminal', () => {
    expect(textoDaPrevia(6, 300)).toBe('Primeiras 6 de 300 linhas. Para ver tudo, consulte no Terminal.');
  });
  it('tabela que cabe inteira na prévia', () => {
    expect(textoDaPrevia(6, 6)).toBe('Todas as 6 linhas da tabela.');
    expect(textoDaPrevia(1, 1)).toBe('A única linha da tabela.');
    expect(textoDaPrevia(0, 0)).toBe('A tabela está vazia.');
  });
});

describe('Arquivos: valores distintos', () => {
  it('a contagem olha só as colunas de texto, com nomes entre aspas', () => {
    const sql = sqlContagemDistinta('clientes', colunas('clientes'))!;
    expect(sql).toContain('count(DISTINCT "segmento") AS "segmento"');
    expect(sql).not.toContain('"id"');
    expect(sql).not.toContain('"renda_mensal"');
    expect(sql).toMatch(/FROM clientes$/);
    expect(sqlContagemDistinta('x', [{ name: 'id', type: 'INTEGER' }])).toBeNull();
  });

  it('só colunas com até 12 valores e que se repetem (metade das linhas ou menos)', () => {
    const contagem = { columns: ['nome', 'segmento', 'cidade', 'vazia'], types: [], rows: [['300', '8', '13', '0']] };
    expect(colunasComPoucosValores(contagem, 300)).toEqual(['segmento']);
    // tabela pequena: nome único em cada linha não é domínio
    expect(colunasComPoucosValores({ columns: ['nome', 'tipo'], types: [], rows: [['8', '3']] }, 8)).toEqual(['tipo']);
    expect(LIMITE_VALORES).toBe(12);
  });

  it('consulta dos valores pede um a mais que o limite, sem NULL, em ordem', () => {
    expect(sqlValoresDistintos('clientes', 'segmento'))
      .toBe('SELECT DISTINCT "segmento" FROM clientes WHERE "segmento" IS NOT NULL ORDER BY 1 LIMIT 13');
  });

  it('textoDosValores: entre aspas simples (espaço e maiúscula aparecem); acima do limite não mostra', () => {
    expect(textoDosValores(['alta_renda', 'private', 'Varejo '])).toBe("Valores: 'alta_renda', 'private', 'Varejo '");
    expect(textoDosValores(Array.from({ length: 13 }, (_, i) => `v${i}`))).toBeNull();
    expect(textoDosValores([])).toBeNull();
  });

  describe('no DuckDB da base de treino', () => {
    let A: NodeRunner;
    beforeAll(async () => { A = await createNodeRunner(1); }, 120_000);
    afterAll(() => { /* nada */ });

    it('clientes.segmento mostra private, que não está nas 6 primeiras linhas', async () => {
      const primeiras = await A.run('SELECT segmento FROM clientes LIMIT 6');
      expect(primeiras.rows.map((r) => r[0])).not.toContain('private');
      const v = await valoresDaTabela('clientes', colunas('clientes'), 300, A.run);
      expect(v.segmento).toContain("'private'");
      expect(v.segmento).toContain("'alta_renda'");
      expect(v.segmento).toContain("'varejo'");
      expect(v.nome).toBeUndefined();
      expect(v.cpf_mascarado).toBeUndefined();
    });

    it('contas.status e ofertas.canal aparecem; nenhuma tabela passa de 12 valores numa coluna mostrada', async () => {
      const contas = await valoresDaTabela('contas', colunas('contas'), Number((await A.run('SELECT count(*) FROM contas')).rows[0][0]), A.run);
      expect(contas.status).toContain("'bloqueada'");
      const ofertas = await valoresDaTabela('ofertas', colunas('ofertas'), Number((await A.run('SELECT count(*) FROM ofertas')).rows[0][0]), A.run);
      expect(ofertas.canal).toBeDefined();
      for (const t of auroraSchema()) {
        const n = Number((await A.run(`SELECT count(*) FROM ${t.name}`)).rows[0][0]);
        const v = await valoresDaTabela(t.name, t.columns, n, A.run);
        for (const [c, txt] of Object.entries(v)) expect(txt.split("', '").length, `${t.name}.${c}`).toBeLessThanOrEqual(LIMITE_VALORES);
      }
    }, 120_000);
  });
});

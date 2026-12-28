import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { allCases } from '../../src/content';
import { auroraSchema } from '../../src/data/schema';
import { DICIONARIO } from '../../src/os/arquivos/dicionario';
import { andarDaTabela, casosQueCitam, rotuloDoAndar, TABELAS_POR_ANDAR } from '../../src/os/arquivos/tabelas';
import { createNodeRunner, type NodeRunner } from '../node/duckNode';

/** Tabelas e colunas que existem de fato no DuckDB carregado com o Aurora de uma semente. */
async function colunasNoBanco(r: NodeRunner): Promise<Map<string, string[]>> {
  const res = await r.exec(
    "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'main' ORDER BY table_name, ordinal_position");
  const m = new Map<string, string[]>();
  for (const [t, c] of res.rows as [string, string][]) m.set(t, [...(m.get(t) ?? []), c]);
  return m;
}

describe('Arquivos: tabelas por andar', () => {
  it('TABELAS_POR_ANDAR tem exatamente as tabelas de auroraSchema(), sem repetir', () => {
    const todas = Object.values(TABELAS_POR_ANDAR).flat();
    expect(new Set(todas).size).toBe(todas.length);
    expect([...todas].sort()).toEqual(auroraSchema().map((t) => t.name).sort());
  });

  it('rotuloDoAndar', () => {
    expect(rotuloDoAndar(1)).toBe('Andar 1');
    expect(rotuloDoAndar(3)).toBe('Andar 3');
    expect(rotuloDoAndar(4)).toBe('Portal de Dados');
  });

  it('andarDaTabela devolve o andar de cada tabela', () => {
    expect(andarDaTabela('clientes')).toBe(1);
    expect(andarDaTabela('ofertas')).toBe(2);
    expect(andarDaTabela('liquidacoes')).toBe(3);
    expect(andarDaTabela('controle_cargas')).toBe(4);
    expect(andarDaTabela('tratada_estornos')).toBe(4);
  });

  it('o andar 4 tem as 9 tabelas das missões, na ordem do gerador', () => {
    expect(TABELAS_POR_ANDAR[4]).toEqual(auroraSchema().slice(10).map((t) => t.name));
  });

  it('casosQueCitam: clientes aparece no D1, liquidacoes só no D3, cartoes não conta cartoes_transacoes', () => {
    const cases = allCases();
    const doAndar = (n: number) => cases.filter((c) => c.distrito === n);
    expect(casosQueCitam('clientes', doAndar(1))).toBeGreaterThan(0);
    expect(casosQueCitam('liquidacoes', doAndar(1))).toBe(0);
    expect(casosQueCitam('liquidacoes', doAndar(2))).toBe(0);
    expect(casosQueCitam('liquidacoes', doAndar(3))).toBeGreaterThan(0);
    const falso = { ...doAndar(3)[0], consultaOficial: 'SELECT ct.id FROM cartoes_transacoes ct', etapas: undefined, consulta: undefined, consultaErrada: undefined };
    expect(casosQueCitam('cartoes', [falso])).toBe(0);
    expect(casosQueCitam('cartoes_transacoes', [falso])).toBe(1);
    const etapas = { ...falso, consultaOficial: undefined, etapas: [{ tipo: 'sql' as const, pergunta: '', consultaOficial: 'SELECT * FROM cartoes', correcao: falso.correcao }] };
    expect(casosQueCitam('cartoes', [etapas])).toBe(1);
  });
});

describe('Arquivos: dicionário de dados', () => {
  let bancos: NodeRunner[] = [];
  beforeAll(async () => { bancos = [await createNodeRunner(1), await createNodeRunner(2)]; }, 120_000);
  afterAll(() => { bancos = []; });

  it('o dicionário descreve toda coluna de toda tabela e nada além', async () => {
    for (const b of bancos) {
      const reais = await colunasNoBanco(b);
      expect([...reais.keys()].sort()).toEqual(Object.keys(DICIONARIO).sort());
      for (const [t, cols] of reais) expect(Object.keys(DICIONARIO[t].colunas).sort(), t).toEqual([...cols].sort());
    }
    for (const t of auroraSchema()) expect(Object.keys(DICIONARIO[t.name].colunas).sort()).toEqual(t.columns.map((c) => c.name).sort());
  });

  it('o que o dicionário afirma sobre os valores vale nas sementes 1 e 2', async () => {
    // Cada consulta precisa devolver pelo menos uma linha nas duas bases.
    const afirmacoes = [
      "SELECT 1 FROM clientes GROUP BY cpf_mascarado HAVING count(*) > 1",
      "SELECT 1 FROM clientes WHERE data_nascimento > DATE '2025-01-01'",
      "SELECT 1 FROM clientes WHERE renda_mensal < 0",
      "SELECT 1 FROM clientes WHERE telefone IS NULL",
      "SELECT 1 FROM clientes WHERE email IS NULL",
      "SELECT 1 FROM clientes WHERE segmento NOT IN ('varejo', 'alta_renda', 'private')",
      "SELECT 1 FROM clientes WHERE cidade <> trim(cidade)",
      "SELECT 1 FROM contas WHERE tipo = 'corrente' AND saldo < 0",
      "SELECT 1 FROM contas WHERE status = 'bloqueada'",
      "SELECT 1 FROM contas WHERE status = 'encerrada'",
      "SELECT 1 FROM clientes c LEFT JOIN cartoes k ON k.cliente_id = c.id WHERE k.id IS NULL",
      "SELECT 1 FROM cartoes WHERE status = 'bloqueado'",
      "SELECT 1 FROM ofertas GROUP BY campanha_id, cliente_id HAVING count(*) > 1",
      "SELECT 1 FROM ofertas WHERE aceita AND valor_contratado IS NULL",
      "SELECT 1 FROM estabelecimentos GROUP BY nome HAVING count(DISTINCT cidade) > 1",
      "SELECT 1 FROM cartoes_transacoes WHERE estabelecimento_id IS NULL",
      "SELECT 1 FROM cartoes_transacoes ct LEFT JOIN cartoes k ON k.id = ct.cartao_id WHERE k.id IS NULL",
      "SELECT 1 FROM cartoes_transacoes WHERE status = 'negada'",
      "SELECT 1 FROM liquidacoes l LEFT JOIN cartoes_transacoes ct ON ct.id = l.transacao_id WHERE ct.id IS NULL",
      "SELECT 1 FROM liquidacoes WHERE status = 'cancelada'",
      "SELECT 1 FROM bruta_pix_carga GROUP BY codigo_pix HAVING count(*) > 1",
      "SELECT 1 FROM bruta_pix_carga WHERE data_movimento > DATE '2024-12-16'",
      "SELECT 1 FROM bruta_pix_carga p LEFT JOIN contas c ON c.id = p.conta_id WHERE c.id IS NULL",
      "SELECT 1 FROM controle_cargas WHERE status = 'nao_executada' AND linhas = 0",
      "SELECT 1 FROM controle_cargas WHERE status = 'parou_na_validacao'",
      "SELECT 1 FROM bruta_razao_cartoes r JOIN tratada_estornos e ON e.compra_id = r.compra_id WHERE r.tipo = 'estorno' AND e.data_estorno > r.data_contabil",
      "SELECT 1 FROM bruta_recebimentos WHERE tarifa > 0 AND tarifa < valor_bruto",
      "SELECT 1 FROM tratada_clientes_contato WHERE NOT aceita_contato",
      "SELECT 1 FROM bruta_razao_cartoes r JOIN tratada_parcelas p ON p.compra_id = r.compra_id WHERE r.tipo = 'compra' GROUP BY r.compra_id, r.valor HAVING sum(p.valor) <> r.valor",
    ];
    for (const b of bancos) for (const sql of afirmacoes) expect((await b.run(sql)).rows.length, sql).toBeGreaterThan(0);
  });

  it('nenhuma descrição do dicionário tem algarismo', () => {
    for (const [t, d] of Object.entries(DICIONARIO)) {
      expect(d.descricao, t).not.toMatch(/\d/);
      expect(d.descricao.trim().length, t).toBeGreaterThan(0);
      for (const [c, col] of Object.entries(d.colunas)) {
        expect(col.oQueE, `${t}.${c}`).not.toMatch(/\d/);
        expect(col.oQueE.trim().length, `${t}.${c}`).toBeGreaterThan(0);
      }
    }
  });

  it('PK em todo id; FK nas colunas *_id', () => {
    for (const [t, d] of Object.entries(DICIONARIO)) {
      for (const [c, col] of Object.entries(d.colunas)) {
        const esperado = c === 'id' ? 'PK' : c.endsWith('_id') ? 'FK' : undefined;
        expect(col.chave, `${t}.${c}`).toBe(esperado);
      }
    }
  });
});

describe('Arquivos: dicionário do Pix', () => {
  it('codigo_pix é o identificador do Pix, sem formato inventado', () => {
    const t = DICIONARIO.bruta_pix_carga.colunas.codigo_pix.oQueE;
    expect(t).toMatch(/^Identificador do Pix/);
    expect(t).not.toMatch(/PIX-|\d|letras|caracteres/);
  });
});

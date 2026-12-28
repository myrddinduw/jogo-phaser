// Missões de dados, lote 1 (m-01 a m-03): formato de cada missão, números das histórias, perguntas, opções e
// explicações conferidos na semente 1 e padrões plantados conferidos nas sementes 1 e 2. Os testes gerais (SQL roda,
// estabilidade, anti-decoreba, texto) ficam em tests/missoes.test.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import { missaoById } from '../src/content/index';
import { isMobileFriendly, type Case, type EtapaEscolha, type EtapaSql } from '../src/content/schema';
import { DATA_CARGA_PIX } from '../src/data/aurora';
import { compareResults } from '../src/engine/compare';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner;
beforeAll(async () => {
  [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]);
}, 60000);

const missao = (id: string): Case => {
  const c = missaoById(id);
  if (!c) throw new Error(`missão ${id} não encontrada`);
  return c;
};
const linhas = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows;
const um = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows[0][0];
const col = async (db: NodeRunner, sql: string, i = 0) => (await linhas(db, sql)).map((r) => r[i]);
const colunas = async (db: NodeRunner, tabela: string) =>
  col(db, `SELECT column_name FROM information_schema.columns WHERE table_name = '${tabela}' ORDER BY ordinal_position`);
const sql = (c: Case, i: number) => (c.etapas![i] as EtapaSql).consultaOficial;
const escolha = (c: Case, i: number) => c.etapas![i] as EtapaEscolha;
/** Texto da tela da missão inteira, para conferir os números citados. */
const texto = (c: Case) => [c.historia, c.pergunta, c.explicacao, ...c.pistas, ...c.dicas,
  ...c.etapas!.flatMap((e) => [e.pergunta, ...(e.tipo === 'escolha' ? [...e.opcoes, ...Object.values(e.porQue), e.explicacao] : [])])].join('\n');
/** '678791.73' → '678.791,73' (número como aparece no texto). */
const br = (v: string) => {
  const [int, dec] = v.split('.');
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec ? `,${dec}` : '');
};
const IDS = ['m-01', 'm-02', 'm-03'];

describe('missões, lote 1: formato', () => {
  it('as 3 missões têm área, remetente, ambiente, chamado, conceitos e as etapas do plano', () => {
    expect(IDS.map((id) => missao(id).area)).toEqual(['marketing', 'transacoes', 'engenharia']);
    expect(IDS.map((id) => missao(id).missao)).toEqual([
      { remetente: 'Marketing · Campanhas', ambiente: 'producao', chamado: 'CH-1201' },
      { remetente: 'Produtos · Pix', ambiente: 'producao', chamado: 'CH-1202' },
      { remetente: 'Tesouraria · Recebimentos', ambiente: 'homologacao', chamado: 'CH-1203' },
    ]);
    expect(IDS.map((id) => missao(id).conceitos)).toEqual([['select-colunas'], ['group-by', 'where-filtros'], ['group-by', 'agregacao']]);
    expect(IDS.map((id) => missao(id).etapas!.map((e) => `${e.titulo}: ${e.tipo}`))).toEqual([
      ['Resposta ao pedido: escolha', 'Tabela certa: escolha', 'Colunas do pedido: escolha'],
      ['Lotes por dia: sql', 'Lotes que faltaram: sql', 'Resposta à área: escolha'],
      ['Consulta nova: sql', 'Para não quebrar de novo: escolha'],
    ]);
  });
  it('m-01 joga no celular; m-02 e m-03, que têm SQL, não', () => {
    expect(IDS.map((id) => isMobileFriendly(missao(id)))).toEqual([true, false, false]);
  });
  it('textos curtos: história com até 5 frases e perguntas com até 2', () => {
    const frases = (s: string) => (s.match(/[.?!:](\s|$)/g) ?? []).length;
    for (const id of IDS) {
      const c = missao(id);
      expect(frases(c.historia), `${id} história`).toBeLessThanOrEqual(5);
      for (const p of [c.pergunta, ...c.etapas!.map((e) => e.pergunta)]) expect(frases(p), `${id} pergunta: ${p}`).toBeLessThanOrEqual(2);
    }
  });
});

describe('m-01: pedido de acesso', () => {
  it('as tabelas e colunas das opções certas existem; cpf não existe em tratada_clientes_contato', async () => {
    const c = missao('m-01');
    expect(escolha(c, 1).opcoes[escolha(c, 1).resposta]).toMatch(/^analitica_clientes_segmento\b/);
    expect(escolha(c, 2).opcoes[escolha(c, 2).resposta]).toMatch(/^cliente_id de tratada_clientes_contato\b/);
    expect(await colunas(A, 'analitica_clientes_segmento')).toEqual(['segmento', 'uf', 'clientes', 'aceitam_contato']);
    const contato = await colunas(A, 'tratada_clientes_contato');
    expect(contato).toEqual(['cliente_id', 'segmento', 'uf', 'aceita_contato']);
    expect(contato.some((k) => /cpf|nome|telefone/.test(k!))).toBe(false);
    // as opções erradas citam colunas de verdade de clientes (o pedido original)
    const cli = await colunas(A, 'clientes');
    for (const k of ['nome', 'telefone', 'cpf_mascarado']) expect(cli).toContain(k);
  });
  it('o texto não fala de CPF aberto: o Aurora só tem cpf_mascarado, e nenhuma opção errada descreve o estado normal', () => {
    const c = missao('m-01');
    expect(texto(c)).not.toMatch(/CPF aberto/i);
    expect(c.historia).toMatch(/CPF, nome e telefone/);
    expect(escolha(c, 1).pergunta).toBe('Que tabela você recomenda liberar para Marketing contar, por UF, os clientes alta_renda que aceitam contato?');
  });
  it('números citados batem com a semente 1: 86 clientes alta_renda, 52 aceitam contato', async () => {
    const t = texto(missao('m-01'));
    expect(await linhas(A, `SELECT SUM(clientes), SUM(aceitam_contato) FROM analitica_clientes_segmento WHERE segmento = 'alta_renda'`)).toEqual([['86', '52']]);
    expect(await um(A, `SELECT COUNT(*) FROM tratada_clientes_contato WHERE segmento = 'alta_renda' AND aceita_contato`)).toBe('52');
    for (const n of ['86 clientes', '52 aceitam contato', '52 clientes', 'desses 52']) expect(t, n).toContain(n);
  });
  it('a analítica é a contagem da tratada, e os números mudam entre as sementes 1 e 2', async () => {
    const porTratada = `SELECT segmento, uf, COUNT(*) AS clientes, COUNT(*) FILTER (WHERE aceita_contato) AS aceitam
      FROM tratada_clientes_contato GROUP BY segmento, uf ORDER BY segmento, uf`;
    const analitica = 'SELECT segmento, uf, clientes, aceitam_contato FROM analitica_clientes_segmento ORDER BY segmento, uf';
    for (const db of [A, B]) expect(await linhas(db, analitica)).toEqual(await linhas(db, porTratada));
    expect(await um(B, `SELECT COUNT(*) FROM tratada_clientes_contato WHERE segmento = 'alta_renda' AND aceita_contato`)).toBe('40');
  });
});

describe('realismo do texto (lote 1)', () => {
  it('m-01: você analisa e recomenda; quem aprova é Cadastro, a área dona do dado', () => {
    const c = missao('m-01');
    expect(c.historia).toMatch(/Cadastro/);
    expect(c.historia).toMatch(/dona do dado/);
    expect(c.historia).not.toMatch(/você responde aos pedidos/);
    expect(c.pergunta).toMatch(/recomend/i);
    for (const e of c.etapas!) expect(e.pergunta, e.titulo).toMatch(/recomend/i);
    // nenhuma opção põe você aprovando ou liberando por conta própria
    for (const e of c.etapas!) if (e.tipo === 'escolha') for (const o of e.opcoes) expect(o).not.toMatch(/^(Libera|Nega|Pergunta) /);
  });
  it('m-01: agregado pede tamanho mínimo de célula, e o cliente_id continua sendo dado pessoal', () => {
    const t = texto(missao('m-01'));
    expect(t).not.toMatch(/não expõe ninguém|sem expor ninguém/);
    expect(t).toMatch(/contagem (muito )?pequena/);
    expect(t).toMatch(/cliente_id (ainda |continua )?(é|sendo) dado pessoal/);
  });
  it('m-02: o painel cobre o banco inteiro; as tabelas do banco de treinamento são uma amostra', () => {
    const t = texto(missao('m-02'));
    expect(t).toMatch(/analitica_pix_diario cobre o banco inteiro/);
    expect(t).toMatch(/todas as agências/);
    expect(t).toMatch(/banco de treinamento [^.]*amostra/);
  });
  it('m-03: o relatório lia direto da bruta por um atalho antigo, e a decisão certa passa a ler da tratada', () => {
    const c = missao('m-03');
    expect(c.historia).toMatch(/atalho antigo/);
    expect(escolha(c, 1).opcoes[escolha(c, 1).resposta]).toMatch(/camada tratada/);
  });
});

describe('m-02: painel que caiu', () => {
  const qtd = `SELECT qtd_pix FROM analitica_pix_diario WHERE data_referencia = DATE '${DATA_CARGA_PIX}'`;
  const media = `SELECT AVG(qtd_pix) FROM analitica_pix_diario WHERE data_referencia < DATE '${DATA_CARGA_PIX}'`;
  it('números citados batem com a semente 1: 5.849 Pix, média de 9.965,6, queda de cerca de 41%', async () => {
    const c = missao('m-02');
    const t = texto(c);
    const ultimo = Number(await um(A, qtd));
    const m = Number(await um(A, media));
    expect(ultimo).toBe(5849);
    expect(m).toBeCloseTo(9965.6, 6);
    expect(Math.round(100 * (1 - ultimo / m))).toBe(41);
    expect(await um(A, `SELECT COUNT(*) FROM analitica_pix_diario WHERE data_referencia < DATE '${DATA_CARGA_PIX}'`)).toBe('15');
    for (const n of ['5.849 Pix', '5.849 linhas', '41%', '9.965,6', '15 dias', '16 de dezembro de 2024', 'lotes 2 e 3', '2024-12-17', '5 lotes', 'só 3']) expect(t, n).toContain(n);
  });
  it('etapa 1: 5 lotes concluídos nos 15 primeiros dias e 3 no último, somando o qtd_pix do painel', async () => {
    const c = missao('m-02');
    const r = await linhas(A, sql(c, 0));
    expect(r).toHaveLength(16);
    expect(r.slice(0, 15).every((x) => x[1] === '5')).toBe(true);
    expect(r[15]).toEqual([DATA_CARGA_PIX, '3', '5849']);
    expect(r.map((x) => x[2])).toEqual(await col(A, 'SELECT qtd_pix FROM analitica_pix_diario ORDER BY data_referencia'));
  });
  it('etapa 2: os lotes 2 e 3 ficaram nao_executada, carregados em 2024-12-17', async () => {
    expect(await linhas(A, sql(missao('m-02'), 1))).toEqual([
      ['77', '2', 'nao_executada', '2024-12-17'], ['78', '3', 'nao_executada', '2024-12-17']]);
  });
  it('os lotes não concluídos mudam entre as sementes 1 e 2', async () => {
    const s = sql(missao('m-02'), 1);
    expect(await col(A, s, 1)).toEqual(['2', '3']);
    expect(await col(B, s, 1)).toEqual(['4', '5']);
    // na semente 2 a queda também fica entre 35% e 45%
    const queda = 100 * (1 - Number(await um(B, qtd)) / Number(await um(B, media)));
    expect(queda).toBeGreaterThan(35);
    expect(queda).toBeLessThan(45);
  });
});

describe('m-03: coluna renomeada', () => {
  const antiga = 'SELECT data_recebimento, SUM(valor) AS total FROM bruta_recebimentos GROUP BY data_recebimento ORDER BY data_recebimento';
  it('a consulta antiga da pista falha com coluna inexistente', async () => {
    expect(missao('m-03').pistas[0]).toBe(`Consulta antiga: ${antiga}`);
    for (const db of [A, B]) await expect(db.run(antiga)).rejects.toThrow(/valor/);
  });
  it('SUM(valor_bruto) dá outro resultado que a consulta oficial nas duas sementes', async () => {
    const c = missao('m-03');
    const oficial = sql(c, 0);
    const soNome = oficial.replace('SUM(valor_bruto - tarifa)', 'SUM(valor_bruto)');
    expect(soNome).not.toBe(oficial);
    for (const db of [A, B]) {
      expect(compareResults(await db.run(soNome), await db.run(oficial), (c.etapas![0] as EtapaSql).correcao).ok).toBe(false);
    }
  });
  it('números citados batem com a semente 1: 277 recebimentos, bruto, tarifa e líquido', async () => {
    const t = texto(missao('m-03'));
    const [n, dias, bruto, tarifa, liquido] = (await linhas(A, `SELECT COUNT(*), COUNT(DISTINCT data_recebimento),
      SUM(valor_bruto), SUM(tarifa), SUM(valor_bruto - tarifa) FROM bruta_recebimentos`))[0] as string[];
    expect([n, dias, bruto, tarifa, liquido]).toEqual(['277', '15', '678791.73', '8431.06', '670360.67']);
    expect(await linhas(A, `SELECT MIN(data_recebimento), MAX(data_recebimento) FROM bruta_recebimentos`)).toEqual([['2024-12-01', '2024-12-15']]);
    // o total das linhas da consulta oficial é o líquido citado
    expect(await um(A, `SELECT SUM(valor_bruto - tarifa) FROM bruta_recebimentos`)).toBe(liquido);
    for (const v of [`R$ ${br(bruto)}`, `R$ ${br(tarifa)}`, `R$ ${br(liquido)}`, '277 recebimentos', 'Do dia 1 ao 15 de dezembro']) expect(t, v).toContain(v);
    expect(br(liquido)).toBe('670.360,67');
  });
});

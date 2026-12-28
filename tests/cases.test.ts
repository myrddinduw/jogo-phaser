import { beforeAll, describe, expect, it } from 'vitest';
import { PREFIXOS, setorTables } from '../src/data/setores/index';
import { compareResults } from '../src/engine/compare';
import { portabilityNotes } from '../src/engine/portability';
import type { QueryResult } from '../src/engine/types';
import {
  CRITERIOS_RECOMENDACAO, SETORES, allSelecaoCases, corrigirEstimativa, corrigirIndicadores, parseSelecaoCase, selecaoCaseById,
  type EtapaSql, type SelecaoCase,
} from '../src/selecao/cases';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

/** Todas as bases de setor juntas: os prefixos não colidem, e cada case só pode citar as tabelas da própria base. */
const extras = (seed: number) => SETORES.flatMap((s) => setorTables(s, seed));
let A: NodeRunner, B: NodeRunner, Aemb: NodeRunner;
beforeAll(async () => {
  [A, B, Aemb] = await Promise.all([
    createNodeRunner(1, { extra: extras(1) }), createNodeRunner(2, { extra: extras(2) }),
    createNodeRunner(1, { extra: extras(1), embaralhar: 99 }),
  ]);
}, 120000);

/** Case mínimo válido; cada teste de recusa troca um pedaço dele. */
const VALIDO = `
id: teste
setor: telecom
titulo: Um case de teste
empresa: Empresa Fictícia
contexto: |
  Você chegou ontem. A diretoria quer entender os cancelamentos.
base: telecom
etapas:
  - tipo: pedido
    pergunta: Qual é a pergunta de negócio?
    opcoes: [Por que os clientes cancelam?, Qual a cor do logo?]
    resposta: 0
    por_que:
      1: Não ajuda a decidir nada.
  - tipo: estrutura
    pergunta: Qual árvore de hipóteses?
    opcoes: ["Preço, produto e atendimento", Só o clima]
    resposta: 0
    por_que:
      1: Uma hipótese só não é árvore.
  - tipo: estimativa
    pergunta: Quantos cancelam por mês?
    unidade: clientes
    faixa: [30, 60]
    referencia: 45
    raciocinio: 1.500 × 3% = 45.
  - tipo: sql
    pergunta: Cancelados por plano.
    consulta_oficial: SELECT 1 AS x
    correcao:
      anti_decoreba: true
  - tipo: indicadores
    pergunta: Escolha 2 ou 3 indicadores.
    opcoes: [Churn mensal, Receita perdida, Número de lojas, Cor do logo]
    certos: [0, 1]
    aceitaveis: [2]
    por_que:
      3: Não mede nada do problema.
  - tipo: recomendacao
    pergunta: O que você recomenda?
    exemplo: Reduzir o preço do plano X. Isso recupera 45 clientes por mês. Teste antes numa região.
`;

const trocar = (de: string, para: string) => {
  expect(VALIDO).toContain(de);
  return VALIDO.replace(de, para);
};
const recusa = (yaml: string) => expect(() => parseSelecaoCase(yaml, 'x.yaml'));

describe('formato do case (Sala de Cases)', () => {
  it('aceita um case válido e converte snake_case em camelCase', () => {
    const c = parseSelecaoCase(VALIDO, 'x.yaml');
    expect(c.id).toBe('teste');
    expect(c.setor).toBe('telecom');
    expect(c.base).toBe('telecom');
    expect(c.etapas.map((e) => e.tipo)).toEqual(['pedido', 'estrutura', 'estimativa', 'sql', 'indicadores', 'recomendacao']);
    const sql = c.etapas[3];
    if (sql.tipo !== 'sql') throw new Error('etapa 4 deveria ser sql');
    expect(sql.consultaOficial).toBe('SELECT 1 AS x');
    expect(sql.correcao.antiDecoreba).toBe(true);
    const est = c.etapas[2];
    if (est.tipo !== 'estimativa') throw new Error('etapa 3 deveria ser estimativa');
    expect(est.faixa).toEqual([30, 60]);
    expect(est.referencia).toBe(45);
    const ind = c.etapas[4];
    if (ind.tipo !== 'indicadores') throw new Error('etapa 5 deveria ser indicadores');
    expect(ind.certos).toEqual([0, 1]);
    expect(ind.aceitaveis).toEqual([2]);
    expect(ind.porQue).toEqual({ 3: 'Não mede nada do problema.' });
    const rec = c.etapas[5];
    if (rec.tipo !== 'recomendacao') throw new Error('etapa 6 deveria ser recomendacao');
    expect(rec.criterios).toEqual(CRITERIOS_RECOMENDACAO);
  });

  it('recusa campos e setor inválidos com mensagem clara', () => {
    recusa(trocar('setor: telecom', 'setor: padaria')).toThrow(/x\.yaml: setor desconhecido "padaria"/);
    recusa(trocar('titulo: Um case de teste\n', '')).toThrow(/campo obrigatório "titulo"/);
    recusa(trocar('base: telecom', 'base: seguros')).toThrow(/"base" deve ser "aurora" ou o próprio setor \(telecom\)/);
    recusa('{{{').toThrow(/YAML inválido/);
  });

  it('o contexto tem de 2 a 4 frases', () => {
    recusa(trocar('Você chegou ontem. A diretoria', 'Você chegou ontem e a diretoria')).toThrow(/"contexto" deve ter de 2 a 4 frases \(tem 1\)/);
    recusa(trocar('os cancelamentos.', 'os cancelamentos. Um. Dois. Três.')).toThrow(/\(tem 5\)/);
  });

  it('exige as 6 etapas na ordem certa', () => {
    const c = trocar('  - tipo: pedido', '  - tipo: estrutura');
    recusa(c).toThrow(/etapa 1 deve ser "pedido" \(veio "estrutura"\)/);
    recusa(trocar('  - tipo: sql', '  - tipo: grafico')).toThrow(/etapa 4: "grafico" só vale no setor bi/);
  });

  it('recusa escolhas com resposta fora das opções, opções repetidas ou opção errada sem por_que', () => {
    recusa(trocar('    resposta: 0\n    por_que:\n      1: Não ajuda', '    resposta: 5\n    por_que:\n      1: Não ajuda')).toThrow(/etapa 1: resposta 5 não aponta para uma opção/);
    recusa(trocar('[Por que os clientes cancelam?, Qual a cor do logo?]', '[A, A]')).toThrow(/etapa 1: há opções repetidas/);
    recusa(trocar('    por_que:\n      1: Não ajuda a decidir nada.\n', '')).toThrow(/etapa 1: falta "por_que" da opção 1/);
  });

  it('recusa estimativa com faixa que não contém a referência ou faixa invertida', () => {
    recusa(trocar('referencia: 45', 'referencia: 99')).toThrow(/etapa 3: a faixa \[30, 60\] não contém a referência 99/);
    recusa(trocar('faixa: [30, 60]', 'faixa: [60, 30]')).toThrow(/etapa 3: "faixa" deve ser \[min, max\] com min ≤ max/);
  });

  it('recusa sql sem consulta oficial', () => {
    recusa(trocar('    consulta_oficial: SELECT 1 AS x\n', '')).toThrow(/etapa 4: campo obrigatório "consulta_oficial"/);
  });

  it('recusa indicadores com certos fora de 2–3, índice inválido ou opção errada sem por_que', () => {
    recusa(trocar('certos: [0, 1]', 'certos: [0]')).toThrow(/etapa 5: "certos" deve ter 2 ou 3 índices/);
    recusa(trocar('certos: [0, 1]', 'certos: [0, 9]')).toThrow(/etapa 5: "certos" cita a opção 9, que não existe/);
    recusa(trocar('aceitaveis: [2]', 'aceitaveis: [1]')).toThrow(/etapa 5: a opção 1 está em "certos" e em "aceitaveis"/);
    recusa(trocar('aceitaveis: [2]', 'aceitaveis: []')).toThrow(/etapa 5: falta "por_que" da opção 2/);
  });

  it('recusa recomendação de exemplo com mais de 3 frases', () => {
    recusa(trocar('Teste antes numa região.', 'Teste antes numa região. E mais uma.')).toThrow(/etapa 6: "exemplo" deve ter até 3 frases/);
  });

  it('o case de BI usa "grafico" na etapa 4, com uma escolha de gráfico por pergunta', () => {
    const bi = VALIDO.replace('setor: telecom', 'setor: bi').replace('base: telecom', 'base: bi').replace(
      /  - tipo: sql[\s\S]*?anti_decoreba: true\n/,
      `  - tipo: grafico
    pergunta: Escolha o gráfico de cada pergunta do painel.
    consulta_apoio: SELECT 1 AS x
    itens:
      - pergunta: Como a receita evoluiu no ano?
        opcoes: [Linha, Pizza]
        resposta: 0
        por_que:
          1: Pizza não mostra tempo.
`);
    const c = parseSelecaoCase(bi, 'bi.yaml');
    const g = c.etapas[3];
    if (g.tipo !== 'grafico') throw new Error('etapa 4 deveria ser grafico');
    expect(g.itens[0].resposta).toBe(0);
    expect(g.consultaApoio).toBe('SELECT 1 AS x');
    recusa(bi.replace('resposta: 0\n        por_que', 'resposta: 3\n        por_que')).toThrow(/etapa 4: item 1: resposta 3 não aponta/);
  });
});

describe('correção das etapas sem SQL', () => {
  const c = parseSelecaoCase(VALIDO, 'x.yaml');
  const est = c.etapas[2], ind = c.etapas[4];
  it('estimativa vale dentro da faixa (bordas inclusive)', () => {
    if (est.tipo !== 'estimativa') throw new Error();
    expect(corrigirEstimativa(est, 30)).toBe(true);
    expect(corrigirEstimativa(est, 60)).toBe(true);
    expect(corrigirEstimativa(est, 61)).toBe(false);
    expect(corrigirEstimativa(est, Number.NaN)).toBe(false);
  });
  it('indicadores: 2 ou 3 escolhas, nenhuma errada, com os certos (aceitável pode completar)', () => {
    if (ind.tipo !== 'indicadores') throw new Error();
    expect(corrigirIndicadores(ind, [0, 1])).toBe(true);
    expect(corrigirIndicadores(ind, [1, 0, 2])).toBe(true);
    expect(corrigirIndicadores(ind, [0, 2])).toBe(false); // falta um certo
    expect(corrigirIndicadores(ind, [0, 1, 3])).toBe(false); // tem um errado
    expect(corrigirIndicadores(ind, [0])).toBe(false);
    expect(corrigirIndicadores(ind, [0, 1, 2, 2])).toBe(false);
  });
});

const cases = allSelecaoCases();
const etapasSql = cases.flatMap((c) => c.etapas.filter((e): e is EtapaSql => e.tipo === 'sql').map((e) => [c.id, e, c] as [string, EtapaSql, SelecaoCase]));

async function estavel(sql: string, ordem: boolean): Promise<boolean> {
  const [x, y] = [(await A.run(sql)).rows.map((r) => JSON.stringify(r)), (await Aemb.run(sql)).rows.map((r) => JSON.stringify(r))];
  if (!ordem) { x.sort(); y.sort(); }
  return JSON.stringify(x) === JSON.stringify(y);
}

/** Consulta de quem "decorou" a base A: devolve os valores copiados, sem regra nenhuma. */
function copiada(r: QueryResult): string {
  const lit = (v: string | null) => (v === null ? 'NULL' : v.trim() !== '' && !isNaN(Number(v)) ? v : `'${v.replace(/'/g, "''")}'`);
  return `SELECT * FROM (VALUES ${r.rows.map((l) => `(${l.map(lit).join(', ')})`).join(', ')}) AS t(${r.columns.join(', ')})`;
}

describe('Sala de Cases: conteúdo', () => {
  it('tem os 8 cases, um por setor, com ids únicos, e selecaoCaseById acha cada um', () => {
    expect(cases).toHaveLength(8);
    expect(cases.map((c) => c.setor).sort()).toEqual([...SETORES].sort());
    expect(new Set(cases.map((c) => c.id)).size).toBe(8);
    for (const c of cases) expect(selecaoCaseById(c.id)).toBe(c);
    expect(selecaoCaseById('nao-existe')).toBeUndefined();
  });

  it('o case de BI troca a etapa SQL por gráficos; os outros 7 têm SQL', () => {
    for (const c of cases) expect(c.etapas[3].tipo, c.id).toBe(c.setor === 'bi' ? 'grafico' : 'sql');
  });

  it('empresas fictícias: nenhum nome de empresa real das vagas ou do setor', () => {
    const REAIS = ['Vivo', 'Claro', 'TIM', 'Oi', 'Banco ABC', 'Itaú', 'Bradesco', 'Santander', 'Nubank', 'Votorantim', 'Votoran',
      'NCS', 'Movida', 'Localiza', 'Unidas', 'Porto', 'Porto Seguro', 'FGC', 'Just Solutions', 'Argus', 'Bloomberg', 'Amazon',
      'Natura', 'Boticário', 'Avon', 'Enel', 'Cemig', 'Copel', 'Light', 'Neoenergia', 'Energisa', 'Intercement', 'Cauê', 'SulAmérica',
      'Bradesco Seguros', 'Mapfre', 'Allianz', 'Carrefour', 'Assaí', 'Pão de Açúcar'];
    for (const c of cases) {
      const textos = [c.empresa, c.titulo, c.contexto, ...c.etapas.map((e) => JSON.stringify(e))].join(' ');
      for (const r of REAIS) expect(new RegExp(`\\b${r}\\b`).test(textos), `${c.id}: ${r}`).toBe(false);
    }
  });

  it('a faixa de cada estimativa contém a referência, e opções são distintas em toda etapa de escolha', () => {
    for (const c of cases) for (const e of c.etapas) {
      if (e.tipo === 'estimativa') {
        expect(e.faixa[0], c.id).toBeLessThanOrEqual(e.referencia);
        expect(e.referencia, c.id).toBeLessThanOrEqual(e.faixa[1]);
      }
      const listas = e.tipo === 'pedido' || e.tipo === 'estrutura' || e.tipo === 'indicadores' ? [e.opcoes] : e.tipo === 'grafico' ? e.itens.map((i) => i.opcoes) : [];
      for (const ops of listas) expect(new Set(ops).size, c.id).toBe(ops.length);
      if (e.tipo === 'pedido' || e.tipo === 'estrutura') expect(e.resposta, c.id).toBeLessThan(e.opcoes.length);
      if (e.tipo === 'grafico') for (const i of e.itens) expect(i.resposta, c.id).toBeLessThan(i.opcoes.length);
      if (e.tipo === 'indicadores') {
        expect(e.certos.length, c.id).toBeGreaterThanOrEqual(2);
        expect(e.certos.length, c.id).toBeLessThanOrEqual(3);
        for (const i of [...e.certos, ...e.aceitaveis]) expect(i, c.id).toBeLessThan(e.opcoes.length);
      }
    }
  });

  it.each(etapasSql)('%s: a etapa SQL só cita tabelas da própria base e não usa sintaxe só do DuckDB', (_id, e, c) => {
    const citadas = e.consultaOficial.match(/\b(tel|ban|seg|loc|var|cim|ene|bi)_[a-z_]+/g) ?? [];
    expect(citadas.length).toBeGreaterThan(0);
    for (const t of citadas) expect(c.base !== 'aurora' && t.startsWith(PREFIXOS[c.base]), t).toBe(true);
    expect(portabilityNotes(e.consultaOficial, { ignorar: ['limit'] })).toEqual([]);
    expect(e.correcao.antiDecoreba).toBe(true);
  });

  it.each(etapasSql)('%s: a etapa SQL roda nas sementes 1 e 2 com pelo menos 1 linha e é estável com a base embaralhada', async (_id, e) => {
    for (const db of [A, B]) expect((await db.run(e.consultaOficial)).rows.length).toBeGreaterThan(0);
    expect(await estavel(e.consultaOficial, e.correcao.ordem)).toBe(true);
  });

  it.each(etapasSql)('%s: anti-decoreba: os valores copiados da base A passam em A e falham em B', async (_id, e) => {
    const a = await A.run(e.consultaOficial);
    const sql = copiada(a);
    expect(compareResults(await A.run(sql), a, e.correcao).ok).toBe(true);
    expect(compareResults(await B.run(sql), await B.run(e.consultaOficial), e.correcao).ok).toBe(false);
  });

  it('a consulta de apoio do painel (BI) roda nas sementes 1 e 2', async () => {
    const g = selecaoCaseById('bi-painel')!.etapas[3];
    if (g.tipo !== 'grafico' || !g.consultaApoio) throw new Error('bi-painel sem consulta de apoio');
    for (const db of [A, B]) expect((await db.run(g.consultaApoio)).rows).toHaveLength(12);
  });
});

/**
 * Números citados (contexto, perguntas, pergunta e raciocínio da estimativa, exemplo de recomendação e explicação da
 * etapa SQL). Cada trecho com número aparece aqui: ou com a consulta que o confere na base A (semente 1), ou com o
 * motivo de não ser dado da base (na estimativa, as premissas e as contas do raciocínio). Sobrou número sem trecho = o teste falha.
 */
type Conferencia = string | [sql: string, esperado: string[]];
const COMUNS = ['2 ou 3 indicadores', 'até 3 frases'];
const NUMEROS: Record<string, [trecho: string, c: Conferencia][]> = {
  'telecom-churn': [
    // estimativa
    ['perto de 2% da base por mês', 'premissa da estimativa'],
    ['1.500 ×', ['SELECT count(*) FROM tel_clientes', ['1500']]],
    ['2% = 30 cancelamentos por mês; em 3 meses, cerca de 90', 'conta da estimativa'],
    ['1.500 clientes', ['SELECT count(*) FROM tel_clientes', ['1500']]],
    ['3º trimestre de 2024', ["SELECT min(mes_cancelamento), max(mes_cancelamento) FROM tel_clientes", ['2024-07', '2024-09']]],
    ['vale 1 para quem cancelou e 0', ['SELECT count(*) FROM tel_clientes WHERE cancelou NOT IN (0, 1)', ['0']]],
    ['1 em cada 3', ['SELECT round(100.0 * avg(cancelou)) FROM tel_clientes WHERE plano_id = 3', ['33']]],
    ['3% a 10%', ['SELECT round(min(t)), round(max(t)) FROM (SELECT 100.0 * avg(cancelou) AS t FROM tel_clientes WHERE plano_id <> 3 GROUP BY plano_id) x', ['3', '10']]],
    ['por 3 meses', 'proposta da recomendação'],
    ['Controle 15GB', ['SELECT nome FROM tel_planos WHERE id = 3', ['Controle 15GB']]],
    ['0/1', 'explica a técnica'],
  ],
  'banco-inadimplencia': [
    // estimativa
    ['900 contratos', ['SELECT count(*) FROM ban_emprestimos', ['900']]],
    ['meta interna do Aurora, que é 4%', 'premissa da estimativa: meta interna do banco, não número de mercado'],
    ['900 ×', ['SELECT count(*) FROM ban_emprestimos', ['900']]],
    ['4% = 36', 'conta da estimativa'],
    ['4 canais', ['SELECT count(DISTINCT canal) FROM ban_emprestimos', ['4']]],
    ['1º semestre de 2024', ["SELECT count(*) FROM ban_emprestimos WHERE data_contratacao NOT BETWEEN DATE '2024-01-01' AND DATE '2024-06-30'", ['0']]],
    ['mais de 90 dias', 'definição de inadimplência'],
    ['maior que 90', 'definição de inadimplência'],
    ['THEN 1 ELSE 0', 'técnica de SQL explicada'],
    ['24% (53 de 225 contratos)', ["SELECT round(100.0 * sum(CASE WHEN dias_atraso > 90 THEN 1 ELSE 0 END) / count(*)), sum(CASE WHEN dias_atraso > 90 THEN 1 ELSE 0 END), count(*) FROM ban_emprestimos WHERE canal = 'correspondente'", ['24', '53', '225']]],
    ['no máximo 7%', ["SELECT round(max(t)) FROM (SELECT 100.0 * sum(CASE WHEN dias_atraso > 90 THEN 1 ELSE 0 END) / count(*) AS t FROM ban_emprestimos WHERE canal <> 'correspondente' GROUP BY canal) x", ['7']]],
  ],
  'seguros-sinistros': [
    // estimativa
    ['Quase toda apólice tem 0, 1 ou 2 sinistros por ano', ['SELECT 100.0 * count(*) / (SELECT count(*) FROM seg_apolices) >= 99 FROM seg_apolices a WHERE (SELECT count(*) FROM seg_sinistros s WHERE s.apolice_id = a.id) <= 2', ['true']]],
    ['cerca de 1%', 'premissa da estimativa'],
    ['800 ×', ['SELECT count(*) FROM seg_apolices', ['800']]],
    ['1% = 8', 'conta da estimativa'],
    ['800 apólices', ['SELECT count(*) FROM seg_apolices', ['800']]],
    ['385 sinistros em 2024', ["SELECT count(*), min(year(data_sinistro)), max(year(data_sinistro)) FROM seg_sinistros", ['385', '2024', '2024']]],
    ['3 ou mais', 'regra do filtro'],
    ['>= 3', 'regra do filtro'],
    ['7 apólices de auto com 3 a 5 sinistros em 2024', ["SELECT count(*), min(n), max(n), count(DISTINCT tipo) FROM (SELECT a.id, a.tipo, count(*) AS n FROM seg_sinistros s JOIN seg_apolices a ON a.id = s.apolice_id GROUP BY a.id, a.tipo HAVING count(*) >= 3) x", ['7', '3', '5', '1']]],
    ['nenhuma outra passou de 2', ["SELECT max(n) FROM (SELECT count(*) AS n FROM seg_sinistros GROUP BY apolice_id HAVING count(*) < 3) x", ['2']]],
    ['essas 7', ['SELECT count(*) FROM (SELECT apolice_id FROM seg_sinistros GROUP BY apolice_id HAVING count(*) >= 3) x', ['7']]],
    ['3º sinistro', 'proposta da recomendação'],
  ],
  'locacao-ocupacao': [
    // estimativa
    ['cerca de 75% dos dias', 'premissa da estimativa'],
    ['30 SUVs fariam em março (31 dias)', ["SELECT count(*), (SELECT max(data_retirada + dias - 1) FROM loc_locacoes) FROM loc_carros WHERE categoria = 'suv'", ['30', '2024-03-31']]],
    ['30 carros × 31 dias', ["SELECT count(*) FROM loc_carros WHERE categoria = 'suv'", ['30']]],
    ['= 930 dias disponíveis; 75% de 930 ≈ 700 diárias', 'conta da estimativa'],
    ['150 carros: 60 econômicos, 45 intermediários, 30 SUVs e 15 executivos', ["SELECT count(*), sum(CASE WHEN categoria = 'economico' THEN 1 ELSE 0 END), sum(CASE WHEN categoria = 'intermediario' THEN 1 ELSE 0 END), sum(CASE WHEN categoria = 'suv' THEN 1 ELSE 0 END), sum(CASE WHEN categoria = 'executivo' THEN 1 ELSE 0 END) FROM loc_carros", ['150', '60', '45', '30', '15']]],
    ['março de 2024, um mês de 31 dias', ["SELECT min(data_retirada), max(data_retirada + dias - 1) FROM loc_locacoes", ['2024-03-01', '2024-03-31']]],
    ['31% dos dias de março (291 diárias para 30 carros)', ["SELECT round(100.0 * sum(l.dias) / (30 * 31)), sum(l.dias) FROM loc_locacoes l JOIN loc_carros c ON c.id = l.carro_id WHERE c.categoria = 'suv'", ['31', '291']]],
    ['mais de 70%', ["SELECT min(100.0 * d / (n * 31)) > 70 FROM (SELECT c.categoria, sum(l.dias) AS d FROM loc_locacoes l JOIN loc_carros c ON c.id = l.carro_id GROUP BY c.categoria) x JOIN (SELECT categoria, count(*) AS n FROM loc_carros GROUP BY categoria) y ON x.categoria = y.categoria WHERE x.categoria <> 'suv'", ['true']]],
    ['(carros × 31)', 'fórmula da ocupação'],
  ],
  'varejo-queda-loja': [
    // estimativa
    ['4 categorias em quantidades parecidas', ["SELECT count(*), max(n) <= 1.2 * min(n) FROM (SELECT categoria, count(*) AS n FROM var_vendas WHERE loja_id = 1 AND mes < '2024-08' GROUP BY categoria) x", ['4', 'true']]],
    ['4 partes iguais é 1/4 = 25%', 'conta da estimativa'],
    ['6 lojas', ['SELECT count(*) FROM var_lojas', ['6']]],
    ['cerca de 40% de julho para agosto de 2024', ["SELECT round(100.0 * (1 - sum(CASE WHEN mes = '2024-08' THEN valor ELSE 0 END) / sum(CASE WHEN mes = '2024-07' THEN valor ELSE 0 END))) FROM var_vendas WHERE loja_id = 1", ['40']]],
    ["'2024-07' a '2024-09'", 'filtro pedido'],
    ['8 vendas em julho para 2 em agosto e 2 em setembro', ["SELECT sum(CASE WHEN mes = '2024-07' THEN 1 ELSE 0 END), sum(CASE WHEN mes = '2024-08' THEN 1 ELSE 0 END), sum(CASE WHEN mes = '2024-09' THEN 1 ELSE 0 END) FROM var_vendas WHERE loja_id = 1 AND categoria = 'perfumaria'", ['8', '2', '2']]],
    ['julho a setembro de 2024', 'período pedido'],
  ],
  'cimento-participacao': [
    // estimativa (antes de '2º semestre', que apagaria parte do trecho)
    ['cerca de 1,7 milhão de toneladas no 2º semestre', ["SELECT round(sum(toneladas) / 100000) / 10 FROM cim_mercado WHERE regiao = 'Nordeste' AND trimestre IN ('2024-T3', '2024-T4')", ['1.7']]],
    ['mantido 29% de participação', ["SELECT round(100.0 * sum(CASE WHEN empresa = 'Pedraluz' THEN toneladas ELSE 0 END) / sum(toneladas)) FROM cim_mercado WHERE regiao = 'Nordeste' AND trimestre IN ('2024-T1', '2024-T2')", ['29']]],
    ['1.700 mil × 29%', ["SELECT round(sum(toneladas) / 100000) * 100, (SELECT round(100.0 * sum(CASE WHEN empresa = 'Pedraluz' THEN toneladas ELSE 0 END) / sum(toneladas)) FROM cim_mercado WHERE regiao = 'Nordeste' AND trimestre IN ('2024-T1', '2024-T2')) FROM cim_mercado WHERE regiao = 'Nordeste' AND trimestre IN ('2024-T3', '2024-T4')", ['1700', '29']]],
    ['≈ 493 mil', 'conta da estimativa'],
    ['15 estados', ['SELECT count(DISTINCT uf) FROM cim_mercado', ['15']]],
    ['No 1º semestre de 2024, a empresa tinha perto de 29%', ["SELECT round(100.0 * sum(CASE WHEN empresa = 'Pedraluz' THEN toneladas ELSE 0 END) / sum(toneladas)) FROM cim_mercado WHERE regiao = 'Nordeste' AND trimestre IN ('2024-T1', '2024-T2')", ['29']]],
    ['caiu de 29% no 1º semestre para 13% no 2º', ["SELECT round(100.0 * sum(CASE WHEN empresa = 'Pedraluz' AND trimestre IN ('2024-T1', '2024-T2') THEN toneladas ELSE 0 END) / sum(CASE WHEN trimestre IN ('2024-T1', '2024-T2') THEN toneladas ELSE 0 END)), round(100.0 * sum(CASE WHEN empresa = 'Pedraluz' AND trimestre IN ('2024-T3', '2024-T4') THEN toneladas ELSE 0 END) / sum(CASE WHEN trimestre IN ('2024-T3', '2024-T4') THEN toneladas ELSE 0 END)) FROM cim_mercado WHERE regiao = 'Nordeste'", ['29', '13']]],
    ['perto de 30%', ["SELECT min(t) >= 28 AND max(t) <= 32 FROM (SELECT 100.0 * sum(CASE WHEN empresa = 'Pedraluz' THEN toneladas ELSE 0 END) / sum(toneladas) AS t FROM cim_mercado WHERE regiao <> 'Nordeste' AND trimestre IN ('2024-T3', '2024-T4') GROUP BY regiao) x", ['true']]],
    ["'2024-T3' e '2024-T4'", 'filtro pedido'],
    ['2º semestre', 'período pedido'],
    ['1º semestre', 'período comparado (conferido acima)'],
  ],
  'energia-inadimplencia': [
    // estimativa: casa hipotética, não é dado da base
    ['perto de 200 kWh por mês', 'premissa da estimativa'],
    ['aumentar o consumo em 50%', 'premissa da estimativa'],
    ['200 + 50% de 200 = 300 kWh', 'conta da estimativa'],
    ['uma conta 50% maior', 'conta da estimativa'],
    ['300 clientes em 5 cidades', ['SELECT count(*), count(DISTINCT cidade) FROM ene_clientes', ['300', '5']]],
    ['setembro de 2024', ["SELECT count(*) FROM ene_faturas WHERE mes = '2024-09'", ['300']]],
    ['mais de 30 dias', 'definição de atraso'],
    ["'2024-08' e '2024-09'", 'filtro pedido'],
    ['pelo menos 20 faturas', 'corte pedido'],
    ['46 das 120 faturas', ["SELECT sum(CASE WHEN f.dias_atraso > 30 THEN 1 ELSE 0 END), count(*) FROM ene_faturas f JOIN ene_clientes c ON c.id = f.cliente_id WHERE c.cidade = 'Vale do Sino' AND f.mes IN ('2024-08', '2024-09')", ['46', '120']]],
  ],
  'bi-painel': [
    // estimativa
    ['cerca de 200 mil reais por mês', ["SELECT count(*), min(m) >= 190000 AND max(m) <= 210000 FROM (SELECT loja, avg(r) AS m FROM (SELECT loja, mes, sum(receita) AS r FROM bi_vendas_mensais WHERE canal = 'loja' GROUP BY loja, mes) x GROUP BY loja) y", ['3', 'true']]],
    ['juntando as 3', ['SELECT count(DISTINCT loja) FROM bi_vendas_mensais', ['3']]],
    ['3 × 200 mil', ["SELECT count(*), min(m) >= 190000 AND max(m) <= 210000 FROM (SELECT loja, avg(r) AS m FROM (SELECT loja, mes, sum(receita) AS r FROM bi_vendas_mensais WHERE canal = 'loja' GROUP BY loja, mes) x GROUP BY loja) y", ['3', 'true']]],
    ['= 600 mil reais por mês', 'conta da estimativa'],
    ['3 lojas', ['SELECT count(DISTINCT loja) FROM bi_vendas_mensais', ['3']]],
    ['acompanhar 2024 mês a mês', ["SELECT count(DISTINCT mes), min(mes), max(mes) FROM bi_vendas_mensais", ['12', '2024-01', '2024-12']]],
    ['ao longo dos 12 meses', ['SELECT count(DISTINCT mes) FROM bi_vendas_mensais', ['12']]],
    ['nesses 5 meses', ["SELECT count(*), min(mes), max(mes), count(DISTINCT loja) FROM (SELECT mes, loja FROM bi_vendas_mensais GROUP BY mes, loja HAVING sum(receita) < sum(meta)) x", ['5', '2024-04', '2024-08', '1']]],
    ['nas linhas do app a meta é 0', ["SELECT count(*) FILTER (WHERE canal = 'app' AND meta <> 0), count(*) FILTER (WHERE canal = 'loja' AND meta = 0) FROM bi_vendas_mensais", ['0', '0']]],
    ['ficou 20% abaixo da meta', ["SELECT round(100 * (1 - sum(receita) / sum(meta))) FROM bi_vendas_mensais WHERE loja = 'Litoral' AND mes BETWEEN '2024-04' AND '2024-08'", ['20']]],
    ['cerca de 50% de março para abril', ["SELECT round(100 * (sum(meta) FILTER (WHERE mes = '2024-04') / sum(meta) FILTER (WHERE mes = '2024-03') - 1)) BETWEEN 45 AND 55 FROM bi_vendas_mensais WHERE loja = 'Litoral'", ['true']]],
  ],
};
/** Afirmações sem número no texto, mas conferidas do mesmo jeito. */
const AFIRMACOES: Record<string, [trecho: string, sql: string, esperado: string[]][]> = {
  'bi-painel': [
    ['abaixo da meta de abril a agosto', "SELECT count(*), min(mes), max(mes) FROM (SELECT mes FROM bi_vendas_mensais GROUP BY mes HAVING sum(receita) < sum(meta)) x", ['5', '2024-04', '2024-08']],
    ['só a loja Litoral explica isso', "SELECT string_agg(DISTINCT loja, ',') FROM (SELECT mes, loja FROM bi_vendas_mensais GROUP BY mes, loja HAVING sum(receita) < sum(meta)) x", ['Litoral']],
    ['a receita seguiu no nível do resto do ano', "SELECT abs(avg(r) FILTER (WHERE mes BETWEEN '2024-04' AND '2024-08') / avg(r) FILTER (WHERE mes NOT BETWEEN '2024-04' AND '2024-08') - 1) < 0.05 FROM (SELECT mes, sum(receita) AS r FROM bi_vendas_mensais WHERE loja = 'Litoral' GROUP BY mes) x", ['true']],
    ['mais que dobrou de janeiro a dezembro', "SELECT sum(CASE WHEN mes = '2024-12' THEN receita ELSE 0 END) > 2 * sum(CASE WHEN mes = '2024-01' THEN receita ELSE 0 END) FROM bi_vendas_mensais WHERE canal = 'app'", ['true']],
  ],
  'telecom-churn': [
    ['quase sempre por preço', "SELECT 100.0 * sum(CASE WHEN motivo = 'preco' THEN 1 ELSE 0 END) / count(*) >= 70 FROM tel_clientes WHERE plano_id = 3 AND cancelou = 1", ['true']],
  ],
  'energia-inadimplencia': [
    ['ficou bem acima do das outras', "SELECT min(CASE WHEN c.cidade = 'Vale do Sino' THEN 0 ELSE 1 END) FROM (SELECT c.cidade, sum(f.consumo_kwh) AS k FROM ene_faturas f JOIN ene_clientes c ON c.id = f.cliente_id WHERE f.mes IN ('2024-08', '2024-09') GROUP BY c.cidade ORDER BY k DESC LIMIT 1) c", ['0']],
  ],
};

function textosConferidos(c: SelecaoCase): string {
  const partes = [c.contexto];
  for (const e of c.etapas) {
    partes.push(e.pergunta);
    if (e.tipo === 'estimativa') partes.push(e.raciocinio);
    if (e.tipo === 'grafico') partes.push(...e.itens.map((i) => i.pergunta));
    if (e.tipo === 'sql' && e.explicacao) partes.push(e.explicacao);
    if (e.tipo === 'recomendacao') partes.push(e.exemplo);
  }
  return partes.join('\n').replace(/\s+/g, ' ');
}

async function confere(sql: string, esperado: string[], db: NodeRunner = A): Promise<void> {
  const linha = (await db.run(sql)).rows[0].map((v) => v ?? 'NULL');
  const norm = (v: string) => (v.trim() !== '' && !isNaN(Number(v)) ? String(Number(v)) : v);
  expect(linha.map(norm), sql).toEqual(esperado.map(norm));
}

describe('Sala de Cases: números citados conferem com a base A (semente 1)', () => {
  it.each(cases.map((c) => [c.id, c] as [string, SelecaoCase]))('%s: todo número citado tem conferência', (_id, c) => {
    let texto = textosConferidos(c);
    for (const [trecho] of NUMEROS[c.id] ?? []) {
      expect(texto, `trecho "${trecho}" não aparece`).toContain(trecho);
      texto = texto.split(trecho).join(' ');
    }
    for (const k of COMUNS) texto = texto.split(k).join(' ');
    expect(texto.match(/.{0,30}\d.{0,30}/g) ?? [], 'número sem conferência').toEqual([]);
  });

  it.each(cases.map((c) => [c.id, c] as [string, SelecaoCase]))('%s: as consultas de conferência batem', async (_id, c) => {
    const texto = textosConferidos(c);
    for (const [, conf] of NUMEROS[c.id] ?? []) if (typeof conf !== 'string') await confere(conf[0], conf[1]);
    for (const [trecho, sql, esp] of AFIRMACOES[c.id] ?? []) {
      expect(texto).toContain(trecho);
      await confere(sql, esp);
    }
  });
});

describe('Sala de Cases: padrões plantados, com contagem exata nas sementes 1 e 2', () => {
  const nas = async (sql: string, s1: string[], s2: string[]) => { await confere(sql, s1, A); await confere(sql, s2, B); };

  it('telecom: o Controle 15GB tem o maior churn', async () => {
    await nas('SELECT sum(cancelou), count(*) FROM tel_clientes WHERE plano_id = 3', ['101', '302'], ['81', '279']);
    await nas('SELECT plano_id FROM tel_clientes GROUP BY plano_id ORDER BY avg(cancelou) DESC, plano_id LIMIT 1', ['3'], ['3']);
  });
  it('banco: o canal correspondente tem a maior inadimplência', async () => {
    await nas("SELECT sum(CASE WHEN dias_atraso > 90 THEN 1 ELSE 0 END), count(*) FROM ban_emprestimos WHERE canal = 'correspondente'", ['53', '225'], ['33', '202']);
    await nas('SELECT canal FROM ban_emprestimos GROUP BY canal ORDER BY avg(CASE WHEN dias_atraso > 90 THEN 1.0 ELSE 0 END) DESC, canal LIMIT 1', ['correspondente'], ['correspondente']);
  });
  it('seguros: só apólices de auto passam de 2 sinistros', async () => {
    const sql = "SELECT count(*), sum(CASE WHEN a.tipo = 'auto' THEN 1 ELSE 0 END) FROM (SELECT apolice_id FROM seg_sinistros GROUP BY apolice_id HAVING count(*) >= 3) x JOIN seg_apolices a ON a.id = x.apolice_id";
    await nas(sql, ['7', '7'], ['7', '7']);
  });
  it('locação: o SUV tem a menor ocupação', async () => {
    await nas("SELECT sum(l.dias) FROM loc_locacoes l JOIN loc_carros c ON c.id = l.carro_id WHERE c.categoria = 'suv'", ['291'], ['325']);
    const menor = "SELECT x.categoria FROM (SELECT c.categoria, sum(l.dias) AS d FROM loc_locacoes l JOIN loc_carros c ON c.id = l.carro_id GROUP BY c.categoria) x JOIN (SELECT categoria, count(*) AS n FROM loc_carros GROUP BY categoria) y ON x.categoria = y.categoria ORDER BY 1.0 * d / n, x.categoria LIMIT 1";
    await nas(menor, ['suv'], ['suv']);
  });
  it('varejo: a perfumaria da Shopping Norte quase some em agosto e setembro', async () => {
    await nas("SELECT count(*) FROM var_vendas WHERE loja_id = 1 AND categoria = 'perfumaria' AND mes >= '2024-08'", ['4'], ['4']);
    await nas("SELECT min(n) FROM (SELECT count(*) AS n FROM var_vendas WHERE NOT (loja_id = 1 AND categoria = 'perfumaria' AND mes >= '2024-08') GROUP BY loja_id, mes, categoria) x", ['8'], ['8']);
  });
  it('banco: a premissa da estimativa é a meta interna do Aurora, não um número de mercado', () => {
    const e = selecaoCaseById('banco-inadimplencia')!.etapas[2];
    expect(e.pergunta).toMatch(/meta interna do Aurora/);
    expect(e.pergunta).not.toMatch(/saudável|mercado/);
  });
  it('números das estimativas que são dados da base: 900 contratos (banco) e 1,7 milhão de t no Nordeste (cimento)', async () => {
    await nas('SELECT count(*) FROM ban_emprestimos', ['900'], ['900']);
    await nas("SELECT round(sum(toneladas) / 100000) / 10 FROM cim_mercado WHERE regiao = 'Nordeste' AND trimestre IN ('2024-T3', '2024-T4')", ['1.7'], ['1.7']);
  });
  it('cimento: no 2º semestre a Pedraluz tem a menor participação no Nordeste', async () => {
    const sql = "SELECT regiao, round(100.0 * sum(CASE WHEN empresa = 'Pedraluz' THEN toneladas ELSE 0 END) / sum(toneladas), 1) AS p FROM cim_mercado WHERE trimestre IN ('2024-T3', '2024-T4') GROUP BY regiao ORDER BY p, regiao LIMIT 1";
    await nas(sql, ['Nordeste', '12.6'], ['Nordeste', '11.2']);
  });
  it('energia: só Vale do Sino passa de 20 faturas em atraso em agosto e setembro', async () => {
    const e = selecaoCaseById('energia-inadimplencia')!.etapas[3] as EtapaSql;
    for (const [db, n] of [[A, '46'], [B, '49']] as const) {
      const r = (await db.run(e.consultaOficial)).rows;
      expect(r).toHaveLength(1);
      expect([r[0][0], r[0][3]]).toEqual(['Vale do Sino', n]);
    }
  });
  it('bi: a Litoral fica abaixo da meta em 5 meses (abril a agosto) e nenhuma outra loja fica', async () => {
    const sql = "SELECT count(*), min(mes), max(mes), string_agg(DISTINCT loja, ',') FROM (SELECT mes, loja FROM bi_vendas_mensais GROUP BY mes, loja HAVING sum(receita) < sum(meta)) x";
    await nas(sql, ['5', '2024-04', '2024-08', 'Litoral'], ['5', '2024-04', '2024-08', 'Litoral']);
  });
});

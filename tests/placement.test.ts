import { beforeAll, describe, expect, it } from 'vitest';
import { casesOfDistrict, placementItems, placementOf } from '../src/content/index';
import { parsePlacement, serializeRows, type MiniTabela, type PlacementItem } from '../src/content/schema';
import { auroraSchema } from '../src/data/schema';
import { emptyProgress, masteredConcepts, placementMastery, recordPlacementAnswer, withPlacement } from '../src/progress/model';
import { createNodeRunner, type NodeRunner } from './node/duckNode';
import { rodarNasMinis } from './node/miniTabelas';

/** Roda a consulta de um item prever-saida com as mini-tabelas dele (tabela e, se houver, tabela_2). */
const rodarItem = (A: NodeRunner, it: PlacementItem) => rodarNasMinis(A, [it.tabela, it.tabela2], it.consulta!);

const D1 = ['select-colunas', 'where-filtros', 'ordenacao-limite', 'null-logica', 'operadores-logicos', 'qualidade-dados'];

describe('formato do nivelamento (parsePlacement)', () => {
  const base = `distrito: 3
nome: Distrito de teste
itens:
  - id: t-01
    tipo: logica
    conceitos: [x]
    pergunta: Quanto é 1 + 1?
    opcoes: ["2", "3"]
    resposta: 0
    explicacao: Soma simples.
  - id: t-02
    tipo: prever-saida
    conceitos: [y]
    pergunta: O que sai?
    tabela:
      nome: numeros_mini
      colunas: [n INTEGER]
      linhas: [[1], [2]]
    consulta: SELECT n FROM numeros_mini WHERE n > 1
    opcoes: ["2", "1 | 2"]
    resposta: 0
    explicacao: Só o 2 é maior que 1.
  - id: t-03
    tipo: achar-erro
    conceitos: [z]
    pergunta: Qual linha está errada?
    consulta_errada: |
      SELECT id
      FROM clientes
      WHERE uf = SP
    linha_do_erro: 3
    consulta_certa: |
      SELECT id
      FROM clientes
      WHERE uf = 'SP'
    explicacao: Texto vai entre aspas.
`;
  it('lê distrito, nome e itens dos três tipos; achar-erro vira opções por linha', () => {
    const p = parsePlacement(base, 't.yaml');
    expect(p.distrito).toBe(3);
    expect(p.nome).toBe('Distrito de teste');
    expect(p.itens.map((i) => i.tipo)).toEqual(['logica', 'prever-saida', 'achar-erro']);
    expect(p.itens[1].tabela?.nome).toBe('numeros_mini');
    const erro = p.itens[2];
    expect(erro.opcoes).toEqual(['SELECT id', 'FROM clientes', 'WHERE uf = SP']);
    expect(erro.resposta).toBe(2);
    expect(erro.linhaDoErro).toBe(3);
  });

  const quebra = (de: string, para: string) => () => parsePlacement(base.replace(de, para), 't.yaml');
  it('recusa itens malformados', () => {
    expect(quebra('tipo: logica', 'tipo: investigacao')).toThrow(/tipo/);
    expect(quebra('resposta: 0\n    explicacao: Soma', 'resposta: 5\n    explicacao: Soma')).toThrow(/resposta/);
    expect(quebra('conceitos: [x]', 'conceitos: []')).toThrow(/conceitos/);
    expect(quebra('nome: numeros_mini', 'nome: numeros')).toThrow(/_mini/);
    expect(quebra('    consulta: SELECT n FROM numeros_mini WHERE n > 1\n', '')).toThrow(/consulta/);
    expect(quebra('linha_do_erro: 3', 'linha_do_erro: 4')).toThrow(/linha_do_erro/);
    expect(quebra('    explicacao: Soma simples.\n', '')).toThrow(/explicacao/);
    expect(quebra('id: t-02', 'id: t-01')).toThrow(/repetido/);
    expect(quebra('opcoes: ["2", "3"]', 'opcoes: ["2", "2"]')).toThrow(/opç/);
    expect(quebra('distrito: 3', 'distrito: x')).toThrow(/distrito/);
  });
});

describe('nivelamento do Distrito 1', () => {
  const itens = placementItems(1);
  it('tem nome e 10 itens só com os conceitos do D1', () => {
    expect(placementOf(1)?.nome).toBeTruthy();
    expect(itens).toHaveLength(10);
    for (const it of itens) for (const k of it.conceitos) expect(D1, `${it.id}: ${k}`).toContain(k);
  });
  it('cobre cada conceito, com 2 ou mais itens para null-logica e operadores-logicos', () => {
    const n = (k: string) => itens.filter((i) => i.conceitos.includes(k)).length;
    for (const k of D1) expect(n(k), k).toBeGreaterThanOrEqual(1);
    expect(n('null-logica')).toBeGreaterThanOrEqual(2);
    expect(n('operadores-logicos')).toBeGreaterThanOrEqual(2);
  });
  it('mistura prever-saida, achar-erro e logica', () => {
    expect(new Set(itens.map((i) => i.tipo))).toEqual(new Set(['prever-saida', 'achar-erro', 'logica']));
  });
  it('mini-tabelas terminam em _mini e não colidem com o Banco Aurora', () => {
    const aurora = new Set(auroraSchema().map((t) => t.name));
    for (const it of itens) if (it.tabela) {
      expect(it.tabela.nome).toMatch(/_mini$/);
      expect(aurora.has(it.tabela.nome)).toBe(false);
    }
  });
  it('outro distrito sem arquivo não tem itens', () => {
    expect(placementItems(99)).toEqual([]);
    expect(placementOf(99)).toBeUndefined();
  });
});

describe('nivelamento com duas mini-tabelas', () => {
  it('prever-saida com tabela_2: as duas tabelas são criadas e a opção certa é a saída real', async () => {
    const p = parsePlacement(`distrito: 3
itens:
  - id: t-01
    tipo: prever-saida
    conceitos: [left-join]
    pergunta: O que sai?
    tabela: { nome: cartoes_mini, colunas: [id INTEGER, cliente_id INTEGER], linhas: [[10, 1], [12, 3]] }
    tabela_2: { nome: clientes_mini, colunas: [id INTEGER, nome VARCHAR], linhas: [[1, Ana]] }
    consulta: SELECT k.id, c.nome FROM cartoes_mini k LEFT JOIN clientes_mini c ON c.id = k.cliente_id ORDER BY k.id
    opcoes: ["10, Ana", "10, Ana | 12, NULL"]
    resposta: 1
    explicacao: O LEFT guarda o cartão 12 sem par.
`, 't.yaml');
    const A = await createNodeRunner(1);
    expect(await rodarItem(A, p.itens[0])).toBe('10, Ana | 12, NULL');
  }, 60_000);
});

describe('nivelamento do Distrito 1 conferido no DuckDB', () => {
  let A: NodeRunner;
  beforeAll(async () => { A = await createNodeRunner(1); });

  const rodarNaMini = (t: MiniTabela, sql: string, linhas?: MiniTabela['linhas']) => rodarNasMinis(A, [t], sql, linhas);
  const itens = placementItems(1);
  const byId = (id: string): PlacementItem => itens.find((i) => i.id === id)!;
  const certa = (id: string) => byId(id).opcoes[byId(id).resposta];

  it.each(itens.filter((i) => i.tipo === 'prever-saida').map((i) => [i.id, i] as [string, PlacementItem]))('%s: a opção certa é a saída real', async (_id, it) => {
    expect(await rodarItem(A, it)).toBe(it.opcoes[it.resposta]);
  });

  it.each(itens.filter((i) => i.tipo === 'achar-erro').map((i) => [i.id, i] as [string, PlacementItem]))('%s: só a linha do erro muda, e a correção funciona', async (_id, it) => {
    const errada = it.consultaErrada!.split('\n'), boa = it.consultaCerta!.split('\n');
    expect(boa).toHaveLength(errada.length);
    errada.forEach((l, k) => { if (k + 1 !== it.linhaDoErro) expect(boa[k]).toBe(l); else expect(boa[k]).not.toBe(l); });
    expect((await A.run(it.consultaCerta!)).rows.length).toBeGreaterThan(0);
    await expect(A.run(it.consultaErrada!)).rejects.toThrow();
  });

  it('n1-01: a opção certa é o que o DuckDB devolve, e a pergunta não repete o caso d1-05 nem as variantes dele', async () => {
    const it = byId('n1-01');
    const exprs = it.pergunta.match(/nesta ordem, (.*)\?/)![1].split(/, | e /);
    expect(exprs).toHaveLength(3);
    const r = (await A.run(`SELECT ${exprs.join(', ')}`)).rows[0];
    expect(r.map((v) => (v === null ? 'NULL' : v.toUpperCase())).join(', ')).toBe(certa('n1-01'));
    const d105 = casesOfDistrict(1).find((c) => c.id === 'd1-05')!;
    const norma = (p: string) => p.replace(/[()\s]/g, '').toUpperCase();
    for (const p of [d105.pergunta, ...d105.variantes.map((v) => v.pergunta)]) expect(norma(p)).not.toBe(norma(it.pergunta));
  });

  it('n1-03: AND vem antes de OR', async () => {
    // a = TRUE, b = TRUE, c = FALSE: a OR (b AND c) é TRUE; (a OR b) AND c seria FALSE.
    const r = (await A.run('SELECT TRUE OR TRUE AND FALSE, TRUE OR (TRUE AND FALSE), (TRUE OR TRUE) AND FALSE')).rows[0];
    expect(r).toEqual(['true', 'true', 'false']);
    expect(certa('n1-03')).toBe('a OR (b AND c)');
  });

  it('n1-05: há empate exatamente no corte do LIMIT 2, e só o desempate fixa o resultado', async () => {
    const it = byId('n1-05');
    // O padrão SQL não garante a ordem entre empatados; o DuckDB pode até repetir a mesma escolha numa tabela pequena,
    // então a conferência é estrutural: o 2º e o 3º colocados empatam na coluna do ORDER BY.
    const rendas = (await rodarNaMini(it.tabela!, 'SELECT renda FROM rendas_mini ORDER BY renda DESC')).split(' | ');
    expect(rendas[1]).toBe(rendas[2]);
    const comDesempate = it.consulta!.replace('ORDER BY renda DESC', 'ORDER BY renda DESC, id');
    const linhas = it.tabela!.linhas;
    expect(await rodarNaMini(it.tabela!, comDesempate, [...linhas].reverse())).toBe(await rodarNaMini(it.tabela!, comDesempate));
    expect(certa('n1-05')).toMatch(/^Não/);
  });

  it('n1-08: só os cartões que podem esconder uma violação precisam ser virados (e não é o caso d1-10)', async () => {
    // Regra: private ⇒ tem gerente. Cada cartão mostra um lado; o outro pode ser qualquer um.
    const t: MiniTabela = { nome: 'cartoes_mini', colunas: ['cartao VARCHAR', 'private BOOLEAN', 'tem_gerente BOOLEAN'], linhas: [] };
    const linhas: (string | null)[][] = [];
    for (const p of [true, false]) for (const g of [true, false]) {
      linhas.push([p ? 'private' : 'varejo', String(p), String(g)]);
      linhas.push([g ? 'tem gerente' : 'sem gerente', String(p), String(g)]);
    }
    const saida = await rodarNaMini(t, 'SELECT DISTINCT cartao FROM cartoes_mini WHERE private AND NOT tem_gerente ORDER BY cartao', linhas);
    expect(saida).toBe('private | sem gerente');
    expect(certa('n1-08')).toBe('private e sem gerente');
    const d110 = casesOfDistrict(1).find((c) => c.id === 'd1-10')!;
    expect(byId('n1-08').pergunta).not.toMatch(/R\$ 10\.000/);
    for (const v of d110.variantes) expect(v.pergunta).not.toContain('gerente');
  });
  it('só cobra o que o D1 ensina: nada de LIKE nem DISTINCT', () => {
    for (const it of itens) expect(`${it.consulta ?? ''} ${it.consultaCerta ?? ''} ${it.pergunta}`, it.id).not.toMatch(/\bLIKE\b|\bDISTINCT\b/i);
  });
});

// Conceitos do Distrito 2: os que os casos do distrito usam.
const D2 = [...new Set(casesOfDistrict(2).flatMap((c) => c.conceitos))];

describe('nivelamento do Distrito 2', () => {
  const itens = placementItems(2);
  const n = (k: string) => itens.filter((i) => i.conceitos.includes(k)).length;
  it('distrito 2: 12 a 14 itens, ids únicos, cada conceito com ≥ 2 itens e having e media-de-medias com ≥ 3', () => {
    expect(D2).toHaveLength(6);
    expect(placementOf(2)?.nome).toBeTruthy();
    expect(itens.length).toBeGreaterThanOrEqual(12);
    expect(itens.length).toBeLessThanOrEqual(14);
    expect(new Set(itens.map((i) => i.id)).size).toBe(itens.length);
    for (const it of itens) for (const k of it.conceitos) expect(D2, `${it.id}: ${k}`).toContain(k);
    for (const k of D2) expect(n(k), k).toBeGreaterThanOrEqual(2);
    expect(n('having')).toBeGreaterThanOrEqual(3);
    expect(n('media-de-medias')).toBeGreaterThanOrEqual(3);
  });
  it('distrito 2: mistura os três tipos, e as mini-tabelas terminam em _mini sem colidir com o Banco Aurora', () => {
    expect(new Set(itens.map((i) => i.tipo))).toEqual(new Set(['prever-saida', 'achar-erro', 'logica']));
    const aurora = new Set(auroraSchema().map((t) => t.name));
    for (const it of itens) if (it.tabela) {
      expect(it.tabela.nome).toMatch(/_mini$/);
      expect(aurora.has(it.tabela.nome)).toBe(false);
    }
  });
});

describe('nivelamento do Distrito 2 conferido no DuckDB', () => {
  let A: NodeRunner;
  beforeAll(async () => { A = await createNodeRunner(1); });
  const itens = placementItems(2);
  const byId = (id: string): PlacementItem => itens.find((i) => i.id === id)!;
  const certa = (id: string) => byId(id).opcoes[byId(id).resposta];

  it.each(itens.filter((i) => i.tipo === 'prever-saida').map((i) => [i.id, i] as [string, PlacementItem]))('distrito 2: cada resposta de prever-saida é a saída real no DuckDB (%s)', async (_id, it) => {
    expect(await rodarItem(A, it)).toBe(it.opcoes[it.resposta]);
  });

  it.each(itens.filter((i) => i.tipo === 'achar-erro').map((i) => [i.id, i] as [string, PlacementItem]))('distrito 2: consulta_certa e consulta_errada dos achar-erro rodam e diferem (%s)', async (_id, it) => {
    const errada = it.consultaErrada!.split('\n'), boa = it.consultaCerta!.split('\n');
    expect(boa).toHaveLength(errada.length);
    errada.forEach((l, k) => { if (k + 1 !== it.linhaDoErro) expect(boa[k]).toBe(l); else expect(boa[k]).not.toBe(l); });
    const [rc, re] = [await A.run(it.consultaCerta!), await A.run(it.consultaErrada!)];
    expect(rc.rows.length).toBeGreaterThan(0);
    expect(serializeRows(re.rows)).not.toBe(serializeRows(rc.rows));
  });

  it('n2-05: coluna fora do GROUP BY e fora de agregação dá erro', async () => {
    await expect(A.run('SELECT cidade, nome, COUNT(*) FROM clientes GROUP BY cidade')).rejects.toThrow(/GROUP BY/);
    expect(certa('n2-05')).toMatch(/^Erro/);
  });

  it('n2-07: agregação no WHERE dá erro', async () => {
    await expect(A.run("SELECT conta_id, COUNT(*) FROM transacoes WHERE COUNT(*) > 3 GROUP BY conta_id")).rejects.toThrow(/aggregate/i);
    expect(certa('n2-07')).toMatch(/^Erro/);
  });

  it('n2-11: média das taxas × taxa geral', async () => {
    const r = (await A.run(`SELECT ROUND(AVG(100.0 * aceitas / ofertas), 1), ROUND(100.0 * SUM(aceitas) / SUM(ofertas), 1)
      FROM (VALUES ('A', 20, 10), ('B', 180, 9)) t(campanha, ofertas, aceitas)`)).rows[0];
    expect(r).toEqual(['27.5', '9.5']);
    expect(certa('n2-11')).toMatch(/^9,5%/);
  });

  it('n2-13: a agência vence em cada segmento e perde no total (Simpson)', async () => {
    const t = `(VALUES ('agencia', 'varejo', 90, 9), ('agencia', 'alta_renda', 10, 4), ('app', 'varejo', 20, 1), ('app', 'alta_renda', 80, 24)) t(canal, segmento, ofertas, aceitas)`;
    const seg = (await A.run(`SELECT segmento, canal, 100.0 * aceitas / ofertas FROM ${t} ORDER BY segmento, canal`)).rows;
    expect(seg).toEqual([['alta_renda', 'agencia', '40.0'], ['alta_renda', 'app', '30.0'], ['varejo', 'agencia', '10.0'], ['varejo', 'app', '5.0']]);
    const tot = (await A.run(`SELECT canal, 100.0 * SUM(aceitas) / SUM(ofertas) FROM ${t} GROUP BY canal ORDER BY canal`)).rows;
    expect(tot).toEqual([['agencia', '13.0'], ['app', '25.0']]);
    expect(certa('n2-13')).toMatch(/^A agência/);
  });
});

describe('domínio pelo nivelamento', () => {
  const itens = [
    { conceitos: ['a'] }, { conceitos: ['a', 'b'] }, { conceitos: ['c'] }, { conceitos: ['d'] },
  ];
  it('conceito vira dominado só com todos os itens certos e sem "Chute"', () => {
    const r = placementMastery(itens, [
      { correto: true, confianca: 2 }, { correto: true, confianca: 1 }, { correto: false, confianca: 2 }, { correto: true, confianca: 0 },
    ]);
    expect(r.sort()).toEqual(['a', 'b']);
  });
  it('um erro derruba todos os conceitos do item', () => {
    expect(placementMastery(itens, [
      { correto: true, confianca: 2 }, { correto: false, confianca: 2 }, { correto: true, confianca: 2 }, { correto: true, confianca: 2 },
    ]).sort()).toEqual(['c', 'd']);
  });
  it('item sem resposta não conta como certo', () => {
    expect(placementMastery(itens, [{ correto: true, confianca: 2 }])).toEqual([]);
  });
  it('acertar com "Chute" não domina, mesmo com o resto certo', () => {
    expect(placementMastery(itens, [
      { correto: true, confianca: 0 }, { correto: true, confianca: 2 }, { correto: true, confianca: 2 }, { correto: true, confianca: 2 },
    ]).sort()).toEqual(['b', 'c', 'd']);
  });
  it('o resultado salvo entra em masteredConcepts', () => {
    const p = withPlacement(emptyProgress(), placementMastery(itens.slice(0, 1), [{ correto: true, confianca: 1 }]), new Date('2026-12-21T12:00:00Z'));
    expect(masteredConcepts(p, []).has('a')).toBe(true);
  });
});

describe('registro das respostas do nivelamento', () => {
  const item: PlacementItem = {
    id: 'n1-02', tipo: 'prever-saida', pergunta: '?', conceitos: ['null-logica'], opcoes: ['x', 'y'], resposta: 0, explicacao: '.',
  };
  it('cada resposta vira um evento de modo nivelamento com a confiança', () => {
    const now = new Date('2026-12-21T12:00:00Z');
    let p = recordPlacementAnswer(emptyProgress(), item, { escolha: 1, confianca: 0, segundos: 12 }, now);
    expect(p.events).toEqual([{
      at: now.toISOString(), caseId: 'n1-02', tipo: 'prever-saida', conceitos: ['null-logica'], modo: 'nivelamento',
      correto: false, dicas: 0, segundos: 12, confianca: 0,
    }]);
    p = recordPlacementAnswer(p, item, { escolha: 0, confianca: 2, segundos: 5 }, new Date('2026-12-21T12:01:00Z'));
    expect(p.events.map((e) => [e.correto, e.confianca])).toEqual([[false, 0], [true, 2]]);
    expect(p.records).toEqual({});
  });
});

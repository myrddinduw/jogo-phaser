import { beforeAll, describe, expect, it } from 'vitest';
import { allCases } from '../src/content/index';
import { parseCase, type Case, type MiniTabela } from '../src/content/schema';
import { compareResults } from '../src/engine/compare';
import { portabilityNotes } from '../src/engine/portability';
import { createNodeRunner, type NodeRunner } from './node/duckNode';
import { rodarNasMinis } from './node/miniTabelas';

let A: NodeRunner, B: NodeRunner, Aembaralhada: NodeRunner;
beforeAll(async () => {
  [A, B, Aembaralhada] = await Promise.all([createNodeRunner(1), createNodeRunner(2), createNodeRunner(1, { embaralhar: 99 })]);
});

/** Mesmo resultado nas duas ordens físicas: mesma sequência se a ordem importa, mesmo conjunto se não. */
async function resultadoEstavel(sql: string, ordem: boolean): Promise<boolean> {
  const [x, y] = [(await A.run(sql)).rows.map((r) => JSON.stringify(r)), (await Aembaralhada.run(sql)).rows.map((r) => JSON.stringify(r))];
  if (!ordem) { x.sort(); y.sort(); }
  return JSON.stringify(x) === JSON.stringify(y);
}

/** Cria a tabela de exemplo (e a tabela_2, nos casos de JOIN) como TEMP TABLE, roda a consulta e devolve a saída como texto de opção. */
const rodarNaMini = (t: MiniTabela, sql: string, t2?: MiniTabela): Promise<string> => rodarNasMinis(A, [t, t2], sql);

const cases = allCases();
const withQuery = cases.filter((c) => c.consultaOficial);

describe('conteúdo', () => {
  it('existe pelo menos um caso e os ids são únicos', () => {
    expect(cases.length).toBeGreaterThan(0);
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  });

  it.each(withQuery.map((c) => [c.id, c] as [string, Case]))('%s: consulta oficial roda nas bases A e B', async (_id, c) => {
    for (const db of [A, B]) {
      const r = await db.run(c.consultaOficial!);
      if (!c.permiteVazio) expect(r.rows.length, `${c.id} vazio`).toBeGreaterThan(0);
    }
  });

  it('a base embaralhada denuncia LIMIT sem desempate (o teste de estabilidade funciona)', async () => {
    expect(await resultadoEstavel('SELECT nome FROM clientes ORDER BY uf LIMIT 5', true)).toBe(false);
    expect(await resultadoEstavel('SELECT id FROM clientes ORDER BY uf, id LIMIT 5', true)).toBe(true);
  });

  it.each(withQuery.map((c) => [c.id, c] as [string, Case]))('%s: resultado estável com outra ordem física das linhas', async (_id, c) => {
    expect(await resultadoEstavel(c.consultaOficial!, !!c.correcao.ordem)).toBe(true);
  });

  it.each(cases.filter((c) => c.tipo === 'achar-erro').map((c) => [c.id, c] as [string, Case]))('%s: a consulta errada dá resultado diferente', async (_id, c) => {
    const errada = await A.run(c.consultaErrada!);
    const certa = await A.run(c.consultaOficial!);
    expect(compareResults(errada, certa, c.correcao).ok).toBe(false);
    expect(c.linhaDoErro!).toBeLessThanOrEqual(c.consultaErrada!.split('\n').length);
  });

  it.each(cases.filter((c) => c.tipo === 'prever-saida').map((c) => [c.id, c] as [string, Case]))('%s: a opção certa é a saída real', async (_id, c) => {
    expect(await rodarNaMini(c.tabela!, c.consulta!, c.tabela2)).toBe(c.opcoes![c.resposta!]);
    expect(new Set(c.opcoes).size).toBe(c.opcoes!.length);
  });

  it('prever-saida com duas tabelas: a opção certa é a saída real', async () => {
    // Fixture com tabela e tabela_2 (d3-02 do spec): o helper cria as duas antes de rodar, no caso e na variante.
    const c = parseCase(`
id: x3-01
distrito: 3
ordem: 1
titulo: De quem é este cartão?
tipo: prever-saida
area: cartoes
conceitos: [inner-join]
historia: h
pergunta: O que sai?
dicas: [d1, d2, d3]
explicacao: e
tabela: { nome: cartoes_mini, colunas: [id INTEGER, cliente_id INTEGER], linhas: [[10, 1], [11, 1], [12, 3]] }
tabela_2: { nome: clientes_mini, colunas: [id INTEGER, nome VARCHAR], linhas: [[1, Ana], [2, Bia]] }
consulta: SELECT k.id, c.nome FROM cartoes_mini k JOIN clientes_mini c ON c.id = k.cliente_id ORDER BY k.id
opcoes: ["10, Ana | 11, Ana | 12, NULL", "10, Ana | 11, Ana"]
resposta: 1
variantes:
  - consulta: SELECT k.id, c.nome FROM cartoes_mini k LEFT JOIN clientes_mini c ON c.id = k.cliente_id ORDER BY k.id
    opcoes: ["10, Ana | 11, Ana | 12, NULL", "10, Ana | 11, Ana"]
    resposta: 0
`, 'x3-01.yaml');
    expect(await rodarNaMini(c.tabela!, c.consulta!, c.tabela2)).toBe(c.opcoes![c.resposta!]);
    const [v] = c.variantes;
    expect(await rodarNaMini(v.tabela!, v.consulta!, v.tabela2)).toBe(v.opcoes[v.resposta]);
  });

  const variantes = cases.filter((c) => c.tipo === 'prever-saida').flatMap((c) => c.variantes.map((v, i) => [`${c.id} variante ${i + 1}`, v] as const));
  it.each(variantes)('%s: a variante roda e produz o texto da opção certa', async (_id, v) => {
    expect(await rodarNaMini(v.tabela!, v.consulta!, v.tabela2)).toBe(v.opcoes[v.resposta]);
    expect(new Set(v.opcoes).size).toBe(v.opcoes.length);
  });

  it('variantes de logica têm opções distintas', () => {
    for (const c of cases.filter((x) => x.tipo === 'logica')) for (const v of c.variantes) expect(new Set(v.opcoes).size, c.id).toBe(v.opcoes.length);
  });

  it('as etapas de investigação rodam nas bases A e B e dão resultado estável', async () => {
    for (const c of cases) for (const [i, e] of (c.etapas ?? []).flatMap((x) => (x.tipo === 'sql' ? [x] : [])).entries()) {
      for (const db of [A, B]) expect((await db.run(e.consultaOficial)).rows.length, `${c.id} etapa ${i + 1}`).toBeGreaterThan(0);
      expect(await resultadoEstavel(e.consultaOficial, e.correcao.ordem), `${c.id} etapa ${i + 1}`).toBe(true);
    }
  });

  it('nenhuma consulta oficial usa sintaxe que portabilityNotes marca, salvo com permite_duckdb e explicação citando a diferença', () => {
    // LIMIT é só uma nota (funciona em PostgreSQL, MySQL, SQLite e DuckDB), não sintaxe exclusiva.
    for (const c of cases) {
      const consultas = [c.consultaOficial, ...consultasDasEtapas(c)].filter(Boolean) as string[];
      for (const sql of consultas) {
        const notas = portabilityNotes(sql, { ignorar: ['limit'] });
        if (c.permiteDuckdb) expect(c.explicacao, `${c.id}: explicação deve citar o DuckDB`).toMatch(/DuckDB/);
        else expect(notas, `${c.id}`).toEqual([]);
      }
    }
  });

  it.each(cases.filter((c) => c.tipo === 'montar-pecas').map((c) => [c.id, c] as [string, Case]))('%s: as peças certas formam a consulta oficial', async (_id, c) => {
    const montada = c.respostaPecas!.map((i) => c.pecas![i]).join(' ');
    const v = compareResults(await A.run(montada), await A.run(c.consultaOficial!), c.correcao);
    expect(v.problemas).toEqual([]);
  });
});

import { casesOfDistrict, placementItems } from '../src/content/index';

describe('nivelamento', () => {
  it('distrito 1 tem itens válidos com conceitos que existem nos casos', () => {
    const itens = placementItems(1);
    expect(itens.length).toBeGreaterThanOrEqual(10);
    const conceitos = new Set(casesOfDistrict(1).flatMap((c) => c.conceitos));
    for (const it of itens) {
      expect(it.resposta).toBeLessThan(it.opcoes.length);
      for (const k of it.conceitos) expect(conceitos.has(k), `${it.id}: conceito ${k}`).toBe(true);
    }
    expect(new Set(itens.map((i) => i.id)).size).toBe(itens.length);
  });
});

describe('Distrito 1', () => {
  const D1 = ['select-colunas', 'where-filtros', 'ordenacao-limite', 'null-logica', 'operadores-logicos', 'qualidade-dados'];
  it('cada conceito aparece em pelo menos 3 casos e só esses conceitos existem', () => {
    const cs = casesOfDistrict(1);
    for (const k of D1) expect(cs.filter((c) => c.conceitos.includes(k)).length, k).toBeGreaterThanOrEqual(3);
    expect([...new Set(cs.flatMap((c) => c.conceitos))].sort()).toEqual([...D1].sort());
  });
  it('tem 17 casos com a distribuição de tipos do pacote e exatamente um caso-chefe anti-decoreba', () => {
    const cs = casesOfDistrict(1);
    expect(cs).toHaveLength(17);
    const porTipo: Record<string, number> = {};
    for (const c of cs) porTipo[c.tipo] = (porTipo[c.tipo] ?? 0) + 1;
    expect(porTipo).toEqual({ investigacao: 6, 'prever-saida': 2, 'achar-erro': 2, 'dados-sujos': 2, logica: 4, 'montar-pecas': 1 });
    const chefes = cs.filter((c) => c.chefe);
    expect(chefes).toHaveLength(1);
    expect(chefes[0].id).toBe('d1-15');
    expect(chefes[0].correcao.antiDecoreba).toBe(true);
  });
  it('ordem 1..N sem repetir, com o chefe por último', () => {
    const cs = casesOfDistrict(1);
    expect(cs.map((c) => c.ordem)).toEqual(cs.map((_, i) => i + 1));
    expect(cs[cs.length - 1].chefe).toBe(true);
  });
  it('todo caso tem reflexão, e os de lógica são cronometrados (90 s) com pelo menos 2 variantes', () => {
    const cs = casesOfDistrict(1);
    for (const c of cs) expect(c.reflexao, c.id).toBeTruthy();
    const logica = cs.filter((c) => c.tipo === 'logica');
    expect(logica.map((c) => c.id).sort()).toEqual(['d1-05', 'd1-10', 'd1-16', 'd1-17']);
    for (const c of logica) {
      expect(c.tempoLimite, c.id).toBe(90);
      expect(c.variantes.length, c.id).toBeGreaterThanOrEqual(2);
    }
  });
  it('d1-05: a resposta e a de cada variante são o que o DuckDB devolve de verdade', async () => {
    const txt = (r: (string | null)[]) => r.map((v) => (v === null ? 'NULL' : v.toUpperCase())).join(', ');
    // As perguntas têm a forma "Quanto valem, nesta ordem, X, Y e Z?": a conta roda cada expressão como está escrita.
    const exprs = (p: string) => p.match(/nesta ordem, (.*)\?/)![1].split(/, | e /);
    const c = casesOfDistrict(1).find((x) => x.id === 'd1-05')!;
    const perguntas = [{ pergunta: c.pergunta, opcoes: c.opcoes!, resposta: c.resposta! }, ...c.variantes];
    expect(c.variantes.length).toBeGreaterThanOrEqual(2);
    for (const v of perguntas) {
      const e = exprs(v.pergunta);
      expect(e, v.pergunta).toHaveLength(3);
      expect(txt((await A.run(`SELECT ${e.join(', ')}`)).rows[0]), v.pergunta).toBe(v.opcoes[v.resposta]);
    }
  });
  it('d1-10: as variantes cobram operadores lógicos (contraexemplo e NOT sobre OR), conferidas no DuckDB', async () => {
    const c = casesOfDistrict(1).find((x) => x.id === 'd1-10')!;
    const [fichas, morgan] = c.variantes;
    // Fichas: a regra "toda transação internacional precisa de aviso de viagem" só cai com internacional E sem aviso.
    expect(fichas.pergunta).toContain('internacional');
    expect(fichas.opcoes[fichas.resposta]).toBe("'internacional' e 'sem aviso'");
    // NOT (a OR b): a opção certa devolve as mesmas linhas, com e sem NULL; as erradas, não.
    const base = "(VALUES ('private', 'SP'), ('private', 'RJ'), ('varejo', 'SP'), ('varejo', 'RJ'), (NULL, 'RJ'), ('varejo', NULL), (NULL, NULL)) AS t(segmento, uf)";
    const linhas = async (where: string) => JSON.stringify((await A.run(`SELECT segmento, uf FROM ${base} WHERE ${where} ORDER BY 1, 2`)).rows);
    expect(morgan.pergunta).toContain("WHERE NOT (segmento = 'private' OR uf = 'SP')");
    const alvo = await linhas("NOT (segmento = 'private' OR uf = 'SP')");
    for (const [i, op] of morgan.opcoes.entries()) expect(await linhas(op) === alvo, op).toBe(i === morgan.resposta);
  });
  it('d1-16: sem parênteses o AND vem antes do OR (resposta e 1ª variante conferidas no DuckDB)', async () => {
    const fichas = "(VALUES ('Ana', 'alta_renda', 9000), ('Beto', 'private', 15000), ('Caio', 'private', 40000), ('Dora', 'varejo', 30000)) AS t(nome, segmento, renda_mensal)";
    const nomes = async (where: string) => {
      const r = (await A.run(`SELECT nome FROM ${fichas} WHERE ${where} ORDER BY nome`)).rows.map((x) => x[0]!);
      return r.length === 1 ? `Só ${r[0]}` : `${r.slice(0, -1).join(', ')} e ${r[r.length - 1]}`;
    };
    const c = casesOfDistrict(1).find((x) => x.id === 'd1-16')!;
    expect(c.historia + c.pergunta).toContain("segmento = 'alta_renda' OR segmento = 'private' AND renda_mensal > 20000");
    expect(await nomes("segmento = 'alta_renda' OR segmento = 'private' AND renda_mensal > 20000")).toBe(c.opcoes![c.resposta!]);
    const v = c.variantes[0];
    expect(v.pergunta).toContain("(segmento = 'alta_renda' OR segmento = 'private') AND renda_mensal > 20000");
    expect(await nomes("(segmento = 'alta_renda' OR segmento = 'private') AND renda_mensal > 20000")).toBe(v.opcoes[v.resposta]);
  });
  it('d1-17: <> não deixa passar NULL (resposta e variantes conferidas no DuckDB)', async () => {
    const fichas = "(VALUES ('SP'), ('RJ'), (NULL), ('MG'), (NULL)) AS t(uf)";
    const conta = async (where: string) => (await A.run(`SELECT count(*) FROM ${fichas} WHERE ${where}`)).rows[0][0];
    const c = casesOfDistrict(1).find((x) => x.id === 'd1-17')!;
    expect(c.historia + c.pergunta).toContain("WHERE uf <> 'SP'");
    expect(await conta("uf <> 'SP'")).toBe(c.opcoes![c.resposta!]);
    const v = c.variantes[0];
    expect(v.pergunta).toContain("WHERE NOT (uf = 'SP')");
    expect(await conta("NOT (uf = 'SP')")).toBe(v.opcoes[v.resposta]);
    const v2 = c.variantes[1];
    expect(v2.pergunta).toContain("WHERE uf <> 'SP' OR uf IS NULL");
    expect(await conta("uf <> 'SP' OR uf IS NULL")).toBe(v2.opcoes[v2.resposta]);
  });
});

describe('Distrito 2', () => {
  const D2 = ['agregacao', 'contagem-distinta', 'group-by', 'having', 'case-when', 'media-de-medias'];
  const cs = () => casesOfDistrict(2);
  it('cada conceito em ≥ 3 casos e só os 6 do spec', () => {
    for (const k of D2) expect(cs().filter((c) => c.conceitos.includes(k)).length, k).toBeGreaterThanOrEqual(3);
    expect([...new Set(cs().flatMap((c) => c.conceitos))].sort()).toEqual([...D2].sort());
  });
  it('18 casos com a distribuição do spec e um chefe anti-decoreba (d2-18)', () => {
    expect(cs()).toHaveLength(18);
    const porTipo: Record<string, number> = {};
    for (const c of cs()) porTipo[c.tipo] = (porTipo[c.tipo] ?? 0) + 1;
    expect(porTipo).toEqual({ investigacao: 8, 'prever-saida': 2, 'achar-erro': 2, 'dados-sujos': 2, logica: 3, 'montar-pecas': 1 });
    const chefes = cs().filter((c) => c.chefe);
    expect(chefes.map((c) => c.id)).toEqual(['d2-18']);
    expect(chefes[0].correcao.antiDecoreba).toBe(true);
  });
  it('ordem 1..18 com o chefe por último', () => {
    expect(cs().map((c) => c.ordem)).toEqual(cs().map((_, i) => i + 1));
    expect(cs()[cs().length - 1].id).toBe('d2-18');
  });
  it('todo caso tem reflexão e área; lógica com 90 s e ≥ 2 variantes', () => {
    for (const c of cs()) {
      expect(c.reflexao, c.id).toBeTruthy();
      expect(c.area, c.id).toBeTruthy();
    }
    const logica = cs().filter((c) => c.tipo === 'logica');
    expect(logica.length).toBe(3);
    for (const c of logica) {
      expect(c.tempoLimite, c.id).toBe(90);
      expect(c.variantes.length, c.id).toBeGreaterThanOrEqual(2);
    }
  });
  it('nenhuma consulta oficial do D2 cita duas tabelas', () => {
    for (const c of cs()) {
      const consultas = [c.consultaOficial, ...consultasDasEtapas(c)].filter(Boolean) as string[];
      for (const sql of consultas) {
        expect(sql, `${c.id}: JOIN`).not.toMatch(/\bJOIN\b/i);
        expect(sql.match(/\bFROM\b/gi) ?? [], `${c.id}: um FROM só`).toHaveLength(1);
        expect(sql.match(/\bSELECT\b/gi) ?? [], `${c.id}: sem subconsulta`).toHaveLength(1);
        expect(sql, `${c.id}: sem CTE`).not.toMatch(/^\s*WITH\b/i);
        expect(sql, `${c.id}: FROM com uma tabela`).toMatch(/\bFROM\s+\w+(\s+(AS\s+)?\w+)?\s*(\n|$|WHERE|GROUP|ORDER)/i);
        expect(sql, `${c.id}: sem vírgula depois da tabela`).not.toMatch(/\bFROM\s+\w+(\s+(AS\s+)?\w+)?\s*,/i);
      }
    }
  });
});

describe('Distrito 3', () => {
  const D3 = ['chaves', 'inner-join', 'cardinalidade', 'left-join', 'anti-join', 'self-join'];
  const cs = () => casesOfDistrict(3);
  /** Consultas oficiais do caso e das etapas. */
  const oficiais = (c: Case) => [c.consultaOficial, ...consultasDasEtapas(c)].filter(Boolean) as string[];
  it('cada conceito em ≥ 3 casos e só os 6 do spec', () => {
    for (const k of D3) expect(cs().filter((c) => c.conceitos.includes(k)).length, k).toBeGreaterThanOrEqual(3);
    expect([...new Set(cs().flatMap((c) => c.conceitos))].sort()).toEqual([...D3].sort());
  });
  it('18 casos com a distribuição do spec e um chefe anti-decoreba (d3-18)', () => {
    expect(cs()).toHaveLength(18);
    const porTipo: Record<string, number> = {};
    for (const c of cs()) porTipo[c.tipo] = (porTipo[c.tipo] ?? 0) + 1;
    expect(porTipo).toEqual({ investigacao: 8, 'prever-saida': 2, 'achar-erro': 3, 'dados-sujos': 2, logica: 2, 'montar-pecas': 1 });
    const chefes = cs().filter((c) => c.chefe);
    expect(chefes.map((c) => c.id)).toEqual(['d3-18']);
    expect(chefes[0].correcao.antiDecoreba).toBe(true);
  });
  it('ordem 1..18 com o chefe por último', () => {
    expect(cs().map((c) => c.ordem)).toEqual(cs().map((_, i) => i + 1));
    expect(cs()[cs().length - 1].id).toBe('d3-18');
  });
  it('todo caso tem reflexão e área; lógica com 90 s e ≥ 2 variantes; prever-saida com tabela_2', () => {
    for (const c of cs()) {
      expect(c.reflexao, c.id).toBeTruthy();
      expect(c.area, c.id).toBeTruthy();
    }
    const logica = cs().filter((c) => c.tipo === 'logica');
    expect(logica.length).toBe(2);
    for (const c of logica) {
      expect(c.tempoLimite, c.id).toBe(90);
      expect(c.variantes.length, c.id).toBeGreaterThanOrEqual(2);
    }
    const prever = cs().filter((c) => c.tipo === 'prever-saida');
    expect(prever.map((c) => c.id)).toEqual(['d3-02', 'd3-05']);
    for (const c of prever) {
      expect(c.tabela2?.nome, c.id).toMatch(/_mini$/);
      expect(c.variantes.length, c.id).toBeGreaterThanOrEqual(2);
    }
  });
  it('consultas oficiais do D3: JOIN explícito com ON, sem vírgula no FROM, USING, NATURAL, RIGHT, FULL, SELECT *, subconsulta ou CTE', () => {
    let comJoin = 0;
    for (const c of cs()) {
      for (const sql of oficiais(c)) {
        const partes = sql.split(/\bJOIN\b/i);
        if (partes.length > 1) comJoin++;
        // Cada JOIN tem o seu ON antes do próximo JOIN (ou do fim).
        for (const p of partes.slice(1)) expect(p, `${c.id}: JOIN sem ON`).toMatch(/\bON\b/i);
        expect(sql, `${c.id}: vírgula no FROM`).not.toMatch(/\b(FROM|JOIN)\s+\w+(\s+(AS\s+)?(?!ON\b|WHERE\b|GROUP\b|ORDER\b|LEFT\b|INNER\b|JOIN\b)\w+)?\s*,/i);
        expect(sql, `${c.id}: USING/NATURAL/RIGHT/FULL/SEMI/ANTI/ASOF/POSITIONAL`).not.toMatch(/\bUSING\b|\bNATURAL\b|\bRIGHT\s+(OUTER\s+)?JOIN\b|\bFULL\b|\b(SEMI|ANTI|ASOF|POSITIONAL)\s+JOIN\b/i);
        expect(sql, `${c.id}: SELECT *`).not.toMatch(/\bSELECT\s+(DISTINCT\s+)?\*/i);
        expect(sql.match(/\bSELECT\b/gi) ?? [], `${c.id}: sem subconsulta`).toHaveLength(1);
        expect(sql, `${c.id}: sem CTE`).not.toMatch(/^\s*WITH\b/i);
        expect(portabilityNotes(sql), `${c.id}: portável`).toEqual([]);
      }
    }
    expect(comJoin).toBeGreaterThanOrEqual(14);
  });
  it('só o d3-12 tem subconsulta, e só na consulta_errada', () => {
    const comSub: string[] = [];
    for (const c of cs()) {
      const todas: [string, string | undefined][] = [
        ['consulta_oficial', c.consultaOficial], ['consulta_errada', c.consultaErrada], ['consulta', c.consulta],
        ...consultasDasEtapas(c).map((q, i): [string, string] => [`etapa ${i + 1}`, q]),
        ...c.variantes.map((v, i): [string, string | undefined] => [`variante ${i + 1}`, v.consulta]),
      ];
      for (const [onde, sql] of todas) if (sql && (sql.match(/\bSELECT\b/gi) ?? []).length > 1) comSub.push(`${c.id} ${onde}`);
    }
    expect(comSub).toEqual(['d3-12 consulta_errada']);
    expect(casesOfDistrict(3).find((c) => c.id === 'd3-12')!.consultaErrada).toMatch(/NOT IN \(SELECT/i);
  });
  it('d3-15 tem 2 etapas', () => {
    const d315 = cs().find((c) => c.id === 'd3-15')!;
    expect(d315.tipo).toBe('investigacao');
    expect(d315.etapas).toHaveLength(2);
    for (const q of consultasDasEtapas(d315)) expect(q).toMatch(/\bLEFT JOIN\b[\s\S]*\bIS NULL\b/i);
    expect(cs().filter((c) => (c.etapas ?? []).length > 0).map((c) => c.id)).toEqual(['d3-15']);
  });
});

describe('missões fora dos distritos', () => {
  it('nenhum caso dos distritos é missão nem tem etapa de escolha (d2-14 e d3-15 só com etapas SQL)', () => {
    for (const c of cases) {
      expect(c.missao, c.id).toBeUndefined();
      expect(c.id, c.id).not.toMatch(/^m-/);
      for (const e of c.etapas ?? []) expect(e.tipo, c.id).toBe('sql');
    }
    expect(cases.filter((c) => (c.etapas ?? []).length > 0).map((c) => c.id).sort()).toEqual(['d2-14', 'd3-15']);
  });
});

describe('Distrito 1: números citados nas histórias e explicações (base de treino, semente 1)', () => {
  const caso = (id: string) => cases.find((c) => c.id === id)!;
  const oficial = async (id: string) => (await A.run(caso(id).consultaOficial!)).rows;
  const um = async (sql: string) => (await A.run(sql)).rows[0][0];

  it('d1-01: 19 clientes private', async () => {
    expect(await oficial('d1-01')).toHaveLength(19);
  });
  it('d1-02: Bruno Almeida (ids 32 e 296, 38850.17) em 8º e 9º', async () => {
    const r = await oficial('d1-02');
    expect(r).toHaveLength(10);
    expect(r[7]).toEqual(['32', 'Bruno Almeida', '38850.17']);
    expect(r[8]).toEqual(['296', 'Bruno Almeida', '38850.17']);
  });
  it('d1-04: 51 clientes; 31 sem telefone, 25 sem e-mail, 5 sem nenhum', async () => {
    expect(await oficial('d1-04')).toHaveLength(51);
    expect(await um('SELECT count(*) FROM clientes WHERE telefone IS NULL')).toBe('31');
    expect(await um('SELECT count(*) FROM clientes WHERE email IS NULL')).toBe('25');
    expect(await um('SELECT count(*) FROM clientes WHERE telefone IS NULL AND email IS NULL')).toBe('5');
  });
  it('d1-06: a consulta errada manda para 205 e a certa para 37', async () => {
    expect((await A.run(caso('d1-06').consultaErrada!)).rows).toHaveLength(205);
    expect(await oficial('d1-06')).toHaveLength(37);
  });
  it('d1-07: 7 cadastros = 4 com renda negativa + 3 nascidos depois de 2030', async () => {
    expect(await oficial('d1-07')).toHaveLength(7);
    expect(await um('SELECT count(*) FROM clientes WHERE renda_mensal < 0')).toBe('4');
    expect(await um("SELECT count(*) FROM clientes WHERE data_nascimento > DATE '2025-01-01'")).toBe('3');
    expect(await um("SELECT count(*) FROM clientes WHERE data_nascimento > DATE '2030-12-31'")).toBe('3');
    expect(await um("SELECT count(*) FROM clientes WHERE renda_mensal < 0 AND data_nascimento > DATE '2025-01-01'")).toBe('0');
    // "A base foi extraída em 01/01/2025": fora os nascimentos impossíveis, nenhuma data passa disso.
    expect(await um("SELECT count(*) FROM transacoes WHERE data_transacao >= DATE '2025-01-01'")).toBe('0');
    expect(await um("SELECT count(*) FROM contas WHERE data_abertura >= DATE '2025-01-01'")).toBe('0');
  });
  it('d1-08: a maior é a conta 358, com 78998.53', async () => {
    const r = await oficial('d1-08');
    expect([r[0][0], r[0][2]]).toEqual(['358', '78998.53']);
  });
  it('d1-11: 5 segmentos escritos errado', async () => {
    const r = await oficial('d1-11');
    expect(r.map((x) => x[2]).sort()).toEqual(['Alta_Renda', 'VAREJO', 'Varejo', 'alta renda', 'privado'].sort());
  });
  it('d1-12: 25 clientes sem e-mail (e a consulta errada não traz ninguém)', async () => {
    expect(await oficial('d1-12')).toHaveLength(25);
    expect((await A.run(caso('d1-12').consultaErrada!)).rows).toHaveLength(0);
  });
  it('d1-14: 40 transações', async () => {
    expect(await oficial('d1-14')).toHaveLength(40);
  });
});

describe('anti-decoreba', () => {
  /**
   * Cópia "decorada" da base A. Sem GROUP BY, quem decora troca as regras do WHERE pelos ids que achou.
   * Com GROUP BY isso não roda (a chave do grupo não é `id`, e o SELECT tem agregações), então a cópia é a
   * resposta da base A escrita à mão: um VALUES com as mesmas linhas, na mesma ordem. Com JOIN também (o `id` sem
   * apelido seria ambíguo e a primeira coluna nem sempre é o id da tabela filtrada).
   */
  function copiaDecorada(c: Case, a: { columns: string[]; rows: (string | null)[][] }): string {
    if (!/\b(GROUP\s+BY|JOIN)\b/i.test(c.consultaOficial!)) {
      const ids = a.rows.map((r) => r[0]).join(', ');
      return c.consultaOficial!.replace(/WHERE[\s\S]*?(ORDER BY)/, `WHERE id IN (${ids})\n$1`);
    }
    const lit = (v: string | null) => (v === null ? 'NULL' : `'${v.replace(/'/g, "''")}'`);
    const cols = a.columns.map((n) => `"${n.replace(/"/g, '""')}"`);
    const linhas = a.rows.map((r, i) => `(${[String(i), ...r.map(lit)].join(', ')})`).join(', ');
    return `SELECT ${cols.join(', ')} FROM (VALUES ${linhas}) AS t(_n, ${cols.join(', ')}) ORDER BY CAST(_n AS INTEGER)`;
  }
  it('cópia decorada de consulta com JOIN e sem GROUP BY roda na base A', async () => {
    const consultaOficial = "SELECT c.id, c.nome, k.id\nFROM clientes c\nJOIN cartoes k ON k.cliente_id = c.id\nWHERE k.status = 'bloqueado'\nORDER BY c.id, k.id";
    const c = { consultaOficial, correcao: { ordem: true, tolerancia: 0, nomesColunas: false, antiDecoreba: true } } as unknown as Case;
    const a = await A.run(consultaOficial);
    expect(a.rows.length).toBeGreaterThan(0);
    const chumbada = copiaDecorada(c, a);
    expect(chumbada).toMatch(/VALUES/);
    expect(compareResults(await A.run(chumbada), a, c.correcao).ok).toBe(true);
  });
  it.each(cases.filter((c) => c.correcao.antiDecoreba).map((c) => [c.id, c] as [string, Case]))('%s: consulta com ids chumbados passa em A e falha em B', async (_id, c) => {
    const a = await A.run(c.consultaOficial!);
    expect(a.rows.length).toBeGreaterThan(0);
    const chumbada = copiaDecorada(c, a);
    expect(chumbada).not.toBe(c.consultaOficial);
    expect(compareResults(await A.run(chumbada), a, c.correcao).ok).toBe(true);
    expect(compareResults(await B.run(chumbada), await B.run(c.consultaOficial!), c.correcao).ok).toBe(false);
  });
});

import { fillGap, type ConceptCard } from '../src/content/concepts';
import { allConceptCards, conceptCard } from '../src/content/index';
import { auroraSchema } from '../src/data/schema';
import { consultasDasEtapas } from '../src/ui/etapas';

describe('cartões de conceito', () => {
  const cards = allConceptCards();
  it('cada conceito citado nos casos do Distrito 1 tem cartão, e os ids dos cartões são únicos', () => {
    for (const k of new Set(casesOfDistrict(1).flatMap((c) => c.conceitos))) expect(conceptCard(k), `cartão de ${k}`).toBeDefined();
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
  });

  it('nomes de mini-tabelas terminam em _mini (cartões, casos e variantes) e nenhuma colide com o Banco Aurora', () => {
    const aurora = new Set(auroraSchema().map((t) => t.name));
    const nomes = [
      ...cards.flatMap((c) => [c.exemploResolvido.tabelaMini.nome, c.exemploResolvido.tabelaMini2?.nome].map((n) => [c.id, n] as const)),
      ...cases.flatMap((c) => [c.tabela?.nome, c.tabela2?.nome, ...c.variantes.flatMap((v) => [v.tabela?.nome, v.tabela2?.nome])].map((n) => [c.id, n] as const)),
    ].filter((x): x is readonly [string, string] => !!x[1]);
    expect(nomes.length).toBeGreaterThan(cards.length);
    for (const [dono, n] of nomes) {
      expect(n, dono).toMatch(/_mini$/);
      expect(aurora.has(n), n).toBe(false);
    }
  });

  it.each(cards.map((c) => [c.id, c] as [string, ConceptCard]))('%s: o exemplo resolvido roda na tabela_mini e produz o resultado', async (_id, c) => {
    expect(await rodarNaMini(c.exemploResolvido.tabelaMini, c.exemploResolvido.consulta, c.exemploResolvido.tabelaMini2)).toBe(c.exemploResolvido.resultado);
  });

  it.each(cards.map((c) => [c.id, c] as [string, ConceptCard]))('%s: a opção certa da lacuna produz o mesmo resultado, e as erradas não', async (_id, c) => {
    const { tabelaMini: t, tabelaMini2: t2 } = c.exemploResolvido;
    expect(await rodarNaMini(t, fillGap(c, c.exemploLacuna.resposta), t2)).toBe(c.exemploResolvido.resultado);
    expect(new Set(c.exemploLacuna.opcoes).size).toBe(c.exemploLacuna.opcoes.length);
    for (let i = 0; i < c.exemploLacuna.opcoes.length; i++) {
      if (i === c.exemploLacuna.resposta) continue;
      const saida = await rodarNaMini(t, fillGap(c, i), t2).catch(() => 'erro');
      expect(saida, `opção ${i}: ${c.exemploLacuna.opcoes[i]}`).not.toBe(c.exemploResolvido.resultado);
    }
  });
});

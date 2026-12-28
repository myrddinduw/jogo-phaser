// Trilha expressa de entrevista (content/expressa, ids x-NN): formato, regras de SQL próprias (CTE e subconsulta
// permitidas, só aqui), consultas nas sementes 1 e 2, estabilidade, anti-decoreba, texto, progresso e telas.
// Os números de cada história ficam nos lotes (tests/expressa-lote1.test.ts e tests/expressa-lote2.test.ts).
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { allCases, allConceptCards, allExpressa, allMissoes, caseById, conceptCard, expressaById } from '../src/content/index';
import { ehIdDaExpressa, parseExpressa } from '../src/content/expressa';
import { parseConcepts } from '../src/content/concepts';
import type { Case } from '../src/content/schema';
import { compareResults, LINHAS_SEM_DIFF, MAX_AMOSTRA_DIFF } from '../src/engine/compare';
import { casoDaEtapa } from '../src/ui/etapas';
import { portabilityNotes } from '../src/engine/portability';
import { checkUserSql } from '../src/engine/guard';
import { emptyProgress, masteredConcepts, migrarRevisoes, recordResult, isDistrictUnlocked } from '../src/progress/model';
import { parseRoute, routeToHash } from '../src/app/router';
import { tituloDaTela } from '../src/app/tituloTela';
import { pedidoDaRota } from '../src/os/ponteDeRotas';
import { cabecalhoDaExpressa, listaDoCaso, resumoDaExpressa } from '../src/ui/expressa/telaDaExpressa';
import { copiaDecorada } from './node/decoreba';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner, Aembaralhada: NodeRunner;
beforeAll(async () => {
  [A, B, Aembaralhada] = await Promise.all([createNodeRunner(1), createNodeRunner(2), createNodeRunner(1, { embaralhar: 7 })]);
}, 60000);

const PASTA = resolve(dirname(fileURLToPath(import.meta.url)), '../content/expressa');
const casos = allExpressa();
const agora = new Date('2027-01-10T12:00:00Z');

/** Consultas oficiais de um caso com a correção de cada uma: a do caso, ou a de cada etapa de SQL. */
function consultasDoCaso(c: Case): { sql: string; correcao: Case['correcao'] }[] {
  if (!c.etapas) return c.consultaOficial ? [{ sql: c.consultaOficial, correcao: c.correcao }] : [];
  return c.etapas.flatMap((e) => (e.tipo === 'sql' ? [{ sql: e.consultaOficial, correcao: { ...e.correcao, antiDecoreba: c.correcao.antiDecoreba } }] : []));
}
/** [id, consulta, correção] de cada consulta oficial (a do caso, ou a de cada etapa). */
const consultas: [string, string, Case['correcao']][] = casos.flatMap((c) =>
  consultasDoCaso(c).map((q, i): [string, string, Case['correcao']] => [`${c.id}${c.etapas ? ` etapa ${i + 1}` : ''}`, q.sql, q.correcao]));

const textos = (c: Case): string[] => [
  c.titulo, c.historia, c.pergunta, c.explicacao, c.reflexao ?? '', ...c.pistas, ...c.dicas,
  ...(c.etapas ?? []).flatMap((e) => [e.titulo ?? '', e.pergunta]),
];

/** Funções de janela, CTE e datas que a trilha cobre, com a regra que acha cada uma na consulta oficial. */
const TEMAS: Record<string, RegExp> = {
  'row-number': /\bROW_NUMBER\s*\(\s*\)\s*OVER\b/i,
  'rank-dense-rank': /\bDENSE_RANK\s*\(\s*\)\s*OVER\b/i,
  'lag-lead': /\bLAG\s*\(/i,
  'soma-acumulada': /\bSUM\s*\([^)]*\)\s*OVER\s*\(\s*ORDER BY\b/i,
  'media-movel': /\bROWS\s+BETWEEN\s+\d+\s+PRECEDING\s+AND\s+CURRENT\s+ROW\b/i,
  cte: /^\s*WITH\b/i,
  'datas-por-mes': /\bEXTRACT\s*\(\s*(YEAR|MONTH)\b/i,
  'top-n-por-grupo': /\bPARTITION BY\b[\s\S]*\bWHERE\s+\w+\s*<=\s*\d+/i,
};

describe('trilha expressa: formato', () => {
  it('são 8 casos x-01 a x-08, um arquivo NN-titulo.yaml cada, em ordem', () => {
    const arquivos = readdirSync(PASTA).filter((f) => f.endsWith('.yaml')).sort();
    expect(casos.map((c) => c.id)).toEqual(['x-01', 'x-02', 'x-03', 'x-04', 'x-05', 'x-06', 'x-07', 'x-08']);
    expect(arquivos).toHaveLength(8);
    casos.forEach((c, k) => {
      expect(c.ordem, c.id).toBe(k + 1);
      expect(arquivos[k], c.id).toMatch(new RegExp(`^0${k + 1}-[a-z0-9-]+\\.yaml$`));
      expect(c.distrito, c.id).toBe(0);
      expect(c.missao, c.id).toBeUndefined();
      expect(c.dicas, c.id).toHaveLength(3);
      expect(c.explicacao.length, `${c.id}: a explicação ensina`).toBeGreaterThan(250);
      expect(c.reflexao, `${c.id}: reflexão`).toBeTruthy();
    });
  });
  it('fora de allCases() e das missões: não abre andar nem fura o desbloqueio', () => {
    const ids = new Set(casos.map((c) => c.id));
    expect(allCases().some((c) => ids.has(c.id))).toBe(false);
    expect(allMissoes().some((c) => ids.has(c.id))).toBe(false);
    expect(caseById('x-01')).toBeUndefined();
    expect(expressaById('x-01')?.titulo).toBe(casos[0].titulo);
    expect(expressaById('d1-01')).toBeUndefined();
    // Resolver a trilha inteira não abre o Distrito 2 de quem está no começo.
    let p = emptyProgress();
    for (const c of casos) p = recordResult(p, c.id, { correct: true, hintsUsed: 0, errosTolerados: 2 }, new Date('2027-01-10T12:00:00Z'));
    expect(isDistrictUnlocked(2, p, allCases())).toBe(false);
    expect(masteredConcepts(p, allCases()).size).toBe(0);
  });
  it('os conceitos contam domínio quando os casos entram na conta (D5–D6 no futuro)', () => {
    let p = emptyProgress();
    for (const c of casos) p = recordResult(p, c.id, { correct: true, hintsUsed: 0, errosTolerados: 2 }, agora);
    // Mesma regra dos distritos (ACERTOS_PARA_DOMINAR = 3 casos limpos): a cte, em 6 casos, fica dominada; o
    // row-number, em 2, fica a 1 caso do domínio — o resto vem dos casos do D6 quando ele existir.
    const dominados = masteredConcepts(p, [...allCases(), ...casos]);
    expect(dominados.has('cte')).toBe(true);
    expect(dominados.has('row-number')).toBe(false);
  });
  it('todo caso é SQL (investigacao), com área, anti-decoreba e conceitos com cartão', () => {
    for (const c of casos) {
      expect(c.tipo, c.id).toBe('investigacao');
      expect(c.correcao.antiDecoreba, c.id).toBe(true);
      expect(c.conceitos.length, c.id).toBeGreaterThan(0);
      for (const k of c.conceitos) expect(conceptCard(k), `${c.id}: cartão de ${k}`).toBeDefined();
    }
  });
  it('cobre o que mais cai em teste técnico, cada tema na consulta oficial de um caso que o cita', () => {
    for (const [tema, re] of Object.entries(TEMAS)) {
      const comTema = casos.filter((c) => c.conceitos.includes(tema));
      expect(comTema.length, tema).toBeGreaterThan(0);
      for (const c of comTema) expect(consultasDoCaso(c).some((q) => re.test(q.sql)), `${c.id}: ${tema}`).toBe(true);
    }
  });
  it('parseExpressa recusa id fora de x-NN, distrito diferente de 0 e falta de área', () => {
    const base = 'id: x-09\ndistrito: 0\nordem: 9\ntitulo: T\ntipo: investigacao\nconceitos: [cte]\narea: cartoes\nhistoria: H\npergunta: P\n'
      + 'dicas: [a, b, c]\nexplicacao: E\nconsulta_oficial: SELECT 1\n';
    expect(parseExpressa(base, 'x.yaml').id).toBe('x-09');
    expect(() => parseExpressa(base.replace('x-09', 'd5-01'), 'x.yaml')).toThrow(/x-NN/);
    expect(() => parseExpressa(base.replace('distrito: 0', 'distrito: 5'), 'x.yaml')).toThrow(/distrito: 0/);
    expect(() => parseExpressa(base.replace('area: cartoes\n', ''), 'x.yaml')).toThrow(/area/);
    expect(() => parseExpressa(base + 'remetente: A\nambiente: portal\nchamado: CH-0001\n', 'x.yaml')).toThrow(/missão/);
    expect(ehIdDaExpressa('x-01')).toBe(true);
    expect(ehIdDaExpressa('m-01')).toBe(false);
    expect(ehIdDaExpressa('x-1')).toBe(false);
  });
});

describe('trilha expressa: cartões de conceito (content/conceitos/expressa.yaml)', () => {
  const ids = ['row-number', 'rank-dense-rank', 'lag-lead', 'soma-acumulada', 'media-movel', 'cte', 'datas-por-mes', 'top-n-por-grupo'];
  it('existem os 8 cartões, cada um no andar em que o conceito vai morar', () => {
    for (const k of ids) expect(conceptCard(k), k).toBeDefined();
    expect(conceptCard('datas-por-mes')!.distrito).toBe(4);
    expect(conceptCard('cte')!.distrito).toBe(5);
    for (const k of ['row-number', 'rank-dense-rank', 'lag-lead', 'soma-acumulada', 'media-movel', 'top-n-por-grupo']) expect(conceptCard(k)!.distrito, k).toBe(6);
  });
  it('um cartão pode trazer o próprio "distrito" (padrão: o do arquivo)', () => {
    const yaml = 'distrito: 6\ncartoes:\n' + ['a', 'b'].map((id, i) => `  - id: ${id}\n${i === 0 ? '    distrito: 5\n' : ''}    titulo: T\n    resumo: R.\n`
      + '    exemplo_resolvido:\n      consulta: SELECT 1\n      tabela_mini: { nome: t_mini, colunas: [a INTEGER], linhas: [[1]] }\n      resultado: "1"\n      comentario: C.\n'
      + '    exemplo_lacuna:\n      consulta_com_lacuna: SELECT ___\n      opcoes: ["1", "2"]\n      resposta: 0\n    armadilha: A.\n').join('');
    const [a, b] = parseConcepts(yaml, 'k.yaml');
    expect([a.distrito, b.distrito]).toEqual([5, 6]);
    expect(() => parseConcepts(yaml.replace('distrito: 5', 'distrito: "5"'), 'k.yaml')).toThrow(/distrito/);
  });
  it('os cartões da trilha mostram CTE e janela (permitidos só aqui) e rodam como os outros', () => {
    const cartoes = allConceptCards().filter((k) => ids.includes(k.id));
    expect(cartoes).toHaveLength(8);
    expect(cartoes.some((k) => /\bOVER\s*\(/i.test(k.exemploResolvido.consulta))).toBe(true);
    expect(cartoes.some((k) => /^\s*WITH\b/i.test(k.exemploResolvido.consulta))).toBe(true);
  });
});

describe('trilha expressa: SQL', () => {
  it('há uma consulta por caso e duas no de 2 etapas', () => expect(consultas.length).toBe(9));
  it.each(consultas)('%s roda nas sementes 1 e 2 com linhas e passa na guarda', async (_id, sql) => {
    expect(checkUserSql(sql).ok).toBe(true);
    for (const db of [A, B]) expect((await db.run(sql)).rows.length).toBeGreaterThan(0);
  });
  it.each(consultas)('%s: resultado estável com outra ordem física (ORDER BY com desempate)', async (_id, sql, correcao) => {
    const x = (await A.run(sql)).rows.map((r) => JSON.stringify(r));
    const y = (await Aembaralhada.run(sql)).rows.map((r) => JSON.stringify(r));
    if (!correcao.ordem) { x.sort(); y.sort(); }
    expect(y).toEqual(x);
  });
  it.each(consultas)('%s: cópia decorada passa na A e falha na B', async (_id, sql, correcao) => {
    const a = await A.run(sql);
    const chumbada = copiaDecorada(sql, a);
    expect(chumbada).not.toBe(sql);
    expect(compareResults(await A.run(chumbada), a, correcao).ok).toBe(true);
    expect(compareResults(await B.run(chumbada), await B.run(sql), correcao).ok).toBe(false);
  });
  it.each(consultas)('%s: regras da trilha (CTE e subconsulta valem; o resto como nos distritos)', (_id, sql) => {
    // Só nestes ids: WITH, subconsulta e funções de janela. Continuam proibidos SELECT *, vírgula no FROM, USING,
    // NATURAL, RIGHT, FULL, SEMI/ANTI, ASOF, POSITIONAL, QUALIFY e LIMIT (top N por grupo é com ROW_NUMBER).
    const proibido = /\b(using|natural|right|full|semi|anti|asof|positional|cross|qualify|limit)\b|select\s+\*|\bfrom\s+\w+\s+\w+\s*,/i;
    expect(sql.match(proibido)?.[0] ?? '').toBe('');
    const joins = sql.match(/\bjoin\b/gi)?.length ?? 0;
    expect(sql.match(/\bjoin\s+\w+\s+\w+\s+on\b/gi)?.length ?? 0).toBe(joins);
    expect(portabilityNotes(sql)).toEqual([]);
  });
  it('sem_diff onde duas amostras do erro dariam a resposta toda (como em tests/semDiff.test.ts)', async () => {
    const marcados: string[] = [];
    for (const c of casos) {
      const vistas = c.etapas ? c.etapas.map((_, i) => [`${c.id} etapa ${i + 1}`, casoDaEtapa(c, i)] as const) : [[c.id, c] as const];
      for (const [nome, v] of vistas) {
        const n = (await A.run(v.consultaOficial!)).rows.length;
        if (v.semDiff) marcados.push(nome);
        if (n > LINHAS_SEM_DIFF && n <= 2 * MAX_AMOSTRA_DIFF) expect(v.semDiff, `${nome} tem ${n} linhas e precisa de sem_diff`).toBe(true);
      }
    }
    expect(marcados).toEqual(['x-01']);
  });
  it('as regras dos distritos e das missões continuam proibindo CTE fora da trilha', () => {
    for (const c of [...allCases(), ...allMissoes()]) {
      for (const q of [...consultasDoCaso(c), ...(c.consultaErrada ? [{ sql: c.consultaErrada }] : [])]) expect(q.sql, c.id).not.toMatch(/^\s*WITH\b|\bOVER\s*\(/i);
    }
  });
  it('a cópia decorada de uma consulta com WITH vira VALUES (o WHERE da CTE não é o da pergunta)', () => {
    const sql = "WITH t AS (SELECT id FROM clientes WHERE uf = 'SP') SELECT id FROM t WHERE id > 1 ORDER BY id";
    expect(copiaDecorada(sql, { columns: ['id'], rows: [['2'], ['3']] })).toMatch(/^SELECT "id" FROM \(VALUES/);
    expect(copiaDecorada('SELECT id FROM clientes WHERE uf = 1 ORDER BY id', { columns: ['id'], rows: [['2']] })).toContain('WHERE id IN (2)');
  });
});

describe('trilha expressa: texto', () => {
  it('nenhum texto cita norma, artigo ou prazo', () => {
    const norma = /\b(art\.|artigo|resolu[çc][ãa]o|circular|lei n)/i;
    for (const c of casos) for (const t of textos(c)) expect(t.match(norma)?.[0] ?? '', c.id).toBe('');
  });
  it('texto sem flexão de gênero', () => {
    const flexao = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad)[ao]s?\b|\w\(a\)|\bcandidat[ao]s?\b|\bo analista\b|\ba analista\b/i;
    for (const c of casos) expect(textos(c).join('\n').match(flexao)?.[0] ?? '', c.id).toBe('');
  });
  it('dialeto (Oracle, SQL Server, PostgreSQL) comentado só nos casos em que a sintaxe muda', () => {
    const comDialeto = casos.filter((c) => /\b(Oracle|SQL Server|PostgreSQL)\b/.test(c.explicacao)).map((c) => c.id);
    expect(comDialeto).toEqual(['x-01', 'x-06', 'x-07', 'x-08']);
  });
  it('as tabelas citadas existem e nenhuma é de camada (só o banco de treinamento)', () => {
    for (const [id, sql] of consultas) expect(sql.match(/\b(?:bruta|tratada|analitica|controle)_\w+/)?.[0] ?? '', id).toBe('');
  });
});

describe('trilha expressa: progresso', () => {
  it('resolver grava registro e estrelas, mas não entra na revisão espaçada (nem pela migração)', () => {
    let p = recordResult(emptyProgress(), 'x-01', { correct: false, hintsUsed: 0, confianca: 2, errosTolerados: 2 }, agora);
    expect(p.reviews['x-01']).toBeUndefined();
    p = recordResult(p, 'x-01', { correct: true, hintsUsed: 1, errosTolerados: 2 }, agora);
    expect(p.records['x-01'].solved).toBe(true);
    expect(p.reviews['x-01']).toBeUndefined();
    expect(migrarRevisoes(p, agora)).toBe(p);
    // Caso de distrito continua entrando.
    expect(recordResult(p, 'd1-01', { correct: true, hintsUsed: 0, errosTolerados: 2 }, agora).reviews['d1-01']).toBeDefined();
  });
});

describe('trilha expressa: rota e telas', () => {
  it('#/expressa ida e volta, com título; o caso abre em #/caso/x-NN', () => {
    expect(parseRoute('#/expressa')).toEqual({ name: 'expressa' });
    expect(routeToHash({ name: 'expressa' })).toBe('#/expressa');
    expect(parseRoute('#/expressa/x')).toEqual({ name: 'inicio' });
    expect(tituloDaTela({ name: 'expressa' })).toBe('Trilha expressa de entrevista');
    expect(parseRoute('#/caso/x-03')).toEqual({ name: 'caso', id: 'x-03' });
    // No AuroraOS a trilha não tem janela: o link não abre nada (o caso abre no Correio, como os outros).
    expect(pedidoDaRota({ name: 'expressa' })).toBeNull();
  });
  it('resumo: em ordem, com estrelas; no celular tudo fica "📌 para o computador"', () => {
    const p = recordResult(emptyProgress(), 'x-02', { correct: true, hintsUsed: 0, errosTolerados: 2 }, agora);
    const comp = resumoDaExpressa(p, casos, false);
    expect(comp.itens.map((i) => i.id)).toEqual(casos.map((c) => c.id));
    expect(comp.itens[1]).toMatchObject({ id: 'x-02', estrelas: 3, paraComputador: false });
    expect(comp.resolvidos).toBe(1);
    expect(comp.total).toBe(8);
    expect(comp.itens[0].temas).toBe(casos[0].conceitos.map((k) => conceptCard(k)!.titulo).join(' · '));
    expect(resumoDaExpressa(p, casos, true).itens.every((i) => i.paraComputador)).toBe(true);
  });
  it('cabeçalho do caso e lista do "Próximo caso →"', () => {
    expect(cabecalhoDaExpressa(casos[2])).toBe('📌 Trilha expressa de entrevista · Caso 3 de 8');
    expect(listaDoCaso(casos[2])).toBe(casos);
    expect(listaDoCaso(allCases()[0])).toBe(allCases());
    expect(listaDoCaso(allMissoes()[0])).toBe(allMissoes());
  });
});

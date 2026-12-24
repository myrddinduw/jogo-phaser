import { beforeAll, describe, expect, it } from 'vitest';
import { serializeRows } from '../src/content/schema';
import { countSentences } from '../src/content/concepts';
import { portabilityNotes } from '../src/engine/portability';
import {
  AREAS_TECNICAS, ROTULOS_AREA, cartoesTecnicos, modelosStar, parseComportamentais, parseModelosStar, parseTecnicas,
  perguntasComportamentais, sortearPergunta, sugerirHistorias,
} from '../src/selecao/entrevista';
import type { Historia } from '../src/progress/model';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

const modeloYaml = `
modelos:
  - id: hackathon
    tema: Um hackathon
    perguntas:
      situacao: [Qual era o desafio?]
      tarefa: [Qual era o seu papel?]
      acao: [O que você fez?]
      resultado: [Que número mostra o resultado?]
    exemplo:
      situacao: Num hackathon de fim de semana, o desafio era prever atrasos de ônibus.
      tarefa: Fiquei com a limpeza dos dados.
      acao: Juntei duas bases públicas e tirei duplicatas.
      resultado: O time ficou entre os 5 primeiros de 30.
`;
const perguntaYaml = `
perguntas:
  - id: conflito
    pt: Conte sobre um conflito na equipe.
    en: Tell me about a conflict in your team.
    temas: [hackathon]
    dica: Quem entrevista quer ver você ouvindo e negociando.
`;
const cartaoYaml = `
cartoes:
  - id: sql-count
    area: sql
    pergunta: { pt: "COUNT(*) ou COUNT(col)?", en: "COUNT(*) or COUNT(col)?" }
    resposta: { pt: "COUNT(*) conta linhas. COUNT(col) ignora NULL.", en: "COUNT(*) counts rows. COUNT(col) skips NULL." }
    exemplo: "WITH t(x) AS (VALUES (1), (NULL)) SELECT COUNT(*) AS linhas, COUNT(x) AS preenchidos FROM t"
    resultado: "2, 1"
    armadilha: Usar COUNT(col) achando que conta linhas.
    fonte: { nome: "DuckDB: funções de agregação", url: "https://duckdb.org/docs/stable/sql/functions/aggregates" }
    conferido: true
`;

describe('formato da Sala de Entrevista', () => {
  it('lê modelos STAR', () => {
    const [m] = parseModelosStar(modeloYaml, 'm.yaml');
    expect(m.id).toBe('hackathon');
    expect(m.perguntas.acao).toEqual(['O que você fez?']);
    expect(m.exemplo.resultado).toMatch(/5 primeiros/);
  });
  it('modelo sem pergunta-guia numa das letras é recusado', () => {
    expect(() => parseModelosStar(modeloYaml.replace('      tarefa: [Qual era o seu papel?]\n', ''), 'm.yaml')).toThrow(/m\.yaml: hackathon: .*tarefa/);
  });
  it('lê perguntas comportamentais com pt e en', () => {
    const [p] = parseComportamentais(perguntaYaml, 'p.yaml');
    expect(p).toEqual({ id: 'conflito', pt: 'Conte sobre um conflito na equipe.', en: 'Tell me about a conflict in your team.', temas: ['hackathon'], dica: 'Quem entrevista quer ver você ouvindo e negociando.' });
    expect(() => parseComportamentais(perguntaYaml.replace(/    en: .*\n/, ''), 'p.yaml')).toThrow(/p\.yaml: conflito: .*en/);
  });
  it('lê cartões técnicos', () => {
    const [c] = parseTecnicas(cartaoYaml, 'c.yaml');
    expect(c).toMatchObject({ id: 'sql-count', area: 'sql', resultado: '2, 1', conferido: true });
    expect(c.pergunta.en).toBe('COUNT(*) or COUNT(col)?');
    expect(c.fonte.url).toMatch(/^https:\/\//);
  });
  it('cartão sem fonte, com área desconhecida ou sem conferido é recusado', () => {
    expect(() => parseTecnicas(cartaoYaml.replace(/    fonte: .*\n/, ''), 'c.yaml')).toThrow(/sql-count: .*fonte/);
    expect(() => parseTecnicas(cartaoYaml.replace('area: sql', 'area: cobol'), 'c.yaml')).toThrow(/sql-count: .*area/);
    expect(() => parseTecnicas(cartaoYaml.replace(/    conferido: true\n/, ''), 'c.yaml')).toThrow(/sql-count: .*conferido/);
  });
  it('cartão conferido precisa de resultado (o teste é que confere); cartão de SQL também', () => {
    expect(() => parseTecnicas(cartaoYaml.replace(/    resultado: .*\n/, ''), 'c.yaml')).toThrow(/sql-count: .*resultado/);
    const excel = cartaoYaml.replace('area: sql', 'area: excel').replace(/    resultado: .*\n/, '');
    expect(() => parseTecnicas(excel, 'c.yaml')).toThrow(/conferido/);
    expect(parseTecnicas(excel.replace('conferido: true', 'conferido: false'), 'c.yaml')[0].resultado).toBeUndefined();
  });
  it('aceita as áreas ml e credito, com os rótulos ML e Crédito', () => {
    expect(AREAS_TECNICAS).toEqual(['sql', 'excel', 'powerbi', 'estatistica', 'python', 'ml', 'credito']);
    expect(ROTULOS_AREA.ml).toBe('ML');
    expect(ROTULOS_AREA.credito).toBe('Crédito');
    const ml = cartaoYaml.replace('area: sql', 'area: ml').replace(/    resultado: .*\n/, '').replace('conferido: true', 'conferido: false');
    expect(parseTecnicas(ml, 'c.yaml')[0].area).toBe('ml');
  });
  it('conferido_por: calculo permite conferido sem resultado (as contas são refeitas num teste)', () => {
    const base = cartaoYaml.replace('area: sql', 'area: credito').replace(/    resultado: .*\n/, '');
    const calc = base.replace('    conferido: true\n', '    conferido: true\n    conferido_por: calculo\n');
    expect(parseTecnicas(calc, 'c.yaml')[0]).toMatchObject({ conferido: true, conferidoPor: 'calculo' });
    expect(parseTecnicas(calc, 'c.yaml')[0].resultado).toBeUndefined();
    expect(() => parseTecnicas(calc.replace('conferido_por: calculo', 'conferido_por: olhometro'), 'c.yaml')).toThrow(/conferido_por/);
    expect(() => parseTecnicas(calc.replace('conferido: true', 'conferido: false'), 'c.yaml')).toThrow(/conferido_por.*conferido: true/);
    // SQL continua exigindo resultado, mesmo com conferido_por
    expect(() => parseTecnicas(calc.replace('area: credito', 'area: sql'), 'c.yaml')).toThrow(/resultado/);
  });
  it('ids repetidos são recusados', () => {
    const dois = perguntaYaml + perguntaYaml.replace('perguntas:\n', '');
    expect(() => parseComportamentais(dois, 'p.yaml')).toThrow(/repetido.*conflito/);
  });
});

describe('conteúdo da Sala de Entrevista', () => {
  const modelos = modelosStar(), perguntas = perguntasComportamentais(), cartoes = cartoesTecnicos();

  it('4 ou mais modelos STAR, com os temas pedidos', () => {
    expect(modelos.length).toBeGreaterThanOrEqual(4);
    const ids = modelos.map((m) => m.id);
    for (const t of ['projeto-dados-publicos', 'hackathon', 'back-office', 'erro-aprendizado']) expect(ids).toContain(t);
    for (const m of modelos) for (const k of ['situacao', 'tarefa', 'acao', 'resultado'] as const) {
      expect(m.perguntas[k].length, `${m.id}.${k}`).toBeGreaterThan(0);
      expect(m.exemplo[k].length, `${m.id}.exemplo.${k}`).toBeGreaterThan(0);
    }
  });
  it('cerca de 15 perguntas comportamentais, com pt, en, dica e temas que existem nos modelos', () => {
    expect(perguntas.length).toBeGreaterThanOrEqual(15);
    const temas = new Set(modelos.map((m) => m.id));
    for (const p of perguntas) {
      expect(p.pt.length, p.id).toBeGreaterThan(10);
      expect(p.en.length, p.id).toBeGreaterThan(10);
      expect(p.en, p.id).not.toBe(p.pt);
      expect(p.dica.length, p.id).toBeGreaterThan(10);
      expect(p.temas.length, p.id).toBeGreaterThan(0);
      for (const t of p.temas) expect(temas.has(t), `${p.id}: tema ${t}`).toBe(true);
    }
    const ids = perguntas.map((p) => p.id);
    for (const id of ['conte-sobre-voce', 'por-que-dados', 'conflito', 'erro', 'prazo-apertado', 'equipe', 'por-que-empresa']) expect(ids).toContain(id);
  });
  it('cerca de 40 cartões técnicos, em todas as áreas, com ids únicos', () => {
    expect(cartoes.length).toBeGreaterThanOrEqual(38);
    expect(new Set(cartoes.map((c) => c.id)).size).toBe(cartoes.length);
    // crédito começa com 4 cartões (PD/LGD/EAD, safra, WOE/IV, PSI); as outras áreas, 5 ou mais
    const minimo = (a: string) => (a === 'credito' ? 4 : 5);
    for (const a of AREAS_TECNICAS) expect(cartoes.filter((c) => c.area === a).length, a).toBeGreaterThanOrEqual(minimo(a));
  });
  it('todo cartão tem pt e en, resposta curta (2–4 frases), exemplo, armadilha e fonte oficial', () => {
    const dominios: Record<string, RegExp> = {
      sql: /^https:\/\/(duckdb\.org|www\.postgresql\.org)\//,
      excel: /^https:\/\/(support|learn)\.microsoft\.com\//,
      powerbi: /^https:\/\/(learn|support)\.microsoft\.com\//,
      python: /^https:\/\/(pandas\.pydata\.org|docs\.python\.org)\//,
      estatistica: /^https:\/\//,
      // documentação do scikit-learn ou artigo com DOI (Fawcett 2006, ROC)
      ml: /^https:\/\/(scikit-learn\.org|doi\.org)\//,
      // referência acadêmica (DOI, arXiv) ou nota técnica do BIS (definições de PD, LGD e EAD; não é cartão de regulação)
      credito: /^https:\/\/(doi\.org|arxiv\.org|www\.bis\.org)\//,
    };
    for (const c of cartoes) {
      for (const l of ['pt', 'en'] as const) {
        expect(c.pergunta[l].length, `${c.id}.pergunta.${l}`).toBeGreaterThan(5);
        const n = countSentences(c.resposta[l]);
        expect(n, `${c.id}.resposta.${l}: ${n} frases`).toBeGreaterThanOrEqual(2);
        expect(n, `${c.id}.resposta.${l}: ${n} frases`).toBeLessThanOrEqual(4);
      }
      expect(c.exemplo.length, c.id).toBeGreaterThan(5);
      expect(c.armadilha.length, c.id).toBeGreaterThan(5);
      expect(c.fonte.nome.length, c.id).toBeGreaterThan(3);
      expect(c.fonte.url, c.id).toMatch(dominios[c.area]);
    }
  });
  it('ML e crédito: conferido só com as contas refeitas por cálculo (conferido_por: calculo)', () => {
    for (const c of cartoes.filter((x) => x.area === 'ml' || x.area === 'credito')) {
      if (c.conferido) expect(c.conferidoPor ?? (c.resultado ? 'duckdb' : undefined), c.id).toBeDefined();
    }
    expect(cartoes.filter((c) => c.conferidoPor === 'calculo').length).toBeGreaterThanOrEqual(7);
  });
  it('Excel e DAX ficam sem conferir (a nuvem não alcança a documentação da Microsoft)', () => {
    for (const c of cartoes.filter((x) => x.area === 'excel' || x.area === 'powerbi')) expect(c.conferido, c.id).toBe(false);
  });
  it('cobre os temas pedidos', () => {
    const ids = new Set(cartoes.map((c) => c.id));
    for (const id of [
      'sql-where-having', 'sql-tipos-join', 'sql-count', 'sql-null', 'sql-distinct', 'sql-order-limit',
      'excel-procv-procx-indice', 'excel-somases', 'excel-tabela-dinamica', 'excel-referencia-absoluta', 'excel-se-seerro',
      'powerbi-medida-coluna', 'powerbi-calculate', 'powerbi-relacionamento-1n', 'powerbi-contexto-filtro', 'powerbi-sum-sumx',
      'est-media-mediana', 'est-desvio-padrao', 'est-correlacao-causalidade', 'est-teste-ab', 'est-valor-p', 'est-vies-selecao',
      'py-lista-dicionario', 'py-groupby', 'py-merge', 'py-copia-referencia',
      'sql-row-number-rank', 'sql-lag-lead', 'sql-media-movel',
      'ml-acuracia-classe-rara', 'ml-precisao-recall-f1', 'ml-matriz-confusao-custo', 'ml-auc-ks-gini', 'ml-vazamento', 'ml-out-of-time',
      'credito-pd-lgd-ead', 'credito-safra-over', 'credito-woe-iv', 'credito-psi',
    ]) expect(ids.has(id), id).toBe(true);
  });
  it('PSI: as faixas de leitura aparecem como regra de bolso do mercado, não como norma', () => {
    const psi = cartoes.find((c) => c.id === 'credito-psi')!;
    expect(psi.resposta.pt).toMatch(/regra de bolso do mercado/);
    expect(psi.resposta.en).toMatch(/rule of thumb/);
    for (const t of ['0,1', '0,25']) expect(psi.resposta.pt).toContain(t);
  });
  it('sem cartões de regulação (a rede bloqueia as fontes oficiais)', () => {
    expect(AREAS_TECNICAS as readonly string[]).not.toContain('regulacao');
  });
  it('exemplos em SQL sem sintaxe só do DuckDB (exceto LIMIT, explicado no cartão)', () => {
    for (const c of cartoes.filter((x) => x.resultado !== undefined)) {
      expect(portabilityNotes(c.exemplo).filter((n) => !/LIMIT/.test(n)), c.id).toEqual([]);
    }
  });

  describe('exemplos com resultado rodam no DuckDB', () => {
    let A: NodeRunner;
    beforeAll(async () => { A = await createNodeRunner(1); });
    it('a saída real é o resultado escrito no cartão', async () => {
      const comResultado = cartoes.filter((c) => c.resultado !== undefined);
      expect(comResultado.length).toBeGreaterThanOrEqual(10);
      for (const c of comResultado) {
        const r = await A.run(c.exemplo).catch((e: Error) => { throw new Error(`${c.id}: ${e.message}`); });
        expect(serializeRows(r.rows), c.id).toBe(c.resultado);
      }
    });
    it('todo cartão de SQL é conferido pelo teste', () => {
      for (const c of cartoes.filter((x) => x.area === 'sql')) {
        expect(c.resultado, c.id).toBeDefined();
        expect(c.conferido, c.id).toBe(true);
      }
    });
  });
});

describe('sorteio de pergunta', () => {
  const perguntas = perguntasComportamentais();
  it('mesma semente, mesma pergunta', () => {
    expect(sortearPergunta(7, []).id).toBe(sortearPergunta(7, []).id);
  });
  it('não repete as já feitas enquanto houver outra', () => {
    const feitas: string[] = [];
    for (let i = 0; i < perguntas.length; i++) {
      const p = sortearPergunta(100 + i, feitas);
      expect(feitas).not.toContain(p.id);
      feitas.push(p.id);
    }
    expect(new Set(feitas).size).toBe(perguntas.length);
  });
  it('com todas feitas, recomeça (devolve alguma pergunta)', () => {
    const todas = perguntas.map((p) => p.id);
    expect(todas).toContain(sortearPergunta(3, todas).id);
  });
  it('sementes diferentes variam a pergunta', () => {
    expect(new Set(Array.from({ length: 50 }, (_, i) => sortearPergunta(i, []).id)).size).toBeGreaterThan(5);
  });
});

describe('história sugerida', () => {
  const h = (id: string, tema: string, updatedAt: string, apagada?: boolean): Historia =>
    ({ id, titulo: id, tema, situacao: '', tarefa: '', acao: '', resultado: '', palavrasChave: [], updatedAt, apagada });
  const pergunta = { id: 'x', pt: '', en: '', temas: ['hackathon', 'erro-aprendizado'], dica: '' };
  it('prefere histórias dos temas da pergunta, na ordem dos temas; ignora apagadas', () => {
    const hs = [h('a', 'back-office', '2026-12-03'), h('b', 'erro-aprendizado', '2026-12-02'), h('c', 'hackathon', '2026-12-01'), h('d', 'hackathon', '2026-12-04', true)];
    expect(sugerirHistorias(pergunta, hs).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });
  it('sem histórias, lista vazia', () => {
    expect(sugerirHistorias(pergunta, [])).toEqual([]);
  });
});

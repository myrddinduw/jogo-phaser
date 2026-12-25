import { describe, expect, it } from 'vitest';
import { isMobileFriendly, parseCase, parsePlacement, serializeRows } from '../src/content/schema';
import { applyVariant } from '../src/ui/logic';

const base = `
id: t-01
distrito: 1
ordem: 1
titulo: Teste
tipo: investigacao
conceitos: [select-colunas]
historia: h
pergunta: p
pistas: [a]
dicas: [d1, d2, d3]
explicacao: e
consulta_oficial: SELECT 1
`;

describe('parseCase', () => {
  it('converte snake_case e aplica padrões de correção', () => {
    const c = parseCase(base, 'x.yaml');
    expect(c.consultaOficial).toBe('SELECT 1');
    expect(c.chefe).toBe(false);
    expect(c.correcao).toEqual({ ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false });
    expect(c.permiteVazio).toBe(false);
  });
  it('exige exatamente 3 dicas, citando o arquivo', () => {
    expect(() => parseCase(base.replace('[d1, d2, d3]', '[d1, d2]'), 'c.yaml')).toThrow(/c\.yaml: .*3 dicas/);
    expect(() => parseCase(base.replace('dicas: [d1, d2, d3]\n', ''), 'c.yaml')).toThrow(/c\.yaml/);
  });
  it('recusa tipo desconhecido', () => {
    expect(() => parseCase(base.replace('tipo: investigacao', 'tipo: quiz'), 'c.yaml')).toThrow(/tipo/);
  });
  it('investigação exige consulta_oficial', () => {
    expect(() => parseCase(base.replace('consulta_oficial: SELECT 1\n', ''), 'c.yaml')).toThrow(/consulta_oficial/);
  });
  it('resposta deve apontar para uma opção existente', () => {
    const logica = base.replace('tipo: investigacao', 'tipo: logica').replace('consulta_oficial: SELECT 1\n', 'opcoes: [a, b]\nresposta: 2\n');
    expect(() => parseCase(logica, 'c.yaml')).toThrow(/resposta/);
    expect(parseCase(logica.replace('resposta: 2', 'resposta: 1'), 'c.yaml').resposta).toBe(1);
  });
  it('sabe quais tipos servem no celular', () => {
    const c = parseCase(base, 'x.yaml');
    expect(isMobileFriendly(c)).toBe(false);
    expect(isMobileFriendly({ ...c, tipo: 'logica' })).toBe(true);
    expect(isMobileFriendly({ ...c, tipo: 'achar-erro' })).toBe(true);
  });
});

describe('serializeRows', () => {
  it('formata linhas para as opções de prever a saída', () => {
    expect(serializeRows([['1', 'Ana'], ['2', null]])).toBe('1, Ana | 2, NULL');
    expect(serializeRows([])).toBe('(nenhuma linha)');
  });
});

describe('textos dos casos', () => {
  it('quebra de linha simples vira espaço; linha em branco separa parágrafos', () => {
    const c = parseCase(base.replace('historia: h', 'historia: |\n  linha um\n  continua\n\n  novo parágrafo'), 'x.yaml');
    expect(c.historia).toBe('linha um continua\n\nnovo parágrafo');
  });
});

const prever = `
id: p-01
distrito: 1
ordem: 2
titulo: Prever
tipo: prever-saida
conceitos: [null-logica]
historia: h
pergunta: O que sai?
dicas: [d1, d2, d3]
explicacao: e
tabela:
  nome: clientes_mini
  colunas: [id INTEGER, telefone VARCHAR]
  linhas:
    - [1, a]
    - [2, null]
consulta: SELECT id FROM clientes_mini WHERE telefone <> 'a'
opcoes: ["(nenhuma linha)", "2"]
resposta: 0
`;

describe('campos para ensinar (Prompt 2)', () => {
  it('aplica padrões: área atendimento no D1, dificuldade 1, 8 minutos, sem reflexão, sem DuckDB', () => {
    const c = parseCase(base, 'x.yaml');
    expect(c.area).toBe('atendimento');
    expect(c.dificuldade).toBe(1);
    expect(c.minutos).toBe(8);
    expect(c.reflexao).toBeUndefined();
    expect(c.permiteDuckdb).toBe(false);
    expect(c.tempoLimite).toBeUndefined();
    expect(c.variantes).toEqual([]);
    expect(c.etapas).toBeUndefined();
    expect(c.porQue).toEqual({});
  });
  it('lê area, dificuldade, minutos, reflexao e permite_duckdb', () => {
    const c = parseCase(base + 'area: fraude\ndificuldade: 3\nminutos: 12\nreflexao: Por que = NULL não funciona?\npermite_duckdb: true\n', 'x.yaml');
    expect(c).toMatchObject({ area: 'fraude', dificuldade: 3, minutos: 12, reflexao: 'Por que = NULL não funciona?', permiteDuckdb: true });
  });
  it('área é obrigatória a partir do Distrito 2 e precisa ser conhecida', () => {
    expect(() => parseCase(base.replace('distrito: 1', 'distrito: 2'), 'c.yaml')).toThrow(/c\.yaml: .*area/);
    expect(parseCase(base.replace('distrito: 1', 'distrito: 2') + 'area: credito\n', 'c.yaml').area).toBe('credito');
    expect(() => parseCase(base + 'area: padaria\n', 'c.yaml')).toThrow(/area/);
  });
  it('recusa dificuldade fora de 1..3 e minutos não positivos', () => {
    expect(() => parseCase(base + 'dificuldade: 4\n', 'c.yaml')).toThrow(/dificuldade/);
    expect(() => parseCase(base + 'minutos: 0\n', 'c.yaml')).toThrow(/minutos/);
    expect(() => parseCase(base + 'permite_duckdb: talvez\n', 'c.yaml')).toThrow(/permite_duckdb/);
  });
  it('pedir_confianca: padrão true em prever-saida e logica, false nos outros; aceita valor explícito', () => {
    expect(parseCase(base, 'x.yaml').pedirConfianca).toBe(false);
    expect(parseCase(prever, 'x.yaml').pedirConfianca).toBe(true);
    expect(parseCase(prever + 'pedir_confianca: false\n', 'x.yaml').pedirConfianca).toBe(false);
    expect(() => parseCase(prever + 'pedir_confianca: sim\n', 'c.yaml')).toThrow(/pedir_confianca/);
  });
  it('tempo_limite em segundos, só em prever-saida e logica', () => {
    expect(parseCase(prever + 'tempo_limite: 90\n', 'x.yaml').tempoLimite).toBe(90);
    expect(() => parseCase(prever + 'tempo_limite: -5\n', 'c.yaml')).toThrow(/tempo_limite/);
    expect(() => parseCase(base + 'tempo_limite: 90\n', 'c.yaml')).toThrow(/tempo_limite/);
  });
  it('por_que: explicação por opção errada, indexada pelo número da opção', () => {
    const c = parseCase(prever + 'por_que:\n  1: "NULL <> texto é desconhecido."\n', 'x.yaml');
    expect(c.porQue).toEqual({ 1: 'NULL <> texto é desconhecido.' });
    expect(() => parseCase(prever + 'por_que:\n  0: "é a certa"\n', 'c.yaml')).toThrow(/por_que/);
    expect(() => parseCase(prever + 'por_que:\n  7: "não existe"\n', 'c.yaml')).toThrow(/por_que/);
    expect(() => parseCase(base + 'por_que:\n  1: "x"\n', 'c.yaml')).toThrow(/por_que/);
  });
  it('variantes de prever-saida herdam tabela, consulta e pergunta do caso quando omitidas', () => {
    const c = parseCase(prever + `variantes:
  - consulta: SELECT id FROM clientes_mini WHERE NOT (telefone = 'a')
    opcoes: ["2", "(nenhuma linha)"]
    resposta: 1
    por_que: { 0: "NOT de desconhecido continua desconhecido." }
`, 'x.yaml');
    expect(c.variantes).toHaveLength(1);
    const v = c.variantes[0];
    expect(v.consulta).toContain('NOT (telefone');
    expect(v.tabela).toEqual(c.tabela);
    expect(v.pergunta).toBe('O que sai?');
    expect(v.porQue).toEqual({ 0: 'NOT de desconhecido continua desconhecido.' });
  });
  it('variantes são validadas como o caso principal', () => {
    const ruim = (s: string) => () => parseCase(prever + 'variantes:\n' + s, 'c.yaml');
    expect(ruim('  - opcoes: [a, b]\n    resposta: 2\n')).toThrow(/c\.yaml: variante 1: .*resposta/);
    expect(ruim('  - resposta: 0\n')).toThrow(/variante 1: .*opcoes/);
    expect(ruim('  - opcoes: [a, b]\n    resposta: 0\n    por_que: { 0: x }\n')).toThrow(/variante 1: .*por_que/);
    expect(ruim('  - opcoes: [a, b]\n    resposta: 0\n    tabela: { nome: x_mini, colunas: [id INTEGER], linhas: [[1, 2]] }\n')).toThrow(/variante 1: .*linha/);
    expect(() => parseCase(base + 'variantes:\n  - opcoes: [a]\n    resposta: 0\n', 'c.yaml')).toThrow(/variantes/);
  });
  it('variante de logica precisa da própria pergunta', () => {
    const logica = base.replace('tipo: investigacao', 'tipo: logica').replace('consulta_oficial: SELECT 1\n', 'opcoes: [a, b]\nresposta: 0\n');
    expect(() => parseCase(logica + 'variantes:\n  - opcoes: [x, y]\n    resposta: 0\n', 'c.yaml')).toThrow(/variante 1: .*pergunta/);
    const c = parseCase(logica + 'variantes:\n  - pergunta: "2, 4, 8, ?"\n    opcoes: ["16", "10"]\n    resposta: 0\n', 'x.yaml');
    expect(c.variantes[0]).toMatchObject({ pergunta: '2, 4, 8, ?', opcoes: ['16', '10'], resposta: 0 });
    expect(c.pedirConfianca).toBe(true);
  });
  it('etapas (investigação): cada uma com pergunta, consulta_oficial e correção própria', () => {
    const semOficial = base.replace('consulta_oficial: SELECT 1\n', '');
    const c = parseCase(semOficial + `etapas:
  - pergunta: Quantos clientes?
    consulta_oficial: SELECT count(*) FROM clientes
  - pergunta: Quais?
    consulta_oficial: SELECT id FROM clientes ORDER BY id
    correcao: { ordem: true }
`, 'x.yaml');
    expect(c.etapas).toHaveLength(2);
    expect(c.etapas![0].correcao).toEqual({ ordem: false, tolerancia: 0.001, nomesColunas: false });
    expect(c.etapas![1]).toMatchObject({ pergunta: 'Quais?', consultaOficial: 'SELECT id FROM clientes ORDER BY id', correcao: { ordem: true } });
    expect(() => parseCase(semOficial + 'etapas: []\n', 'c.yaml')).toThrow(/etapas/);
    expect(() => parseCase(semOficial + 'etapas:\n  - pergunta: p\n', 'c.yaml')).toThrow(/etapa 1: .*consulta_oficial/);
    expect(() => parseCase(prever + 'etapas:\n  - pergunta: p\n    consulta_oficial: SELECT 1\n', 'c.yaml')).toThrow(/etapas/);
  });
  it('tabela de exemplo: colunas "nome TIPO" e linhas do tamanho certo', () => {
    expect(() => parseCase(prever.replace('[id INTEGER, telefone VARCHAR]', '[id, telefone VARCHAR]'), 'c.yaml')).toThrow(/coluna/);
    expect(() => parseCase(prever.replace('- [2, null]', '- [2]'), 'c.yaml')).toThrow(/linha/);
  });
});

describe('tabela de exemplo com tipo parametrizado', () => {
  it('junta "DECIMAL(12,2)" que o YAML em fluxo parte na vírgula', () => {
    const c = parseCase(prever.replace('[id INTEGER, telefone VARCHAR]', '[id INTEGER, telefone DECIMAL(12,2)]'), 'x.yaml');
    expect(c.tabela!.colunas).toEqual(['id INTEGER', 'telefone DECIMAL(12,2)']);
  });
});

describe('mini-tabela dupla (tabela_2)', () => {
  const tabela2 = `tabela_2:
  nome: fones_mini
  colunas: [cliente_id INTEGER, fone VARCHAR]
  linhas:
    - [1, "1111"]
`;
  const dupla = prever.replace("consulta: SELECT id FROM clientes_mini WHERE telefone <> 'a'", 'consulta: SELECT c.id, f.fone FROM clientes_mini c JOIN fones_mini f ON f.cliente_id = c.id') + tabela2;
  const outra = `      nome: emails_mini
      colunas: [cliente_id INTEGER, email VARCHAR]
      linhas: [[2, "b@x"]]
`;

  it('tabela_2 é lida no caso, na variante e no nivelamento; sem _mini dá erro', () => {
    const c = parseCase(dupla + `variantes:
  - opcoes: ["1, 1111", "2, 1111"]
    resposta: 0
  - consulta: SELECT c.id, e.email FROM clientes_mini c JOIN emails_mini e ON e.cliente_id = c.id
    tabela_2:
${outra}    opcoes: ["2, b@x", "1, b@x"]
    resposta: 0
`, 'x.yaml');
    expect(c.tabela2).toEqual({ nome: 'fones_mini', colunas: ['cliente_id INTEGER', 'fone VARCHAR'], linhas: [[1, '1111']] });
    expect(c.variantes[0].tabela2).toEqual(c.tabela2);
    expect(c.variantes[0].tabela).toEqual(c.tabela);
    expect(c.variantes[1].tabela2?.nome).toBe('emails_mini');
    expect(parseCase(prever, 'x.yaml').tabela2).toBeUndefined();
    expect(() => parseCase(dupla.replace('nome: fones_mini', 'nome: fones'), 'c.yaml')).toThrow(/c\.yaml: tabela_2: .*_mini/);
    expect(() => parseCase(dupla + 'variantes:\n  - opcoes: [a, b]\n    resposta: 0\n    tabela_2: { nome: emails, colunas: [id INTEGER], linhas: [[1]] }\n', 'c.yaml'))
      .toThrow(/variante 1: tabela_2: .*_mini/);

    const nivel = `distrito: 3
itens:
  - id: t-01
    tipo: prever-saida
    conceitos: [inner-join]
    pergunta: O que sai?
    tabela: { nome: a_mini, colunas: [k INTEGER], linhas: [[1], [2]] }
    tabela_2: { nome: b_mini, colunas: [k INTEGER], linhas: [[1]] }
    consulta: SELECT a.k FROM a_mini a JOIN b_mini b ON b.k = a.k
    opcoes: ["1", "1 | 2"]
    resposta: 0
    explicacao: Só o 1 tem par.
`;
    expect(parsePlacement(nivel, 'n.yaml').itens[0].tabela2?.nome).toBe('b_mini');
    expect(() => parsePlacement(nivel.replace('nome: b_mini', 'nome: b'), 'n.yaml')).toThrow(/n\.yaml: item t-01: tabela_2: .*_mini/);
  });

  it('tabela_2 com o mesmo nome da tabela dá erro', () => {
    expect(() => parseCase(dupla.replace('nome: fones_mini', 'nome: clientes_mini'), 'c.yaml')).toThrow(/c\.yaml: tabela_2: .*mesmo nome/);
    expect(() => parseCase(dupla + `variantes:
  - opcoes: [a, b]
    resposta: 0
    tabela: { nome: fones_mini, colunas: [id INTEGER], linhas: [[1]] }
`, 'c.yaml')).toThrow(/variante 1: tabela_2: .*mesmo nome/);
    expect(() => parseCase(prever + tabela2.replace('fones_mini', 'clientes_mini'), 'c.yaml')).toThrow(/mesmo nome/);
    const nivel = `distrito: 3
itens:
  - id: t-01
    tipo: prever-saida
    conceitos: [x]
    pergunta: O que sai?
    tabela: { nome: a_mini, colunas: [k INTEGER], linhas: [[1]] }
    tabela_2: { nome: a_mini, colunas: [k INTEGER], linhas: [[1]] }
    consulta: SELECT 1
    opcoes: ["1", "2"]
    resposta: 0
    explicacao: e
`;
    expect(() => parsePlacement(nivel, 'n.yaml')).toThrow(/tabela_2: .*mesmo nome/);
  });

  it('tabela_2 exige tabela', () => {
    const semTabela = base.replace('tipo: investigacao', 'tipo: logica').replace('consulta_oficial: SELECT 1\n', 'opcoes: [a, b]\nresposta: 0\n') + tabela2;
    expect(() => parseCase(semTabela, 'c.yaml')).toThrow(/tabela_2.*tabela/);
  });

  it('applyVariant troca a tabela_2 junto com a tabela', () => {
    const c = parseCase(dupla + `variantes:
  - opcoes: ["1, 1111", "2, 1111"]
    resposta: 0
  - consulta: SELECT 1
    tabela_2:
${outra}    opcoes: ["2, b@x", "1, b@x"]
    resposta: 0
`, 'x.yaml');
    expect(applyVariant(c, 0).tabela2?.nome).toBe('fones_mini');
    expect(applyVariant(c, 1).tabela2?.nome).toBe('fones_mini');
    expect(applyVariant(c, 2).tabela2?.nome).toBe('emails_mini');
  });
});

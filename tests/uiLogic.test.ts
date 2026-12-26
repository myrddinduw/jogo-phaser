import { describe, expect, it } from 'vitest';
import type { Case } from '../src/content/schema';
import { caseById } from '../src/content/index';
import {
  applyVariant, calibrationMessage, cardOnStruggle, conceptToShow, deferredConcepts, correctedLines, formatClock, piecesFeedback, piecesInPlace,
  errosToleradosDoDesafio, MAX_TENTATIVAS_ESCOLHA, remainingSeconds, resultSummary, reviewPlan, shuffleOrder,
} from '../src/ui/logic';

const base = (over: Partial<Case>): Case => ({
  id: 'x', distrito: 1, ordem: 1, titulo: 't', tipo: 'investigacao', conceitos: ['where-filtros'], chefe: false,
  historia: '', pergunta: 'P?', pistas: [], dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false,
  correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false },
  area: 'atendimento', dificuldade: 1, minutos: 8, pedirConfianca: false, porQue: {}, variantes: [], permiteDuckdb: false,
  ...over,
});

describe('shuffleOrder', () => {
  it('é uma permutação, determinística pela semente', () => {
    const a = shuffleOrder(8, 'd1-13');
    expect([...a].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(shuffleOrder(8, 'd1-13')).toEqual(a);
  });
  it('não começa com a resposta já montada', () => {
    for (const seed of ['a', 'b', 'c', 'd1-13', 'zzz', 'q1', 'q2', 'q3']) {
      const o = shuffleOrder(5, seed, [0, 1, 2, 3, 4]);
      expect(o).not.toEqual([0, 1, 2, 3, 4]);
      const o2 = shuffleOrder(3, seed, [0, 1]);
      expect(o2.slice(0, 2)).not.toEqual([0, 1]);
    }
  });
  it('funciona com 0 e 1 peça', () => {
    expect(shuffleOrder(0, 's')).toEqual([]);
    expect(shuffleOrder(1, 's', [0])).toEqual([0]);
  });
});

describe('piecesInPlace / piecesFeedback', () => {
  const pecas = ['SELECT id', 'FROM contas', 'WHERE x', 'LIMIT 3', 'WHERE x'];
  it('conta as posições com a peça certa (pelo texto, então peças repetidas valem igual)', () => {
    expect(piecesInPlace([0, 1, 2, 3], [0, 1, 2, 3], pecas)).toBe(4);
    expect(piecesInPlace([0, 1, 4, 3], [0, 1, 2, 3], pecas)).toBe(4);
    expect(piecesInPlace([1, 0, 2], [0, 1, 2, 3], pecas)).toBe(1);
    expect(piecesInPlace([], [0, 1], pecas)).toBe(0);
  });
});

describe('piecesFeedback: retorno sem contagem (não dá para acertar testando posições)', () => {
  // peças do d1-13
  const pecas = ['SELECT', 'nome, renda_mensal', 'FROM clientes', "WHERE uf = 'RJ'", "WHERE uf == 'RJ'", 'ORDER BY renda_mensal DESC, id', 'LIMIT 5', "HAVING uf = 'RJ'"];
  const resposta = [0, 1, 2, 3, 5, 6];
  const fb = (ch: number[]) => piecesFeedback(ch, resposta, pecas);
  it('cláusula fora da ordem lógica: diz qual vem antes', () => {
    expect(fb([0, 1, 3, 2, 5, 6])).toMatch(/^Ainda não\..*FROM vem antes de WHERE/);
    expect(fb([0, 1, 2, 3, 6, 5])).toMatch(/ORDER BY vem antes de LIMIT/);
  });
  it('duas peças da mesma cláusula', () => {
    expect(fb([0, 1, 2, 3, 4, 5, 6])).toMatch(/mais de uma peça de WHERE/);
  });
  it('cláusula que falta e cláusula que sobra', () => {
    expect(fb([0, 1, 2, 3, 5])).toMatch(/Falta/);
    expect(fb([0, 1, 2, 3, 7, 5, 6])).toMatch(/Sobrou/);
  });
  it('estrutura certa com conteúdo errado: manda olhar dentro das cláusulas', () => {
    expect(fb([0, 1, 2, 4, 5, 6])).toMatch(/ordem das cláusulas está boa/);
    expect(fb([1, 0, 2, 3, 5, 6])).toMatch(/^Ainda não\./);
  });
  it('nunca conta peças nem posições', () => {
    for (const ch of [[0, 1, 3, 2, 5, 6], [0, 1, 2, 4, 5, 6], [1, 0, 2, 3, 5, 6], [2, 0], [0, 1, 2, 3, 5], [0, 1, 2, 3, 7, 5, 6]]) {
      expect(fb(ch)).not.toMatch(/\d|lugar certo|posiç/);
    }
  });
  it('mesmo retorno para tentativas com quantidades diferentes de peças no lugar', () => {
    // [1, 0, ...] tem 4 no lugar; [0, 1, 2, 4, ...] tem 5: o retorno não distingue pela contagem
    expect(fb([1, 0, 2, 3, 5, 6])).toBe(fb([0, 1, 2, 4, 5, 6]));
  });
});

describe('tentativas por desafio', () => {
  it('múltipla escolha: no máximo 2 tentativas', () => {
    expect(MAX_TENTATIVAS_ESCOLHA).toBe(2);
  });
  it('só a investigação com SQL no editor tolera entregas erradas', () => {
    expect(errosToleradosDoDesafio(base({ tipo: 'investigacao' }), false)).toBe(2);
    expect(errosToleradosDoDesafio(base({ tipo: 'dados-sujos' }), false)).toBe(2);
    expect(errosToleradosDoDesafio(base({ tipo: 'achar-erro' }), false)).toBe(2);
    expect(errosToleradosDoDesafio(base({ tipo: 'achar-erro' }), true)).toBe(0); // no celular é tocar na linha
    for (const tipo of ['prever-saida', 'logica', 'montar-pecas'] as const) expect(errosToleradosDoDesafio(base({ tipo }), false)).toBe(0);
  });
});

describe('tolerância em etapas', () => {
  it('tolerância: 2 por etapa SQL; etapas de escolha não somam', () => {
    const sql = { tipo: 'sql' as const, pergunta: 'q', consultaOficial: 'SELECT 1', correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false } };
    const esc = { tipo: 'escolha' as const, pergunta: 'q', opcoes: ['a', 'b'], resposta: 0, porQue: {}, explicacao: 'e' };
    expect(errosToleradosDoDesafio(base({ etapas: [sql, esc, sql] }), false)).toBe(4);
    expect(errosToleradosDoDesafio(base({ etapas: [esc, esc] }), false)).toBe(0);
    expect(errosToleradosDoDesafio(base({ etapas: [esc, esc] }), true)).toBe(0);
    expect(errosToleradosDoDesafio(caseById('d2-14')!, false)).toBe(4);
    expect(errosToleradosDoDesafio(caseById('d3-15')!, false)).toBe(4);
  });
});

describe('variantes na revisão', () => {
  const escolha = base({
    tipo: 'prever-saida', pergunta: 'Original?', consulta: 'SELECT 1', opcoes: ['a', 'b'], resposta: 0, porQue: { 1: 'porque b' },
    variantes: [{ pergunta: 'Variante 1?', consulta: 'SELECT 2', opcoes: ['c', 'd', 'e'], resposta: 2, porQue: { 0: 'porque c' } }],
  });
  it('applyVariant troca pergunta, consulta, opções, resposta e por_que; 0 é o original', () => {
    expect(applyVariant(escolha, 0)).toBe(escolha);
    const v = applyVariant(escolha, 1);
    expect(v.pergunta).toBe('Variante 1?');
    expect(v.consulta).toBe('SELECT 2');
    expect(v.opcoes).toEqual(['c', 'd', 'e']);
    expect(v.resposta).toBe(2);
    expect(v.porQue).toEqual({ 0: 'porque c' });
    expect(v.id).toBe(escolha.id);
  });
  it('applyVariant com índice inexistente devolve o original', () => {
    expect(applyVariant(escolha, 5)).toBe(escolha);
  });
  it('reviewPlan usa pickReviewVariant: escolha alterna variantes', () => {
    expect(reviewPlan(escolha, { step: 1, ultimaVariante: 0 }, false).variante).toBe(1);
    expect(reviewPlan(escolha, { step: 2, ultimaVariante: 1 }, true).variante).toBe(0);
  });
  it('investigação revisa na base B com anti-decoreba no computador', () => {
    expect(reviewPlan(base({}), { step: 0 }, false)).toEqual({ variante: 0, semente: 2, antiDecoreba: true });
  });
  it('no modo leve, só o que funciona sem DuckDB: nunca a base B', () => {
    expect(reviewPlan(base({}), { step: 0 }, true)).toEqual({ variante: 0, semente: 1, antiDecoreba: false });
    expect(reviewPlan(base({ tipo: 'achar-erro' }), { step: 0 }, true)).toEqual({ variante: 0, semente: 1, antiDecoreba: false });
  });
  it('sem item de revisão, começa do passo 0', () => {
    expect(reviewPlan(escolha, undefined, false).variante).toBe(0);
  });
});

describe('conceptToShow (PRIMM: cartão antes do primeiro caso do conceito)', () => {
  const c1 = base({ id: 'c1', conceitos: ['select-colunas'] });
  const c2 = base({ id: 'c2', conceitos: ['select-colunas', 'where-filtros'] });
  const cases = [c1, c2];
  const cards = ['select-colunas', 'where-filtros'];
  it('mostra o primeiro conceito com cartão ainda não visto e nunca jogado', () => {
    expect(conceptToShow(c1, cards, new Set(), cases, {})).toBe('select-colunas');
  });
  it('não mostra de novo um cartão já visto', () => {
    expect(conceptToShow(c1, cards, new Set(['select-colunas']), cases, {})).toBeNull();
    expect(conceptToShow(c2, cards, new Set(['select-colunas']), cases, {})).toBe('where-filtros');
  });
  it('não mostra se você já jogou algum caso com esse conceito (ex.: em outro aparelho)', () => {
    expect(conceptToShow(c2, cards, new Set(), cases, { c1: {} })).toBe('where-filtros');
    expect(conceptToShow(c2, cards, new Set(), cases, { c2: {} })).toBeNull();
  });
  it('ignora conceitos sem cartão', () => {
    expect(conceptToShow(base({ conceitos: ['outro'] }), cards, new Set(), cases, {})).toBeNull();
  });
});

describe('tentar primeiro (cartão opcional para quem já sabe)', () => {
  const c1 = base({ id: 'c1', conceitos: ['select-colunas'] });
  const c2 = base({ id: 'c2', conceitos: ['select-colunas', 'where-filtros'] });
  const cases = [c1, c2];
  const cards = ['select-colunas', 'where-filtros'];
  it('conceito dominado no nivelamento (ou escolhido "tentar sem o cartão") não abre antes do caso', () => {
    expect(conceptToShow(c1, cards, new Set(), cases, {}, new Set(['select-colunas']))).toBeNull();
    expect(conceptToShow(c2, cards, new Set(), cases, {}, new Set(['select-colunas']))).toBe('where-filtros');
  });
  it('os adiados são os conceitos novos do caso que ficaram para depois, na ordem do caso', () => {
    expect(deferredConcepts(c2, cards, new Set(), cases, {}, new Set(['where-filtros', 'select-colunas'])))
      .toEqual(['select-colunas', 'where-filtros']);
    expect(deferredConcepts(c2, cards, new Set(), cases, {}, new Set(['where-filtros']))).toEqual(['where-filtros']);
  });
  it('conceito já visto, já jogado ou sem cartão não fica adiado', () => {
    const adiar = new Set(['select-colunas', 'where-filtros', 'outro']);
    expect(deferredConcepts(c2, cards, new Set(['select-colunas']), cases, {}, adiar)).toEqual(['where-filtros']);
    expect(deferredConcepts(c2, cards, new Set(), cases, { c2: {} }, adiar)).toEqual([]);
    expect(deferredConcepts(base({ conceitos: ['outro'] }), cards, new Set(), cases, {}, adiar)).toEqual([]);
  });
  it('o cartão adiado abre sozinho no primeiro erro ou na dica 2', () => {
    expect(cardOnStruggle(['where-filtros'], { erros: 0, dicas: 0 })).toBeNull();
    expect(cardOnStruggle(['where-filtros'], { erros: 0, dicas: 1 })).toBeNull();
    expect(cardOnStruggle(['where-filtros'], { erros: 1, dicas: 0 })).toBe('where-filtros');
    expect(cardOnStruggle(['where-filtros', 'x'], { erros: 0, dicas: 2 })).toBe('where-filtros');
    expect(cardOnStruggle([], { erros: 3, dicas: 3 })).toBeNull();
  });
});

describe('calibrationMessage', () => {
  it('certeza e erro: armadilha que volta amanhã e em 3 dias', () => {
    expect(calibrationMessage(2, false)).toBe("Você disse 'Tenho certeza' e errou: vale rever este ponto. Ele volta na revisão amanhã e de novo em 3 dias.");
  });
  it('chute e acerto: ler a explicação; volta amanhã e não conta para o domínio', () => {
    expect(calibrationMessage(0, true)).toMatch(/^Você disse 'Chute' e acertou/);
    expect(calibrationMessage(0, true)).toMatch(/amanhã/);
  });
  it('"Acho que sim" e acerto também recebe retorno', () => {
    expect(calibrationMessage(1, true)).toMatch(/^Você disse 'Acho que sim' e acertou: /);
  });
  it('as 6 combinações têm mensagem, todas diferentes', () => {
    const ms = ([0, 1, 2] as const).flatMap((c) => [true, false].map((ok) => calibrationMessage(c, ok)));
    expect(ms.every((m) => !!m)).toBe(true);
    expect(new Set(ms).size).toBe(6);
  });
  it('sem confiança informada, nada', () => {
    expect(calibrationMessage(undefined, false)).toBeNull();
  });
});

describe('resultSummary', () => {
  it('total com separador de milhar e quantas aparecem', () => {
    expect(resultSummary(1, 1)).toBe('1 linha');
    expect(resultSummary(0, 0)).toBe('0 linhas');
    expect(resultSummary(42, 42)).toBe('42 linhas');
    expect(resultSummary(500, 6123)).toBe('mostrando 500 de 6.123 linhas');
    expect(resultSummary(500, 1234567)).toBe('mostrando 500 de 1.234.567 linhas');
  });
});

describe('correctedLines (achar-erro)', () => {
  it('mesma quantidade de linhas: a linha correspondente da oficial', () => {
    const errada = 'SELECT a\nFROM t\nWHERE x OR y\n  AND z';
    const oficial = 'SELECT a\nFROM t\nWHERE (x OR y)\n  AND z';
    expect(correctedLines(errada, oficial, 3)).toEqual({ antes: 'WHERE x OR y', depois: ['WHERE (x OR y)'] });
  });
  it('quantidades diferentes: as linhas da oficial que não existem na errada', () => {
    const errada = 'SELECT a\nFROM t\nWHERE x = NULL';
    const oficial = 'SELECT a\nFROM t\nWHERE x IS NULL\nORDER BY a';
    expect(correctedLines(errada, oficial, 3)).toEqual({ antes: 'WHERE x = NULL', depois: ['WHERE x IS NULL', 'ORDER BY a'] });
  });
});

describe('cronômetro', () => {
  it('segundos restantes nunca negativos', () => {
    expect(remainingSeconds(0, 0, 60)).toBe(60);
    expect(remainingSeconds(0, 1500, 60)).toBe(59);
    expect(remainingSeconds(0, 61_000, 60)).toBe(0);
  });
  it('formata m:ss', () => {
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(9)).toBe('0:09');
  });
});

import { emptyResultHint, nextPlayableCase } from '../src/ui/logic';

describe('nextPlayableCase (próximo caso; no modo leve, só os que dão para jogar no celular)', () => {
  const a = base({ id: 'a', tipo: 'prever-saida' });
  const b = base({ id: 'b', tipo: 'investigacao' });
  const d = base({ id: 'd', tipo: 'logica' });
  const all = [a, b, d];
  it('no computador, é o seguinte da lista', () => {
    expect(nextPlayableCase(a, all, false)?.id).toBe('b');
  });
  it('no modo leve, pula os casos só de computador', () => {
    expect(nextPlayableCase(a, all, true)?.id).toBe('d');
  });
  it('sem próximo possível, undefined', () => {
    expect(nextPlayableCase(d, all, true)).toBeUndefined();
    expect(nextPlayableCase(b, [a, b, base({ id: 'e', tipo: 'investigacao' })], true)).toBeUndefined();
  });
});

describe('emptyResultHint (resultado vazio com texto entre aspas no WHERE)', () => {
  const MSG = 'Resultado vazio: confira se o texto está escrito igual ao da base (maiúsculas, acentos).';
  it('resultado vazio com texto no WHERE sugere conferir a grafia', () => {
    expect(emptyResultHint("SELECT * FROM clientes WHERE segmento = 'Private'", 0)).toBe(MSG);
    expect(emptyResultHint("select nome from clientes\nwhere cidade = 'Sao Paulo' and ativo", 0)).toBe(MSG);
  });
  it('com linhas, nada', () => {
    expect(emptyResultHint("SELECT * FROM clientes WHERE segmento = 'Private'", 3)).toBeNull();
  });
  it('sem texto entre aspas no WHERE, nada', () => {
    expect(emptyResultHint('SELECT * FROM clientes WHERE renda_mensal > 1000000', 0)).toBeNull();
    expect(emptyResultHint("SELECT 'a' AS x FROM clientes WHERE id < 0", 0)).toBeNull();
  });
  it('ignora WHERE e aspas dentro de comentários e de strings', () => {
    expect(emptyResultHint("SELECT * FROM t -- WHERE x = 'a'\nWHERE id < 0", 0)).toBeNull();
    expect(emptyResultHint("SELECT * FROM t /* where x = 'a' */ WHERE id < 0", 0)).toBeNull();
    expect(emptyResultHint("SELECT 'where x = ''a''' AS s FROM t WHERE id < 0", 0)).toBeNull();
    expect(emptyResultHint('SELECT "where" FROM t WHERE id < 0', 0)).toBeNull();
    expect(emptyResultHint("SELECT * FROM t WHERE nome = 'O''Brien' -- 'x'", 0)).toBe(MSG);
  });
  it('a palavra precisa ser WHERE inteira (não parte de um nome)', () => {
    expect(emptyResultHint("SELECT nowhere, 'a' FROM t", 0)).toBeNull();
  });
});

describe('emptyResultHint (comparação com NULL)', () => {
  const NULO = 'Resultado vazio: comparar com = NULL (ou <> NULL) nunca é verdadeiro, porque o resultado é NULL. Use IS NULL (ou IS NOT NULL).';
  it('= NULL e <> NULL, no WHERE ou no ON, apontam IS NULL', () => {
    expect(emptyResultHint('SELECT c.id FROM clientes c LEFT JOIN cartoes k ON k.cliente_id = c.id WHERE k.id = NULL', 0)).toBe(NULO);
    expect(emptyResultHint('SELECT c.id FROM clientes c JOIN cartoes k ON k.cliente_id = NULL', 0)).toBe(NULO);
    expect(emptyResultHint('select * from t where x <> null', 0)).toBe(NULO);
    expect(emptyResultHint('SELECT * FROM t WHERE x != NULL', 0)).toBe(NULO);
    expect(emptyResultHint('SELECT * FROM t WHERE x=NULL', 0)).toBe(NULO);
    expect(emptyResultHint('SELECT * FROM t WHERE NULL = x', 0)).toBe(NULO);
  });
  it('vence a dica do texto quando as duas cabem', () => {
    expect(emptyResultHint("SELECT * FROM t WHERE segmento = 'private' AND k.id = NULL", 0)).toBe(NULO);
  });
  it('com linhas, nada', () => {
    expect(emptyResultHint('SELECT * FROM t WHERE x = NULL', 2)).toBeNull();
  });
  it("não dispara com IS NULL, com 'NULL' entre aspas, em comentário nem em nome parecido", () => {
    expect(emptyResultHint('SELECT * FROM t WHERE x IS NULL AND id < 0', 0)).toBeNull();
    expect(emptyResultHint('SELECT * FROM t WHERE x IS NOT NULL AND id < 0', 0)).toBeNull();
    expect(emptyResultHint("SELECT * FROM t WHERE x = 'NULL'", 0)).toBe('Resultado vazio: confira se o texto está escrito igual ao da base (maiúsculas, acentos).');
    expect(emptyResultHint('SELECT * FROM t WHERE id < 0 -- x = NULL', 0)).toBeNull();
    expect(emptyResultHint('SELECT * FROM t /* x = NULL */ WHERE id < 0', 0)).toBeNull();
    expect(emptyResultHint('SELECT * FROM t WHERE x = NULLIF(y, 0) AND id < 0', 0)).toBeNull();
    expect(emptyResultHint('SELECT * FROM t WHERE x = "null" AND id < 0', 0)).toBeNull();
  });
});

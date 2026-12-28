import { beforeEach, describe, expect, it } from 'vitest';
import type { Case } from '../src/content/schema';
import { caseById } from '../src/content/index';
import { avancarEtapa, casoDaEtapa, consultasDasEtapas, desfechoDaEntrega, dicasGuardadas, errosEscolhaGuardados, etapaInicial, guardarInicioDaRejogada, lerEtapaGuardada, etapasDoCaso, guardarEtapa, esquecerEtapa, etapaGuardada, ouvirEtapas } from '../src/ui/etapas';
import { errosToleradosDaEntrega, errosToleradosDoDesafio } from '../src/ui/logic';
import { ENTREGAS_ERRADAS_TOLERADAS, stars, type CaseRecord } from '../src/progress/model';
import { missaoById } from '../src/content/index';

const base = (over: Partial<Case>): Case => ({
  id: 'x', distrito: 2, ordem: 1, titulo: 't', tipo: 'investigacao', conceitos: ['group-by'], chefe: false,
  historia: '', pergunta: '1) A? 2) B?', pistas: [], dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false,
  consultaOficial: 'SELECT 2',
  correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: true },
  area: 'marketing', dificuldade: 1, minutos: 8, pedirConfianca: false, porQue: {}, variantes: [], permiteDuckdb: false,
  ...over,
});
const duas = base({
  etapas: [
    { tipo: 'sql', pergunta: 'A?', consultaOficial: 'SELECT 1', correcao: { ordem: true, tolerancia: 0.1, nomesColunas: false } },
    { tipo: 'sql', pergunta: 'B?', consultaOficial: 'SELECT 2', correcao: { ordem: false, tolerancia: 0.1, nomesColunas: true } },
  ],
});

describe('etapas de uma investigação', () => {
  it('caso sem etapas vira uma etapa só, com a pergunta e a consulta do caso', () => {
    const c = base({});
    expect(etapasDoCaso(c)).toEqual([{ tipo: 'sql', pergunta: c.pergunta, consultaOficial: 'SELECT 2', correcao: c.correcao }]);
    expect(casoDaEtapa(c, 0)).toBe(c);
  });

  it('casoDaEtapa troca pergunta, consulta oficial e correção pelas da etapa (anti-decoreba vem do caso)', () => {
    const e1 = casoDaEtapa(duas, 0);
    expect(e1.pergunta).toBe('A?');
    expect(e1.consultaOficial).toBe('SELECT 1');
    expect(e1.correcao).toEqual({ ordem: true, tolerancia: 0.1, nomesColunas: false, antiDecoreba: true });
    const e2 = casoDaEtapa(duas, 1);
    expect(e2.consultaOficial).toBe('SELECT 2');
    expect(e2.correcao.nomesColunas).toBe(true);
    expect(e2.id).toBe('x');
  });

  it('acerto numa etapa que não é a última libera a seguinte sem resolver o caso', () => {
    expect(avancarEtapa(0, 2, true)).toEqual({ etapa: 1, resolvido: false, avancou: true });
  });
  it('erro não muda de etapa', () => {
    expect(avancarEtapa(0, 2, false)).toEqual({ etapa: 0, resolvido: false, avancou: false });
    expect(avancarEtapa(1, 2, false)).toEqual({ etapa: 1, resolvido: false, avancou: false });
  });
  it('o caso só resolve com acerto na última etapa', () => {
    expect(avancarEtapa(1, 2, true)).toEqual({ etapa: 1, resolvido: true, avancou: false });
    expect(avancarEtapa(0, 1, true)).toEqual({ etapa: 0, resolvido: true, avancou: false });
  });

  it('a tolerância de entregas erradas vale por etapa e soma no caso todo', () => {
    expect(errosToleradosDoDesafio(base({}), false)).toBe(ENTREGAS_ERRADAS_TOLERADAS);
    expect(errosToleradosDoDesafio(duas, false)).toBe(2 * ENTREGAS_ERRADAS_TOLERADAS);
    expect(errosToleradosDoDesafio(duas, true)).toBe(2 * ENTREGAS_ERRADAS_TOLERADAS);
  });

  it('d2-14 tem duas etapas: por canal e depois por segmento e canal', () => {
    const c = caseById('d2-14')!;
    const es = etapasDoCaso(c);
    expect(es).toHaveLength(2);
    expect(casoDaEtapa(c, 0).consultaOficial).toMatch(/GROUP BY canal\b/);
    expect(casoDaEtapa(c, 1).consultaOficial).toMatch(/GROUP BY segmento, canal/);
  });
});

describe('retomar na etapa em que parou', () => {
  beforeEach(() => { esquecerEtapa('x'); });
  it('sem nada guardado começa na etapa 1', () => {
    expect(etapaGuardada('x')).toBeUndefined();
    expect(etapaInicial(undefined, 2)).toBe(0);
  });
  it('guarda e devolve a etapa; esquecer volta ao começo', () => {
    guardarEtapa('x', 1);
    expect(etapaGuardada('x')).toBe(1);
    esquecerEtapa('x');
    expect(etapaGuardada('x')).toBeUndefined();
  });
  it('etapa guardada fora da faixa (o caso mudou) é ajustada', () => {
    expect(etapaInicial(1, 2)).toBe(1);
    expect(etapaInicial(5, 2)).toBe(1);
    expect(etapaInicial(-1, 2)).toBe(0);
    expect(etapaInicial(1, 1)).toBe(0);
  });
});

describe('I-4: as dicas ficam guardadas junto com a etapa', () => {
  beforeEach(() => { esquecerEtapa('x'); });
  it('sair depois de abrir as dicas e voltar: as dicas continuam', () => {
    guardarEtapa('x', 1, 3);
    expect(etapaGuardada('x')).toBe(1);
    expect(dicasGuardadas('x')).toBe(3);
  });
  it('sem nada guardado, ou guardado no formato antigo (só a etapa): 0 dicas', () => {
    expect(dicasGuardadas('x')).toBe(0);
    expect(lerEtapaGuardada('1')).toEqual({ etapa: 1, dicas: 0 });
    expect(lerEtapaGuardada('{"etapa":1,"dicas":2}')).toEqual({ etapa: 1, dicas: 2 });
    expect(lerEtapaGuardada('lixo')).toBeUndefined();
  });
  it('dicas fora da faixa são ajustadas (0 a 3); esquecer zera', () => {
    guardarEtapa('x', 0, 9);
    expect(dicasGuardadas('x')).toBe(3);
    esquecerEtapa('x');
    expect(dicasGuardadas('x')).toBe(0);
  });
});

describe('etapas de escolha (missões)', () => {
  const mista = base({
    id: 'm-01', distrito: 0, consultaOficial: undefined, tempoLimite: 60, pedirConfianca: true,
    missao: { remetente: 'Governança de Dados', ambiente: 'producao', chamado: 'CH-1042' },
    etapas: [
      { tipo: 'escolha', pergunta: 'Qual?', opcoes: ['a', 'b', 'c'], resposta: 2, porQue: { 0: 'não a' }, explicacao: 'é c' },
      { tipo: 'sql', pergunta: 'Quantos?', consultaOficial: 'SELECT 1', correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false } },
      { tipo: 'escolha', titulo: 'Fim', pergunta: 'E então?', opcoes: ['x', 'y'], resposta: 0, porQue: {}, explicacao: 'x' },
    ],
  });

  it('casoDaEtapa de escolha vira logica sem confiança nem tempo, com id próprio', () => {
    const e1 = casoDaEtapa(mista, 0);
    expect(e1).toMatchObject({ id: 'm-01-e1', tipo: 'logica', pergunta: 'Qual?', opcoes: ['a', 'b', 'c'], resposta: 2, porQue: { 0: 'não a' }, pedirConfianca: false });
    expect(e1.tempoLimite).toBeUndefined();
    expect(casoDaEtapa(mista, 2).id).toBe('m-01-e3');
    const e2 = casoDaEtapa(mista, 1);
    expect(e2).toMatchObject({ id: 'm-01', tipo: 'investigacao', pergunta: 'Quantos?', consultaOficial: 'SELECT 1' });
    expect(e2.correcao.antiDecoreba).toBe(true);
  });

  it('desfechoDaEntrega', () => {
    expect(desfechoDaEntrega(0, 3, { correto: false })).toEqual({ etapa: 0, resolvido: false, avancou: false, gravar: 'erro' });
    expect(desfechoDaEntrega(0, 3, { correto: false, revelado: true })).toEqual({ etapa: 1, resolvido: false, avancou: true, gravar: 'erro' });
    expect(desfechoDaEntrega(2, 3, { correto: false, revelado: true })).toEqual({ etapa: 2, resolvido: true, avancou: false, gravar: 'revelado' });
    expect(desfechoDaEntrega(1, 3, { correto: true })).toEqual({ etapa: 2, resolvido: false, avancou: true, gravar: 'nada' });
    expect(desfechoDaEntrega(2, 3, { correto: true })).toEqual({ etapa: 2, resolvido: true, avancou: false, gravar: 'acerto' });
    // caso de uma etapa só: certo resolve, errado fica
    expect(desfechoDaEntrega(0, 1, { correto: true })).toEqual({ etapa: 0, resolvido: true, avancou: false, gravar: 'acerto' });
    expect(desfechoDaEntrega(0, 1, { correto: false })).toEqual({ etapa: 0, resolvido: false, avancou: false, gravar: 'erro' });
  });

  it('ouvirEtapas avisa ao guardar e ao esquecer só o id ouvido e para de avisar depois de desligar', () => {
    let n = 0;
    const desligar = ouvirEtapas('m-01', () => { n++; });
    guardarEtapa('m-01', 1, 0);
    expect(n).toBe(1);
    guardarEtapa('m-02', 1, 0);
    esquecerEtapa('m-02');
    expect(n).toBe(1);
    esquecerEtapa('m-01');
    expect(n).toBe(2);
    desligar();
    guardarEtapa('m-01', 2, 0);
    esquecerEtapa('m-01');
    expect(n).toBe(2);
    desligar(); // desligar de novo não quebra
  });

  it('consultasDasEtapas pula as escolhas', () => {
    expect(consultasDasEtapas(mista)).toEqual(['SELECT 1']);
    expect(consultasDasEtapas(duas)).toEqual(['SELECT 1', 'SELECT 2']);
    expect(consultasDasEtapas(base({}))).toEqual([]);
  });
});

describe('erro de etapa de escolha conta à parte da tolerância das etapas SQL', () => {
  const tol = errosToleradosDoDesafio(missaoById('m-02')!, false); // 2 etapas SQL + 1 escolha
  /** Estrelas de uma missão resolvida sem dica com `sql` erros nas etapas SQL e `esc` na escolha. */
  const estrelas = (tolerancia: number, sql: number, esc: number) => {
    const r: CaseRecord = {
      caseId: 'm-02', solved: true, hintsUsed: 0, wrongAttempts: sql + esc, updatedAt: '',
      errosTolerados: errosToleradosDaEntrega(tolerancia, sql + esc, esc), versaoRegra: 2,
    };
    return stars(r);
  };
  it('m-02: errar a decisão uma vez tira uma estrela, mesmo sem erro nas etapas SQL', () => {
    expect(tol).toBe(4);
    expect(estrelas(tol, 0, 1)).toBe(2);
    expect(estrelas(tol, 4, 0)).toBe(3);
    expect(estrelas(tol, 4, 1)).toBe(2);
    expect(estrelas(tol, 2, 1)).toBe(2);
    expect(estrelas(tol, 5, 1)).toBe(2); // 1 além nas SQL + 1 na escolha = 2 além
    expect(estrelas(tol, 6, 1)).toBe(1); // 3 além
  });
  it('casos dos distritos (sem escolha) continuam com a tolerância somada: d2-14 e d3-15 com 4', () => {
    for (const id of ['d2-14', 'd3-15']) {
      const t = errosToleradosDoDesafio(caseById(id)!, false);
      expect(t).toBe(4);
      expect(errosToleradosDaEntrega(t, 4, 0)).toBe(4);
      expect(errosToleradosDaEntrega(t, 0, 0)).toBe(4);
      expect(estrelas(t, 4, 0)).toBe(3);
    }
  });
  it('os erros de escolha ficam guardados com a etapa (sair e voltar não os apaga); esquecer zera', () => {
    esquecerEtapa('x');
    expect(errosEscolhaGuardados('x')).toBe(0);
    guardarEtapa('x', 2, 1, 1);
    expect(errosEscolhaGuardados('x')).toBe(1);
    expect(dicasGuardadas('x')).toBe(1);
    expect(lerEtapaGuardada('{"etapa":2,"dicas":0,"errosEscolha":2}')).toEqual({ etapa: 2, dicas: 0, errosEscolha: 2 });
    esquecerEtapa('x');
    expect(errosEscolhaGuardados('x')).toBe(0);
  });
});

describe('rejogar missão resolvida: a etapa em que você está fica guardada desde o começo', () => {
  beforeEach(() => { esquecerEtapa('x'); });
  it('sem nada guardado, guarda a etapa 1 (índice 0), para a esteira do Pipeline mostrá-la', () => {
    guardarInicioDaRejogada('x');
    expect(etapaGuardada('x')).toBe(0);
  });
  it('com etapa já guardada (rejogada em andamento), não mexe', () => {
    guardarEtapa('x', 2, 1);
    guardarInicioDaRejogada('x');
    expect(etapaGuardada('x')).toBe(2);
    expect(dicasGuardadas('x')).toBe(1);
  });
});

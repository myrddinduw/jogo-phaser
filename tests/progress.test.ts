import { describe, expect, it } from 'vitest';
import { dueReviews, emptyProgress, isDistrictUnlocked, masteredConcepts, recordResult, recordReview, stars, localDay, addDays, withPlacement } from '../src/progress/model';
import type { Case } from '../src/content/schema';

const d = (s: string) => new Date(`${s}T12:00:00`);
const mk = (id: string, distrito: number, conceitos: string[], chefe = false): Case => ({
  id, distrito, ordem: 1, titulo: id, tipo: 'investigacao', conceitos, chefe, historia: '', pergunta: '', pistas: [],
  dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false, correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false },
  consultaOficial: 'SELECT 1',
  area: 'atendimento', dificuldade: 1, minutos: 8, pedirConfianca: false, porQue: {}, variantes: [], permiteDuckdb: false,
});

describe('datas', () => {
  it('usa o dia local e soma dias', () => {
    expect(localDay(d('2026-12-20'))).toBe('2026-12-20');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
});

describe('recordResult', () => {
  it('acerto de primeira, sem dica: 3 estrelas e revisão com intervalo maior (passo 1, em 3 dias)', () => {
    const p = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(p.records.c1.solved).toBe(true);
    expect(stars(p.records.c1)).toBe(3);
    expect(p.reviews.c1).toMatchObject({ step: 1, due: '2026-12-23' });
  });
  it('erro antes de acertar cria revisão para amanhã', () => {
    let p = recordResult(emptyProgress(), 'c1', { correct: false, hintsUsed: 0 }, d('2026-12-20'));
    expect(p.records.c1.wrongAttempts).toBe(1);
    p = recordResult(p, 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(p.reviews.c1).toMatchObject({ step: 0, due: '2026-12-21' });
  });
  it('acerto com dica cria revisão e tira estrelas', () => {
    const p = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 2 }, d('2026-12-20'));
    expect(stars(p.records.c1)).toBe(1);
    expect(p.reviews.c1.due).toBe('2026-12-21');
    expect(stars(recordResult(emptyProgress(), 'c', { correct: true, hintsUsed: 3 }, d('2026-12-20')).records.c)).toBe(1);
  });
  it('rejogar um caso resolvido não muda nada', () => {
    const p = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(recordResult(p, 'c1', { correct: false, hintsUsed: 3 }, d('2026-12-21'))).toBe(p);
  });
  it('não resolvido tem 0 estrelas', () => {
    expect(stars(undefined)).toBe(0);
  });
});

describe('revisão espaçada', () => {
  const start = () => recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 1 }, d('2026-12-20'));
  it('acertos avançam 3, 7, 14, 30 dias e depois encerram', () => {
    let p = start();
    const expected = ['2026-12-24', '2026-12-28', '2027-01-04', '2027-01-20'];
    const days = ['2026-12-21', '2026-12-21', '2026-12-21', '2026-12-21'];
    expected.forEach((due, i) => { p = recordReview(p, 'c1', true, d(days[i])); expect(p.reviews.c1.due).toBe(due); });
    p = recordReview(p, 'c1', true, d('2026-12-21'));
    expect(p.reviews.c1.done).toBe(true);
    expect(dueReviews(p, '2030-01-01')).toEqual([]);
  });
  it('erro volta para amanhã', () => {
    let p = recordReview(start(), 'c1', true, d('2026-12-21'));
    p = recordReview(p, 'c1', false, d('2026-12-24'));
    expect(p.reviews.c1).toMatchObject({ step: 0, due: '2026-12-25' });
  });
  it('lista só o que está vencido, mais antigo primeiro', () => {
    let p = recordResult(emptyProgress(), 'a', { correct: true, hintsUsed: 1 }, d('2026-12-20'));
    p = recordResult(p, 'b', { correct: true, hintsUsed: 1 }, d('2026-12-18'));
    expect(dueReviews(p, '2026-12-20')).toEqual(['b']);
    expect(dueReviews(p, '2026-12-21')).toEqual(['b', 'a']);
  });
});

describe('domínio e desbloqueio', () => {
  const cases = [mk('a', 1, ['x']), mk('b', 1, ['x']), mk('c', 1, ['x', 'y']), mk('boss', 1, ['y'], true), mk('e', 1, ['y']), mk('z', 2, ['w'])];
  const solve = (ids: string[], hints = 0) => ids.reduce((p, id) => recordResult(p, id, { correct: true, hintsUsed: hints }, d('2026-12-20')), emptyProgress());

  it('domina com 3 casos diferentes sem dica', () => {
    expect(masteredConcepts(solve(['a', 'b']), cases).has('x')).toBe(false);
    expect(masteredConcepts(solve(['a', 'b', 'c']), cases).has('x')).toBe(true);
    expect(masteredConcepts(solve(['a', 'b', 'c'], 1), cases).has('x')).toBe(false);
  });
  it('nivelamento conta como domínio', () => {
    expect(masteredConcepts(withPlacement(emptyProgress(), ['x'], d('2026-12-20')), cases).has('x')).toBe(true);
  });
  it('distrito 2 abre com conceitos dominados e chefe resolvido', () => {
    expect(isDistrictUnlocked(1, emptyProgress(), cases)).toBe(true);
    expect(isDistrictUnlocked(2, solve(['a', 'b', 'c', 'e']), cases)).toBe(false);
    expect(isDistrictUnlocked(2, solve(['a', 'b', 'c', 'e', 'boss']), cases)).toBe(true);
    expect(isDistrictUnlocked(3, solve(['a', 'b', 'c', 'e', 'boss']), cases)).toBe(false);
  });
});

import { reviewQueue } from '../src/progress/model';

describe('fila de revisão', () => {
  const inv = mk('inv', 1, ['x']);
  const log = { ...mk('log', 1, ['x']), tipo: 'logica' as const, opcoes: ['a', 'b'], resposta: 0 };
  let p = recordResult(emptyProgress(), 'inv', { correct: true, hintsUsed: 1 }, d('2026-12-19'));
  p = recordResult(p, 'log', { correct: true, hintsUsed: 1 }, d('2026-12-19'));
  it('no computador, tudo que venceu', () => {
    expect(reviewQueue(p, '2026-12-20', false, [inv, log])).toEqual({ fila: ['inv', 'log'], paraComputador: 0 });
  });
  it('no celular, só o que dá para fazer no celular; o resto fica esperando', () => {
    expect(reviewQueue(p, '2026-12-20', true, [inv, log])).toEqual({ fila: ['log'], paraComputador: 1 });
  });
});

import {
  calibration, ehEventoTrilha, exportEventsCsv, MAX_EVENTS, MAX_EVENTS_TRILHA, mergeEvents, pickReviewVariant, recordEvent,
  type ProgressEvent, type ReviewItem,
} from '../src/progress/model';

const ev = (over: Partial<ProgressEvent> = {}): ProgressEvent => ({
  at: '2026-12-20T10:00:00.000Z', caseId: 'd1-01', tipo: 'prever-saida', conceitos: ['null-logica'], modo: 'caso',
  correto: true, dicas: 0, segundos: 42, ...over,
});

describe('revisão com variação (pickReviewVariant)', () => {
  const item = (step: number, ultimaVariante?: number): ReviewItem =>
    ({ caseId: 'c', step, due: '2026-12-21', updatedAt: '2026-12-20T10:00:00.000Z', ultimaVariante });

  it('investigação e dados sujos revisam na base B com anti-decoreba', () => {
    for (const tipo of ['investigacao', 'dados-sujos'] as const) {
      expect(pickReviewVariant(item(0), tipo, 0)).toEqual({ variante: 0, semente: 2, antiDecoreba: true });
    }
  });
  it('prever-saida e logica usam step % (variantes + 1), 0 = original', () => {
    expect(pickReviewVariant(item(0), 'prever-saida', 2).variante).toBe(0);
    expect(pickReviewVariant(item(1), 'prever-saida', 2).variante).toBe(1);
    expect(pickReviewVariant(item(2), 'logica', 2).variante).toBe(2);
    expect(pickReviewVariant(item(3), 'logica', 2)).toEqual({ variante: 0, semente: 1, antiDecoreba: false });
  });
  it('sem variantes, sempre o original', () => {
    expect(pickReviewVariant(item(3), 'logica', 0).variante).toBe(0);
  });
  it('nunca repete o mesmo item em duas revisões seguidas quando há variante (inclusive depois de errar)', () => {
    let p = recordResult(emptyProgress(), 'c', { correct: true, hintsUsed: 1 }, d('2026-12-20'));
    const answers = [true, false, false, true, true, false, true, true, true, true, true];
    let anterior: number | undefined;
    let dia = '2026-12-21';
    for (const ok of answers) {
      const it0 = p.reviews.c;
      if (!it0 || it0.done) break;
      const { variante } = pickReviewVariant(it0, 'prever-saida', 1);
      if (anterior !== undefined) expect(variante).not.toBe(anterior);
      anterior = variante;
      p = recordReview(p, 'c', ok, d(dia), variante);
      expect(p.reviews.c.ultimaVariante).toBe(variante);
      dia = p.reviews.c.due ?? dia;
    }
  });
});

describe('fila intercalada', () => {
  it('6 itens de 3 conceitos: nunca dois seguidos do mesmo conceito', () => {
    const cs = [['a1', 'x'], ['a2', 'x'], ['b1', 'y'], ['b2', 'y'], ['c1', 'z'], ['c2', 'z']].map(([id, k]) => mk(id, 1, [k]));
    // vencimentos em ordem: a1, a2, b1, b2, c1, c2 (todos vencidos)
    let p = emptyProgress();
    cs.forEach((c, i) => { p = recordResult(p, c.id, { correct: true, hintsUsed: 1 }, d(`2026-12-0${i + 1}`)); });
    const fila = dueReviews(p, '2026-12-20', cs);
    expect([...fila].sort()).toEqual(['a1', 'a2', 'b1', 'b2', 'c1', 'c2']);
    const conceito = new Map(cs.map((c) => [c.id, c.conceitos[0]]));
    for (let i = 1; i < fila.length; i++) expect(conceito.get(fila[i])).not.toBe(conceito.get(fila[i - 1]));
    expect(fila[0]).toBe('a1'); // o mais antigo continua primeiro
  });
  it('quando não há outra opção, junta os do mesmo conceito no fim', () => {
    const cs = [mk('a1', 1, ['x']), mk('a2', 1, ['x']), mk('a3', 1, ['x']), mk('b1', 1, ['y'])];
    let p = emptyProgress();
    cs.forEach((c, i) => { p = recordResult(p, c.id, { correct: true, hintsUsed: 1 }, d(`2026-12-0${i + 1}`)); });
    expect(dueReviews(p, '2026-12-20', cs)).toEqual(['a1', 'b1', 'a2', 'a3']);
  });
  it('reviewQueue usa a fila intercalada', () => {
    const cs = [mk('a1', 1, ['x']), mk('a2', 1, ['x']), mk('b1', 1, ['y'])];
    let p = emptyProgress();
    cs.forEach((c, i) => { p = recordResult(p, c.id, { correct: true, hintsUsed: 1 }, d(`2026-12-0${i + 1}`)); });
    expect(reviewQueue(p, '2026-12-20', false, cs).fila).toEqual(['a1', 'b1', 'a2']);
  });
});

describe('registro de eventos', () => {
  it('progresso novo começa sem eventos; recordEvent acrescenta', () => {
    expect(emptyProgress().events).toEqual([]);
    const p = recordEvent(emptyProgress(), ev());
    expect(p.events).toEqual([ev()]);
  });
  it(`guarda no máximo ${5000} eventos e descarta os mais antigos`, () => {
    expect(MAX_EVENTS).toBe(5000);
    let p = emptyProgress();
    const base = Date.UTC(2026, 11, 1);
    p = { ...p, events: Array.from({ length: MAX_EVENTS }, (_, i) => ev({ at: new Date(base + i * 1000).toISOString(), caseId: `c${i}` })) };
    p = recordEvent(p, ev({ at: new Date(base + MAX_EVENTS * 1000).toISOString(), caseId: 'novo' }));
    expect(p.events).toHaveLength(MAX_EVENTS);
    expect(p.events[0].caseId).toBe('c1');
    expect(p.events.at(-1)!.caseId).toBe('novo');
  });
  it('teto por grupo: muitos eventos de simulado não apagam eventos de caso', () => {
    const base = Date.UTC(2026, 11, 1);
    const at = (i: number) => new Date(base + i * 1000).toISOString();
    let p = { ...emptyProgress(), events: Array.from({ length: 100 }, (_, i) => ev({ at: at(i), caseId: `d1-${i}`, modo: i % 2 ? 'caso' : 'revisao' })) };
    const n = MAX_EVENTS_TRILHA + 500;
    p = { ...p, events: mergeEvents(p.events, Array.from({ length: n }, (_, i) => ev({ at: at(1000 + i), caseId: `apt:q${i}`, modo: 'aptidao' }))) };
    p = recordEvent(p, ev({ at: at(1000 + n), caseId: 'apt:ultima', modo: 'aptidao' }));
    expect(p.events.filter((e) => !ehEventoTrilha(e))).toHaveLength(100);
    const trilha = p.events.filter(ehEventoTrilha);
    expect(trilha).toHaveLength(MAX_EVENTS_TRILHA);
    expect(trilha.at(-1)!.caseId).toBe('apt:ultima');
    expect(trilha[0].caseId).toBe(`apt:q${n + 1 - MAX_EVENTS_TRILHA}`);
  });
  it('teto por grupo: muitos eventos de caso não apagam eventos da Trilha', () => {
    const base = Date.UTC(2026, 11, 1);
    const at = (i: number) => new Date(base + i * 1000).toISOString();
    const trilha = (['aptidao', 'case', 'entrevista'] as const).map((modo, i) => ev({ at: at(i), caseId: `t${i}`, modo }));
    const casos = Array.from({ length: MAX_EVENTS + 10 }, (_, i) => ev({ at: at(10 + i), caseId: `c${i}` }));
    const m = mergeEvents(trilha, casos);
    expect(m.filter(ehEventoTrilha)).toEqual(trilha);
    expect(m.filter((e) => !ehEventoTrilha(e))).toHaveLength(MAX_EVENTS);
    expect(m).toEqual([...m].sort((a, b) => a.at.localeCompare(b.at)));
  });
  it('o mesmo evento (mesmo instante e caso) não entra duas vezes', () => {
    const p = recordEvent(recordEvent(emptyProgress(), ev()), ev());
    expect(p.events).toHaveLength(1);
  });
  it('exporta CSV com cabeçalho em português, datas ISO e escape correto', () => {
    let p = recordEvent(emptyProgress(), ev({ confianca: 2, variante: 1, conceitos: ['null-logica', 'where-filtros'] }));
    p = recordEvent(p, ev({
      at: '2026-12-20T10:05:00.000Z', caseId: 'd1-02', tipo: 'investigacao', modo: 'revisao', correto: false, dicas: 2, segundos: 300,
      reflexao: 'Porque "NULL" não é igual a nada,\nnem a NULL',
    }));
    const linhas = exportEventsCsv(p).split('\r\n');
    expect(linhas[0]).toBe('data,caso,tipo,conceitos,modo,correto,dicas,segundos,confianca,variante,reflexao,previsao,previsao_confianca,linhas_reais');
    expect(linhas[1]).toBe('2026-12-20T10:00:00.000Z,d1-01,prever-saida,null-logica;where-filtros,caso,1,0,42,2,1,,,,');
    expect(exportEventsCsv(p).split('\r\n').length).toBe(3); // quebra de linha dentro do campo não vira linha nova do CSV
    expect(linhas[2]).toBe('2026-12-20T10:05:00.000Z,d1-02,investigacao,null-logica,revisao,0,2,300,,,"Porque ""NULL"" não é igual a nada,\nnem a NULL",,,');
  });
  it('CSV traz a previsão de linhas no fim (colunas novas, o CSV antigo continua lendo igual)', () => {
    const p = recordEvent(emptyProgress(), ev({ tipo: 'investigacao', previsao: { faixa: '2–10', confianca: 1, linhas: 37 } }));
    expect(exportEventsCsv(p).split('\r\n')[1]).toBe('2026-12-20T10:00:00.000Z,d1-01,investigacao,null-logica,caso,1,0,42,,,,2–10,1,37');
  });
  it('CSV sem eventos tem só o cabeçalho', () => {
    expect(exportEventsCsv(emptyProgress())).toBe('data,caso,tipo,conceitos,modo,correto,dicas,segundos,confianca,variante,reflexao,previsao,previsao_confianca,linhas_reais');
  });
});

describe('calibração da confiança', () => {
  it('conta respostas e taxa de acerto por nível; ignora eventos sem confiança', () => {
    let p = emptyProgress();
    const add = (i: number, confianca: 0 | 1 | 2 | undefined, correto: boolean) => {
      p = recordEvent(p, ev({ at: `2026-12-20T10:0${i}:00.000Z`, confianca, correto }));
    };
    add(0, 0, true); add(1, 0, false); add(2, 0, false); add(3, 0, false);
    add(4, 2, true); add(5, 2, true);
    add(6, undefined, false);
    expect(calibration(p)).toEqual([
      { confianca: 0, rotulo: 'Chute', respostas: 4, acertos: 1, taxa: 0.25 },
      { confianca: 1, rotulo: 'Acho que sim', respostas: 0, acertos: 0, taxa: null },
      { confianca: 2, rotulo: 'Tenho certeza', respostas: 2, acertos: 2, taxa: 1 },
    ]);
  });
});

import { apagarHistoria, historiasAtivas, registrarCartaoTecnico, salvarHistoria, tecId, type Historia } from '../src/progress/model';

describe('histórias STAR', () => {
  const base = { id: 'h1', titulo: 'Painel de dados públicos', tema: 'projeto-dados-publicos', situacao: 'S', tarefa: 'T', acao: 'A', resultado: 'R', palavrasChave: ['sql', 'painel'] };
  it('salvar grava com updatedAt e sem apagada', () => {
    const p = salvarHistoria(emptyProgress(), base, new Date('2026-12-21T10:00:00Z'));
    expect(p.historias.h1).toEqual({ ...base, updatedAt: '2026-12-21T10:00:00.000Z' });
    expect(emptyProgress().historias).toEqual({});
  });
  it('editar troca o conteúdo e a data', () => {
    let p = salvarHistoria(emptyProgress(), base, new Date('2026-12-21T10:00:00Z'));
    p = salvarHistoria(p, { ...base, resultado: 'R2' }, new Date('2026-12-22T10:00:00Z'));
    expect(p.historias.h1).toMatchObject({ resultado: 'R2', updatedAt: '2026-12-22T10:00:00.000Z' });
  });
  it('apagar marca apagada (não remove), limpa o texto e some das ativas', () => {
    let p = salvarHistoria(emptyProgress(), base, new Date('2026-12-21T10:00:00Z'));
    p = salvarHistoria(p, { ...base, id: 'h2', titulo: 'Hackathon' }, new Date('2026-12-21T11:00:00Z'));
    p = apagarHistoria(p, 'h1', new Date('2026-12-22T10:00:00Z'));
    expect(p.historias.h1).toMatchObject({ id: 'h1', apagada: true, updatedAt: '2026-12-22T10:00:00.000Z', situacao: '', resultado: '', palavrasChave: [] });
    expect(historiasAtivas(p).map((h: Historia) => h.id)).toEqual(['h2']);
  });
  it('apagar o que não existe não muda nada; salvar uma apagada não a ressuscita', () => {
    const p0 = emptyProgress();
    expect(apagarHistoria(p0, 'x', new Date('2026-12-22T10:00:00Z'))).toBe(p0);
    const p = apagarHistoria(salvarHistoria(p0, base, new Date('2026-12-21T10:00:00Z')), 'h1', new Date('2026-12-22T10:00:00Z'));
    expect(salvarHistoria(p, base, new Date('2026-12-23T10:00:00Z'))).toBe(p);
  });
  it('ativas: mais recente primeiro', () => {
    let p = salvarHistoria(emptyProgress(), base, new Date('2026-12-21T10:00:00Z'));
    p = salvarHistoria(p, { ...base, id: 'h2' }, new Date('2026-12-22T10:00:00Z'));
    expect(historiasAtivas(p).map((h) => h.id)).toEqual(['h2', 'h1']);
  });
});

describe('cartões técnicos na revisão espaçada', () => {
  it('id de revisão tem o prefixo tec:', () => {
    expect(tecId('sql-where-having')).toBe('tec:sql-where-having');
  });
  it('primeira vez cria a revisão para amanhã (sabendo ou não)', () => {
    for (const sabia of [true, false]) {
      const p = registrarCartaoTecnico(emptyProgress(), 'sql-x', sabia, d('2026-12-20'));
      expect(p.reviews['tec:sql-x']).toMatchObject({ caseId: 'tec:sql-x', step: 0, due: '2026-12-21' });
      expect(p.records).toEqual({});
    }
  });
  it('depois segue a revisão espaçada de sempre (acerto avança, erro volta)', () => {
    let p = registrarCartaoTecnico(emptyProgress(), 'sql-x', true, d('2026-12-20'));
    p = registrarCartaoTecnico(p, 'sql-x', true, d('2026-12-21'));
    expect(p.reviews['tec:sql-x']).toMatchObject({ step: 1, due: '2026-12-24' });
    p = registrarCartaoTecnico(p, 'sql-x', false, d('2026-12-24'));
    expect(p.reviews['tec:sql-x']).toMatchObject({ step: 0, due: '2026-12-25' });
    expect(dueReviews(p, '2026-12-25')).toEqual(['tec:sql-x']);
  });
});

import { consolidatedConcepts, ENTREGAS_ERRADAS_TOLERADAS, recordAnswer, type CaseRecord } from '../src/progress/model';

describe('regra nova: lembrar de verdade, não tentativa e erro', () => {
  const casos = [mk('a', 1, ['x']), mk('b', 1, ['x']), mk('c', 1, ['x'])];
  it('erro antes de acertar: no máximo 2 estrelas e não conta para domínio', () => {
    let p = recordResult(emptyProgress(), 'a', { correct: false, hintsUsed: 0 }, d('2026-12-20'));
    p = recordResult(p, 'a', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(stars(p.records.a)).toBe(2);
    p = recordResult(p, 'b', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    p = recordResult(p, 'c', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(masteredConcepts(p, casos).has('x')).toBe(false);
  });
  it('resolvido com 2 tentativas erradas: menos de 3 estrelas e fora do domínio', () => {
    let p = emptyProgress();
    for (let i = 0; i < 2; i++) p = recordResult(p, 'a', { correct: false, hintsUsed: 0 }, d('2026-12-20'));
    p = recordResult(p, 'a', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(p.records.a.wrongAttempts).toBe(2);
    expect(stars(p.records.a)).toBeLessThan(3);
  });
  it('erros e dicas somam: 1 dica e 1 erro dão 1 estrela; muitos erros sem dica dão 1 estrela', () => {
    let p = recordResult(emptyProgress(), 'a', { correct: false, hintsUsed: 1 }, d('2026-12-20'));
    p = recordResult(p, 'a', { correct: true, hintsUsed: 1 }, d('2026-12-20'));
    expect(stars(p.records.a)).toBe(1);
    let q = emptyProgress();
    for (let i = 0; i < 5; i++) q = recordResult(q, 'b', { correct: false, hintsUsed: 0 }, d('2026-12-20'));
    q = recordResult(q, 'b', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(stars(q.records.b)).toBe(1);
  });
  it(`investigação: até ${2} entregas erradas ainda valem 3 estrelas e domínio; a terceira tira uma estrela`, () => {
    expect(ENTREGAS_ERRADAS_TOLERADAS).toBe(2);
    const resolve = (id: string, erros: number) => {
      let p = emptyProgress();
      for (let i = 0; i < erros; i++) p = recordResult(p, id, { correct: false, hintsUsed: 0, errosTolerados: 2 }, d('2026-12-20'));
      return recordResult(p, id, { correct: true, hintsUsed: 0, errosTolerados: 2 }, d('2026-12-20'));
    };
    expect(stars(resolve('a', 2).records.a)).toBe(3);
    expect(resolve('a', 2).reviews.a).toMatchObject({ step: 1, due: '2026-12-23' });
    expect(stars(resolve('a', 3).records.a)).toBe(2);
    expect(resolve('a', 3).reviews.a).toMatchObject({ step: 0, due: '2026-12-21' });
    let p = resolve('a', 2);
    for (const id of ['b', 'c']) p = { ...p, records: { ...p.records, ...resolve(id, 1).records } };
    expect(masteredConcepts(p, casos).has('x')).toBe(true);
    p = { ...p, records: { ...p.records, ...resolve('c', 3).records } };
    expect(masteredConcepts(p, casos).has('x')).toBe(false);
  });
  it('dica continua tirando a estrela máxima mesmo na investigação', () => {
    const p = recordResult(emptyProgress(), 'a', { correct: true, hintsUsed: 1, errosTolerados: 2 }, d('2026-12-20'));
    expect(stars(p.records.a)).toBe(2);
  });
  it('resposta revelada (2 erros na múltipla escolha): conta como erro, 1 estrela, fora do domínio e revisão amanhã', () => {
    let p = recordResult(emptyProgress(), 'a', { correct: false, hintsUsed: 0 }, d('2026-12-20'));
    p = recordResult(p, 'a', { correct: false, hintsUsed: 0, revelado: true }, d('2026-12-20'));
    expect(p.records.a).toMatchObject({ solved: true, revelado: true, wrongAttempts: 2 });
    expect(stars(p.records.a)).toBe(1);
    expect(p.reviews.a).toMatchObject({ step: 0, due: '2026-12-21' });
    p = recordResult(p, 'b', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    p = recordResult(p, 'c', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(masteredConcepts(p, casos).has('x')).toBe(false);
  });
  it('acerto com "Chute" não conta para domínio e volta na revisão amanhã', () => {
    let p = recordResult(emptyProgress(), 'a', { correct: true, hintsUsed: 0, confianca: 0 }, d('2026-12-20'));
    expect(p.records.a.chute).toBe(true);
    expect(p.reviews.a).toMatchObject({ step: 0, due: '2026-12-21' });
    p = recordResult(p, 'b', { correct: true, hintsUsed: 0, confianca: 1 }, d('2026-12-20'));
    p = recordResult(p, 'c', { correct: true, hintsUsed: 0, confianca: 2 }, d('2026-12-20'));
    expect(masteredConcepts(p, casos).has('x')).toBe(false);
    expect(p.reviews.b).toMatchObject({ step: 1 });
  });
  it('erro com "Tenho certeza": marca armadilha e volta em 1 e depois em 3 dias, mesmo resolvendo depois', () => {
    let p = recordResult(emptyProgress(), 'a', { correct: false, hintsUsed: 0, confianca: 2 }, d('2026-12-20'));
    expect(p.reviews.a).toMatchObject({ step: 0, due: '2026-12-21', armadilha: true });
    p = recordResult(p, 'a', { correct: true, hintsUsed: 0, confianca: 2, errosTolerados: 2 }, d('2026-12-20'));
    expect(p.reviews.a).toMatchObject({ step: 0, due: '2026-12-21', armadilha: true });
    p = recordReview(p, 'a', true, d('2026-12-21'));
    expect(p.reviews.a).toMatchObject({ step: 1, due: '2026-12-24', armadilha: true });
    p = recordReview(p, 'a', true, d('2026-12-24'));
    expect(p.reviews.a.step).toBe(2);
    expect(p.reviews.a.armadilha).toBeUndefined();
  });
  it('erro com "Chute" ou "Acho que sim" não marca armadilha', () => {
    for (const confianca of [0, 1] as const) {
      const p = recordResult(emptyProgress(), 'a', { correct: false, hintsUsed: 0, confianca }, d('2026-12-20'));
      expect(p.reviews.a).toBeUndefined();
    }
  });
  it('na revisão: erro com "Tenho certeza" marca armadilha; acerto com "Chute" não avança e volta amanhã', () => {
    let p = recordResult(emptyProgress(), 'a', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    p = recordReview(p, 'a', true, d('2026-12-23'), 0, 0);
    expect(p.reviews.a).toMatchObject({ step: 1, due: '2026-12-24' });
    p = recordReview(p, 'a', false, d('2026-12-24'), 0, 2);
    expect(p.reviews.a).toMatchObject({ step: 0, due: '2026-12-25', armadilha: true });
  });
  it('recordAnswer passa a confiança do evento, o revelado e a tolerância', () => {
    const evento = { at: '2026-12-20T10:00:00.000Z', caseId: 'a', tipo: 'logica', conceitos: ['x'], modo: 'caso' as const, correto: true, dicas: 0, segundos: 5, confianca: 0 as const };
    const p = recordAnswer(emptyProgress(), { caseId: 'a', correct: true, hintsUsed: 0, evento }, d('2026-12-20'));
    expect(p.records.a.chute).toBe(true);
    const q = recordAnswer(emptyProgress(), { caseId: 'a', correct: false, hintsUsed: 0, revelado: true, evento: null }, d('2026-12-20'));
    expect(q.records.a.revelado).toBe(true);
    const r = recordAnswer(emptyProgress(), { caseId: 'a', correct: false, hintsUsed: 0, errosTolerados: 2, evento: null }, d('2026-12-20'));
    expect(r.records.a.errosTolerados).toBe(2);
  });
});

describe('migração: progresso antigo não perde domínio nem estrelas', () => {
  // Registros gravados antes da regra nova: sem errosTolerados (e sem revelado/chute).
  const antigo = (caseId: string, over: Partial<CaseRecord> = {}): CaseRecord => ({
    caseId, solved: true, hintsUsed: 0, wrongAttempts: 3, solvedAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-10T10:00:00.000Z', ...over,
  });
  const casos = [mk('a', 1, ['x']), mk('b', 1, ['x']), mk('c', 1, ['x']), mk('boss', 1, ['x'], true), mk('z', 2, ['w'])];
  const json = JSON.stringify({
    records: { a: antigo('a'), b: antigo('b', { wrongAttempts: 7 }), c: antigo('c'), boss: antigo('boss', { hintsUsed: 1, wrongAttempts: 4 }) },
    reviews: {}, placement: null, events: [], historias: {},
  });
  it('estrelas de registros antigos seguem a regra antiga (só dicas)', () => {
    const p = JSON.parse(json);
    expect(stars(p.records.a)).toBe(3);
    expect(stars(p.records.b)).toBe(3);
    expect(stars(p.records.boss)).toBe(2);
  });
  it('domínio e desbloqueio de distrito conquistados antes continuam', () => {
    const p = JSON.parse(json);
    expect(masteredConcepts(p, casos).has('x')).toBe(true);
    expect(isDistrictUnlocked(2, p, casos)).toBe(true);
  });
  it('rejogar um caso antigo já resolvido não muda o registro congelado', () => {
    const p = JSON.parse(json);
    expect(recordResult(p, 'a', { correct: false, hintsUsed: 3 }, d('2026-12-21'))).toBe(p);
  });
  it('registro antigo ainda não resolvido passa para a regra nova quando é resolvido agora', () => {
    const p0 = JSON.parse(json);
    p0.records.n = { caseId: 'n', solved: false, hintsUsed: 0, wrongAttempts: 2, updatedAt: '2026-12-10T10:00:00.000Z' };
    const p = recordResult(p0, 'n', { correct: true, hintsUsed: 0 }, d('2026-12-21'));
    expect(p.records.n.errosTolerados).toBe(0);
    expect(stars(p.records.n)).toBe(2);
  });
});

describe('consolidado: domínio que resistiu ao tempo', () => {
  const casos = [mk('a', 1, ['x']), mk('b', 1, ['x']), mk('c', 1, ['x', 'y'])];
  const ev = (caseId: string, dia: string, correto: boolean, over: Record<string, unknown> = {}) => ({
    at: new Date(`${dia}T15:00:00`).toISOString(), caseId, tipo: 'investigacao', conceitos: casos.find((c) => c.id === caseId)!.conceitos,
    modo: 'revisao' as const, correto, dicas: 0, segundos: 30, ...over,
  });
  const dominado = () => ['a', 'b', 'c'].reduce((p, id, i) => recordResult(p, id, { correct: true, hintsUsed: 0 }, d(`2026-12-1${i}`)), emptyProgress());
  // domínio de x no dia 12 (terceiro acerto limpo)
  it('sem revisão certa, o domínio ainda não está consolidado', () => {
    expect(masteredConcepts(dominado(), casos).has('x')).toBe(true);
    expect(consolidatedConcepts(dominado(), casos).size).toBe(0);
  });
  it('revisão certa feita menos de 3 dias depois do domínio não consolida', () => {
    const p = recordEvent(dominado(), ev('a', '2026-12-14', true));
    expect(consolidatedConcepts(p, casos).has('x')).toBe(false);
  });
  it('revisão certa feita 3 ou mais dias depois do primeiro domínio consolida', () => {
    const p = recordEvent(dominado(), ev('a', '2026-12-15', true));
    expect([...consolidatedConcepts(p, casos)]).toEqual(['x']);
  });
  it('revisão errada, com "Chute", ou de conceito ainda não dominado não consolida', () => {
    let p = recordEvent(dominado(), ev('a', '2026-12-20', false));
    p = recordEvent(p, ev('b', '2026-12-20', true, { confianca: 0 }));
    expect(consolidatedConcepts(p, casos).has('x')).toBe(false);
    p = recordEvent(p, ev('c', '2026-12-21', true));
    expect([...consolidatedConcepts(p, casos)]).toEqual(['x']); // y só tem 1 caso: não está dominado
  });
  it('conceito do nivelamento consolida com revisão certa 3 dias depois do nivelamento', () => {
    let p = withPlacement(emptyProgress(), ['y'], d('2026-12-10'));
    p = recordEvent(p, ev('c', '2026-12-13', true));
    expect(consolidatedConcepts(p, casos).has('y')).toBe(true);
  });
  it('o desbloqueio de distrito continua pelo domínio simples', () => {
    const cs = [mk('a', 1, ['x']), mk('b', 1, ['x']), mk('boss', 1, ['x'], true), mk('z', 2, ['w'])];
    const p = ['a', 'b', 'boss'].reduce((q, id) => recordResult(q, id, { correct: true, hintsUsed: 0 }, d('2026-12-20')), emptyProgress());
    expect(consolidatedConcepts(p, cs).size).toBe(0);
    expect(isDistrictUnlocked(2, p, cs)).toBe(true);
  });
});

import { consolidatedDistricts } from '../src/progress/model';

describe('selo de distrito consolidado (mapa e início)', () => {
  it('distrito com todos os conceitos consolidados ganha o selo; os outros não', () => {
    const cs = [mk('a', 1, ['x']), mk('b', 1, ['x']), mk('c', 1, ['x']), mk('z', 2, ['w'])];
    let p = ['a', 'b', 'c'].reduce((q, id) => recordResult(q, id, { correct: true, hintsUsed: 0 }, d('2026-12-10')), emptyProgress());
    expect(consolidatedDistricts(p, cs).size).toBe(0);
    p = recordEvent(p, { at: new Date('2026-12-14T15:00:00').toISOString(), caseId: 'a', tipo: 'investigacao', conceitos: ['x'], modo: 'revisao', correto: true, dicas: 0, segundos: 9 });
    expect([...consolidatedDistricts(p, cs)]).toEqual([1]);
  });
});

import { conceitosDominadosEm, type Progress } from '../src/progress/model';
import { mergeProgress } from '../src/progress/sync';

describe('I-3: data do domínio pelo nivelamento, por conceito', () => {
  const cs = [mk('a', 1, ['x']), mk('b', 1, ['y']), mk('c', 2, ['z'])];
  it('salvar o nivelamento do D2 não muda a data dos conceitos do D1 que continuam validados', () => {
    let p = withPlacement(emptyProgress(), ['x', 'y'], d('2026-12-01'));
    p = withPlacement(p, ['x', 'y', 'z'], d('2026-12-25'));
    expect(conceitosDominadosEm(p, cs, '2026-12-25')).toEqual(['z']);
    expect(conceitosDominadosEm(p, cs, '2026-12-01')).toEqual(['x', 'y']);
    expect(p.placement?.desde).toEqual({ x: '2026-12-01', y: '2026-12-01', z: '2026-12-25' });
  });
  it('conceito que deixou de estar validado sai; se voltar depois, tem a data nova', () => {
    let p = withPlacement(emptyProgress(), ['x', 'y'], d('2026-12-01'));
    p = withPlacement(p, ['x'], d('2026-12-10'));
    expect(p.placement?.desde).toEqual({ x: '2026-12-01' });
    p = withPlacement(p, ['x', 'y'], d('2026-12-20'));
    expect(p.placement?.desde).toEqual({ x: '2026-12-01', y: '2026-12-20' });
  });
  it('nivelamento antigo, sem desde: usa updatedAt', () => {
    const p: Progress = { ...emptyProgress(), placement: { concepts: ['x'], updatedAt: d('2026-12-05').toISOString() } };
    expect(conceitosDominadosEm(p, cs, '2026-12-05')).toEqual(['x']);
    const q = withPlacement(p, ['x', 'z'], d('2026-12-25'));
    expect(q.placement?.desde).toEqual({ x: '2026-12-05', z: '2026-12-25' });
  });
  it('sync: vence o mais recente nos conceitos; a data de cada conceito é a mais antiga dos dois lados (comutativo e idempotente)', () => {
    const pc = withPlacement(withPlacement(emptyProgress(), ['x', 'y'], d('2026-12-01')), ['x', 'y', 'z'], d('2026-12-25'));
    // aparelho com a versão antiga: salvou o D2 depois, sem desde
    const velho: Progress = { ...emptyProgress(), placement: { concepts: ['x', 'y', 'z'], updatedAt: d('2026-12-26').toISOString() } };
    const m = mergeProgress(pc, velho);
    expect(m).toEqual(mergeProgress(velho, pc));
    expect(mergeProgress(m, m)).toEqual(m);
    expect(mergeProgress(m, velho)).toEqual(m);
    expect(m.placement?.updatedAt).toBe(d('2026-12-26').toISOString());
    expect(m.placement?.desde).toEqual({ x: '2026-12-01', y: '2026-12-01', z: '2026-12-25' });
    expect(conceitosDominadosEm(m, cs, '2026-12-26')).toEqual([]);
  });
  it('sync: só os conceitos do lado vencedor ficam, com data', () => {
    const a = withPlacement(emptyProgress(), ['x', 'y'], d('2026-12-01'));
    const b = withPlacement(emptyProgress(), ['x'], d('2026-12-10'));
    const m = mergeProgress(a, b);
    expect(m.placement).toEqual({ concepts: ['x'], updatedAt: d('2026-12-10').toISOString(), desde: { x: '2026-12-01' } });
  });
});
describe('I-3: empate de data no nivelamento', () => {
  it('mesma data, listas diferentes: mesmo resultado nos dois sentidos', () => {
    const a = withPlacement(emptyProgress(), ['x'], d('2026-12-10'));
    const b = withPlacement(emptyProgress(), ['y'], d('2026-12-10'));
    expect(mergeProgress(a, b)).toEqual(mergeProgress(b, a));
  });
});

import { dueReviews as filaVencida, migrarRevisoes, recordEvent as gravarEvento } from '../src/progress/model';
import { loadLocal } from '../src/progress/store';

describe('I-2: casos antigos resolvidos entram na revisão (migração)', () => {
  const antigo = (caseId: string): CaseRecord => ({
    caseId, solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: '2026-11-10T10:00:00.000Z', updatedAt: '2026-11-10T10:00:00.000Z',
  });
  const ids = Array.from({ length: 18 }, (_, i) => `d1-${String(i + 1).padStart(2, '0')}`);
  const base = (): Progress => ({ ...emptyProgress(), records: Object.fromEntries(ids.map((id) => [id, antigo(id)])) });
  const agora = d('2026-12-25');

  it('cada caso resolvido sem item de revisão ganha um no passo 1, vencendo de 1 a 7 dias, espalhado', () => {
    const p = migrarRevisoes(base(), agora);
    expect(Object.keys(p.reviews).sort()).toEqual(ids);
    const dues = ids.map((id) => p.reviews[id].due);
    for (const id of ids) {
      expect(p.reviews[id].step).toBe(1);
      expect(p.reviews[id].due > '2026-12-25' && p.reviews[id].due <= '2027-01-01').toBe(true);
    }
    expect(new Set(dues).size).toBeGreaterThanOrEqual(4); // espalhado
    expect(filaVencida(p, '2026-12-25')).toEqual([]); // nada para hoje
    expect(filaVencida(p, '2027-06-01')).toHaveLength(18);
  });
  it('determinístico pelo id e idempotente; não mexe em item existente nem em lápide; ignora não resolvidos', () => {
    let p = base();
    p.records.x = { caseId: 'x', solved: false, hintsUsed: 0, wrongAttempts: 1, updatedAt: '2026-11-10T10:00:00.000Z' };
    p.reviews['d1-01'] = { caseId: 'd1-01', step: 4, due: '2026-12-30', updatedAt: '2026-12-01T10:00:00.000Z' };
    p.reviews['d1-02'] = { caseId: 'd1-02', step: 5, due: '2026-12-30', done: true, updatedAt: '2026-12-01T10:00:00.000Z' };
    const m = migrarRevisoes(p, agora);
    expect(m.reviews['d1-01']).toEqual(p.reviews['d1-01']);
    expect(m.reviews['d1-02']).toEqual(p.reviews['d1-02']);
    expect(m.reviews.x).toBeUndefined();
    expect(migrarRevisoes(m, agora)).toBe(m);
    expect(migrarRevisoes(p, agora)).toEqual(m);
    p = migrarRevisoes(emptyProgress(), agora);
    expect(p).toEqual(emptyProgress());
  });
  it('item migrado perde para um item de verdade de outro aparelho na sincronização', () => {
    const m = migrarRevisoes(base(), agora);
    const outro: Progress = { ...base(), reviews: { 'd1-01': { caseId: 'd1-01', step: 3, due: '2026-12-28', updatedAt: '2026-11-10T10:00:00.000Z' } } };
    expect(mergeProgress(m, outro).reviews['d1-01'].step).toBe(3);
    expect(mergeProgress(outro, m).reviews['d1-01'].step).toBe(3);
  });
  it('loadLocal aplica a migração', () => {
    const s = new Map<string, string>();
    const kv = { getItem: (k: string) => s.get(k) ?? null, setItem: (k: string, v: string) => void s.set(k, v) };
    kv.setItem('detetive.progress.v1', JSON.stringify(base()));
    expect(Object.keys(loadLocal(kv, agora).reviews)).toHaveLength(18);
  });
});

describe('I-2: consolidar sem depender só de revisões', () => {
  const casos = [mk('a', 1, ['x']), mk('b', 1, ['x']), mk('c', 1, ['x'])];
  it('dominado pelo nivelamento: caso resolvido limpo 3+ dias depois consolida; antes disso não', () => {
    let p = withPlacement(emptyProgress(), ['x'], d('2026-12-10'));
    const cedo = recordResult(p, 'a', { correct: true, hintsUsed: 0 }, d('2026-12-12'));
    expect(consolidatedConcepts(cedo, casos).has('x')).toBe(false);
    p = recordResult(p, 'a', { correct: true, hintsUsed: 0 }, d('2026-12-13'));
    expect(consolidatedConcepts(p, casos).has('x')).toBe(true);
  });
  it('resolvido com dica 3+ dias depois não consolida', () => {
    const p = recordResult(withPlacement(emptyProgress(), ['x'], d('2026-12-10')), 'a', { correct: true, hintsUsed: 1 }, d('2026-12-20'));
    expect(consolidatedConcepts(p, casos).has('x')).toBe(false);
  });
  it('dominado pelo nivelamento: revisão certa de um caso migrado consolida', () => {
    let p = withPlacement(emptyProgress(), ['x'], d('2026-12-01'));
    p = { ...p, records: { a: { caseId: 'a', solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z' } } };
    p = migrarRevisoes(p, d('2026-12-25'));
    p = recordReview(p, 'a', true, d('2027-01-02'));
    p = gravarEvento(p, { at: d('2027-01-02').toISOString(), caseId: 'a', tipo: 'investigacao', conceitos: ['x'], modo: 'revisao', correto: true, dicas: 0, segundos: 5 });
    expect(consolidatedConcepts(p, casos).has('x')).toBe(true);
  });
});

describe('promoções vistas no armazenamento local', () => {
  it('loadLocal mantém promocoesVistas e descarta valor que não é lista de textos', () => {
    const s = new Map<string, string>();
    const kv = { getItem: (k: string) => s.get(k) ?? null, setItem: (k: string, v: string) => void s.set(k, v) };
    kv.setItem('detetive.progress.v1', JSON.stringify({ ...emptyProgress(), promocoesVistas: ['promocao-1'] }));
    expect(loadLocal(kv).promocoesVistas).toEqual(['promocao-1']);
    for (const ruim of ['promocao-1', [1, 2], { a: 1 }, null, ['promocao-1', 2]]) {
      kv.setItem('detetive.progress.v1', JSON.stringify({ ...emptyProgress(), promocoesVistas: ruim }));
      expect('promocoesVistas' in loadLocal(kv)).toBe(false);
    }
    kv.setItem('detetive.progress.v1', JSON.stringify(emptyProgress()));
    expect(loadLocal(kv)).toEqual(emptyProgress());
  });
});

import { ehIdDeMissao } from '../src/progress/model';

describe('missões ficam fora da revisão espaçada', () => {
  it('ehIdDeMissao reconhece só m-NN', () => {
    expect(ehIdDeMissao('m-01')).toBe(true);
    expect(ehIdDeMissao('m-12')).toBe(true);
    for (const id of ['m-1', 'm-001', 'd1-01', 'apt:logica', 'tec:sql-count', 'xm-01']) expect(ehIdDeMissao(id)).toBe(false);
  });
  it('missão resolvida grava estrelas e não entra na revisão', () => {
    let p = recordResult(emptyProgress(), 'm-01', { correct: false, hintsUsed: 1, errosTolerados: 2 }, d('2026-12-20'));
    expect(p.reviews['m-01']).toBeUndefined();
    p = recordResult(p, 'm-01', { correct: true, hintsUsed: 1, errosTolerados: 2 }, d('2026-12-20'));
    expect(p.records['m-01']).toMatchObject({ solved: true, hintsUsed: 1, wrongAttempts: 1 });
    expect(stars(p.records['m-01'])).toBe(2);
    expect(p.reviews).toEqual({});
    const limpa = recordResult(emptyProgress(), 'm-02', { correct: true, hintsUsed: 0, errosTolerados: 2 }, d('2026-12-20'));
    expect(stars(limpa.records['m-02'])).toBe(3);
    expect(limpa.reviews).toEqual({});
    // Um caso comum continua entrando na revisão.
    expect(recordResult(limpa, 'd1-01', { correct: true, hintsUsed: 0 }, d('2026-12-20')).reviews['d1-01']).toBeDefined();
  });
  it('erro com Tenho certeza em missão não cria armadilha', () => {
    const p = recordResult(emptyProgress(), 'm-03', { correct: false, hintsUsed: 0, confianca: 2 }, d('2026-12-20'));
    expect(p.records['m-03']).toMatchObject({ solved: false, wrongAttempts: 1 });
    expect(p.reviews).toEqual({});
    const r = recordResult(emptyProgress(), 'm-03', { correct: false, hintsUsed: 0, revelado: true, confianca: 2 }, d('2026-12-20'));
    expect(r.records['m-03']).toMatchObject({ solved: true, revelado: true });
    expect(r.reviews).toEqual({});
  });
  it('migrarRevisoes não cria revisão para missão resolvida', () => {
    const rec = (caseId: string): CaseRecord => ({ caseId, solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-20T10:00:00.000Z', errosTolerados: 2, versaoRegra: 2 });
    const soMissoes: Progress = { ...emptyProgress(), records: { 'm-01': rec('m-01'), 'm-05': rec('m-05') } };
    expect(migrarRevisoes(soMissoes, d('2026-12-25'))).toBe(soMissoes);
    const misto: Progress = { ...soMissoes, records: { ...soMissoes.records, 'd1-01': rec('d1-01') } };
    const m = migrarRevisoes(misto, d('2026-12-25'));
    expect(Object.keys(m.reviews)).toEqual(['d1-01']);
    expect(m.records).toBe(misto.records);
    expect(migrarRevisoes(m, d('2026-12-25'))).toBe(m);
  });
  it('registro da missão sobrevive à mescla com outro aparelho sem missões, e a mescla não cria revisão', () => {
    const p = recordResult(emptyProgress(), 'm-01', { correct: true, hintsUsed: 0, errosTolerados: 2 }, d('2026-12-20'));
    const outro = recordResult(emptyProgress(), 'd1-01', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    for (const m of [mergeProgress(p, outro), mergeProgress(outro, p)]) {
      expect(m.records['m-01']).toEqual(p.records['m-01']);
      expect(Object.keys(m.reviews)).toEqual(['d1-01']);
      expect(Object.keys(migrarRevisoes(m, d('2026-12-25')).reviews)).toEqual(['d1-01']);
    }
  });
});

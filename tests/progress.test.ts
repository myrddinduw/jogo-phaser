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
  it('acerto de primeira, sem dica: 3 estrelas e sem revisão', () => {
    const p = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    expect(p.records.c1.solved).toBe(true);
    expect(stars(p.records.c1)).toBe(3);
    expect(p.reviews.c1).toBeUndefined();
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

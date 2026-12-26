import { describe, expect, it } from 'vitest';
import type { ReviewItem } from '../../src/progress/model';
import { semanaDaAgenda } from '../../src/os/agenda/semana';

const rev = (caseId: string, due: string, done = false): ReviewItem => ({ caseId, step: 1, due, done, updatedAt: '2026-12-20T10:00:00.000Z' });
const mapa = (itens: ReviewItem[]): Record<string, ReviewItem> => Object.fromEntries(itens.map((r) => [r.caseId, r]));

describe('semana da Agenda', () => {
  it('7 dias a partir de hoje, com as vencidas no hoje', () => {
    const reviews = mapa([rev('a', '2026-12-20'), rev('b', '2026-12-26'), rev('c', '2026-12-28'), rev('d', '2026-12-28'), rev('e', '2027-01-01'), rev('f', '2027-01-02')]);
    const semana = semanaDaAgenda(reviews, '2026-12-26');
    expect(semana.map((d) => d.dia)).toEqual(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
    expect(semana.map((d) => d.n)).toEqual([2, 0, 2, 0, 0, 0, 1]);
    expect(semana.map((d) => d.hoje)).toEqual([true, false, false, false, false, false, false]);
  });

  it('revisão encerrada não conta', () => {
    const reviews = mapa([rev('a', '2026-12-20', true), rev('b', '2026-12-26', true), rev('c', '2026-12-27', true), rev('d', '2026-12-27')]);
    expect(semanaDaAgenda(reviews, '2026-12-26', 3).map((d) => d.n)).toEqual([0, 1, 0]);
  });

  it('rótulos hoje e amanhã', () => {
    const semana = semanaDaAgenda({}, '2026-12-26', 3);
    expect(semana.map((d) => d.rotulo)).toEqual(['hoje', 'amanhã, dom., 27/12', 'seg., 28/12']);
  });
});

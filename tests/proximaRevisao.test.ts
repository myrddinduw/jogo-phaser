/** Ajuste de uso da Trilha de Seleção vindo do teste como jogador. */
import { describe, expect, it } from 'vitest';
import type { ReviewItem } from '../src/progress/model';
import { proximaRevisao, revisaoDosItens, rotuloDia } from '../src/progress/proximaRevisao';

describe('próxima revisão', () => {
  const r = (caseId: string, due: string, done?: boolean): ReviewItem => ({ caseId, step: 0, due, done, updatedAt: '' });
  const revs = (...xs: ReviewItem[]) => Object.fromEntries(xs.map((x) => [x.caseId, x]));

  it('rótulo do dia: hoje, amanhã com o dia da semana, ou só o dia', () => {
    expect(rotuloDia('2026-12-24', '2026-12-24')).toBe('hoje');
    expect(rotuloDia('2026-12-25', '2026-12-24')).toBe('amanhã, sex., 25/12');
    expect(rotuloDia('2026-12-27', '2026-12-24')).toBe('dom., 27/12');
  });

  it('data e quantidade da próxima revisão depois de hoje', () => {
    const p = revs(r('apt:logica', '2026-12-27'), r('d1-03', '2026-12-25'), r('tec:x', '2026-12-25'), r('d1-04', '2026-12-25', true), r('d1-05', '2026-12-24'));
    expect(proximaRevisao(p, '2026-12-24')).toEqual({ dia: '2026-12-25', n: 2 });
    expect(proximaRevisao({}, '2026-12-24')).toBeNull();
  });

  it('dia da revisão dos itens que acabaram de entrar (a mais cedo)', () => {
    const p = revs(r('apt:logica', '2026-12-25'), r('apt:matrizes', '2026-12-24'));
    expect(revisaoDosItens(p, ['apt:logica'])).toBe('2026-12-25');
    expect(revisaoDosItens(p, ['apt:logica', 'apt:matrizes'])).toBe('2026-12-24');
    expect(revisaoDosItens(p, ['apt:velocidade'])).toBeNull();
  });
});

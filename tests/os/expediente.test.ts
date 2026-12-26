import { describe, expect, it } from 'vitest';
import { emptyProgress, type ProgressEvent } from '../../src/progress/model';
import type { SessionItem } from '../../src/progress/session';
import { expedienteDeHoje } from '../../src/os/expediente';

const item = (caseId: string, done: boolean): SessionItem => ({ kind: 'novo', caseId, done, correct: done ? true : null });
const ev = (at: Date, segundos: number, modo: ProgressEvent['modo'] = 'caso'): ProgressEvent => ({
  at: at.toISOString(), caseId: 'd1-01', tipo: 'investigacao', conceitos: [], modo, correto: true, dicas: 0, segundos,
});

describe('expediente de hoje', () => {
  it('conta itens feitos e minutos de hoje, sem eventos de ontem nem reflexões', () => {
    const now = new Date(2026, 11, 26, 15, 0);
    const p = { ...emptyProgress(), events: [
      ev(new Date(2026, 11, 26, 9, 0), 300),
      ev(new Date(2026, 11, 26, 10, 0), 400, 'revisao'),
      ev(new Date(2026, 11, 26, 10, 5), 900, 'reflexao'),
      ev(new Date(2026, 11, 25, 23, 50), 600),
    ] };
    const itens = [item('a', true), item('b', true), item('c', false), item('d', false), item('e', false)];
    expect(expedienteDeHoje({ itens }, p, now)).toEqual({ feitos: 2, total: 5, minutos: 11, fracao: 0.4, texto: 'Expediente: 2 de 5 itens · 11 min' });
  });

  it('um item só fica no singular', () => {
    expect(expedienteDeHoje({ itens: [item('a', false)] }, emptyProgress(), new Date()).texto).toBe('Expediente: 0 de 1 item · 0 min');
  });

  it('sem itens: expediente livre', () => {
    expect(expedienteDeHoje({ itens: [] }, emptyProgress(), new Date())).toEqual({ feitos: 0, total: 0, minutos: 0, fracao: 1, texto: 'Expediente livre: nenhum item para hoje' });
  });
});

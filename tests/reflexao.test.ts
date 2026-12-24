import { describe, expect, it } from 'vitest';
import type { Case } from '../src/content/schema';
import { calibration, emptyProgress, eventId, exportEventsCsv, recordAnswer, recordReflection, type ProgressEvent } from '../src/progress/model';
import { accuracyByConcept, sessionSummary, todaySession } from '../src/progress/session';

const TODAY = '2026-12-20';
const at = (h: number, ms = 0) => new Date(`${TODAY}T${String(h).padStart(2, '0')}:00:00.${String(ms).padStart(3, '0')}`);
const caso: Case = {
  id: 'n1', distrito: 1, ordem: 1, titulo: 'n1', tipo: 'prever-saida', conceitos: ['x'], chefe: false, historia: '', pergunta: '', pistas: [],
  dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false, correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false },
  area: 'atendimento', dificuldade: 1, minutos: 8, pedirConfianca: true, porQue: {}, variantes: [], permiteDuckdb: false, reflexao: 'Por quê?',
};
const acerto: ProgressEvent = {
  at: at(10).toISOString(), caseId: 'n1', tipo: 'prever-saida', conceitos: ['x'], modo: 'caso', correto: true, dicas: 0, segundos: 40, confianca: 2,
};

describe('reflexão como segundo evento', () => {
  // O acerto é gravado na hora (a aba pode fechar antes da reflexão); a reflexão vem depois, como outro evento.
  const resolvido = () => recordAnswer(emptyProgress(), { caseId: 'n1', correct: true, hintsUsed: 0, evento: acerto }, at(10));

  it('grava a reflexão como evento próprio, ligado ao caso, sem mexer no acerto', () => {
    const p = recordReflection(resolvido(), acerto, 'Porque NULL não é igual a nada', at(10, 500));
    expect(p.events).toHaveLength(2);
    expect(p.events[0]).toEqual(acerto);
    expect(p.events[1]).toMatchObject({ caseId: 'n1', modo: 'reflexao', reflexao: 'Porque NULL não é igual a nada', conceitos: ['x'] });
    expect(p.events[1].confianca).toBeUndefined();
    expect(eventId(p.events[1])).not.toBe(eventId(acerto));
  });
  it('no mesmo milissegundo do acerto, o id ainda é outro', () => {
    const p = recordReflection(resolvido(), acerto, 'x', at(10));
    expect(new Set(p.events.map(eventId)).size).toBe(2);
  });
  it('reflexão não conta como resposta: calibração, acerto por conceito, sessão e resumo', () => {
    const p = recordReflection(resolvido(), acerto, 'x', at(11));
    expect(calibration(p)[2]).toMatchObject({ respostas: 1, acertos: 1 });
    expect(accuracyByConcept(p, [caso])).toEqual([{ conceito: 'x', respostas: 1, acertos: 1, taxa: 1 }]);
    const s = todaySession(p, TODAY, false, [caso]);
    expect(s.itens.find((i) => i.caseId === 'n1')).toMatchObject({ done: true, correct: true });
    expect(sessionSummary(s, p, TODAY, [caso]).conceitoMaisErrado).toBeNull();
  });
  it('no CSV, a linha da reflexão tem modo reflexao e os campos de resposta vazios', () => {
    const p = recordReflection(resolvido(), acerto, 'Porque sim', at(11));
    const linhas = exportEventsCsv(p).split('\r\n');
    expect(linhas[2]).toBe(`${at(11).toISOString()},n1,prever-saida,x,reflexao,,,,,,Porque sim,,,`);
  });
});

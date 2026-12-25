import { describe, expect, it } from 'vitest';
import type { Case, Tipo } from '../src/content/schema';
import { emptyProgress, recordEvent, recordResult, recordReview, type Progress, type ProgressEvent } from '../src/progress/model';
import { accuracyByConcept, casesPerDay, sessionSummary, todaySession } from '../src/progress/session';

const d = (s: string) => new Date(`${s}T12:00:00`);
const iso = (s: string, h = 12) => new Date(`${s}T${String(h).padStart(2, '0')}:00:00`).toISOString();
const mk = (id: string, tipo: Tipo, conceitos: string[], distrito = 1): Case => ({
  id, distrito, ordem: 1, titulo: id, tipo, conceitos, chefe: false, historia: '', pergunta: '', pistas: [],
  dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false, correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false },
  area: 'atendimento', dificuldade: 1, minutos: 8, pedirConfianca: false, porQue: {}, variantes: [], permiteDuckdb: false,
});
const ev = (caseId: string, at: string, correto: boolean, conceitos: string[], modo: ProgressEvent['modo'] = 'caso', extra: Partial<ProgressEvent> = {}): ProgressEvent =>
  ({ at, caseId, tipo: 'investigacao', conceitos, modo, correto, dicas: 0, segundos: 30, ...extra });

const TODAY = '2026-12-20';
const cases = [
  mk('r1', 'investigacao', ['x']), mk('r2', 'prever-saida', ['y']), mk('r3', 'achar-erro', ['x']), mk('r4', 'logica', ['z']),
  mk('n1', 'investigacao', ['x']), mk('n2', 'prever-saida', ['y']), mk('l1', 'logica', ['z']), mk('l2', 'logica', ['z']),
];
/** r1..r4 resolvidos com erro há 1 dia: as quatro revisões vencem hoje. */
function base(): Progress {
  let p = emptyProgress();
  for (const id of ['r1', 'r2', 'r3', 'r4']) {
    p = recordResult(p, id, { correct: false, hintsUsed: 0 }, d('2026-12-19'));
    p = recordResult(p, id, { correct: true, hintsUsed: 0 }, d('2026-12-19'));
  }
  return p;
}

describe('todaySession', () => {
  it('monta até 3 revisões intercaladas + 1 caso novo + 1 enigma de lógica', () => {
    const s = todaySession(base(), TODAY, false, cases);
    expect(s.itens.map((i) => i.kind)).toEqual(['revisao', 'revisao', 'revisao', 'novo', 'enigma']);
    const rev = s.itens.slice(0, 3).map((i) => i.caseId);
    expect(new Set(rev).size).toBe(3);
    // intercalada: os dois de conceito x (r1, r3) não ficam vizinhos
    expect(rev.join()).not.toMatch(/r1,r3|r3,r1/);
    expect(s.itens[3].caseId).toBe('n1');
    expect(s.itens[4].caseId).toBe('l1');
    expect(s.faltam).toBe(5);
    expect(s.concluida).toBe(false);
  });

  it('o caso novo nunca é de lógica, e o enigma é o primeiro de lógica pendente', () => {
    const s = todaySession(emptyProgress(), TODAY, false, [mk('l1', 'logica', ['z']), mk('n1', 'investigacao', ['x'])]);
    expect(s.itens).toEqual([
      { kind: 'novo', caseId: 'n1', done: false, correct: null },
      { kind: 'enigma', caseId: 'l1', done: false, correct: null },
    ]);
  });

  it('no modo leve: caso novo só dos que cabem no celular e revisões de investigação ficam para o computador', () => {
    const s = todaySession(base(), TODAY, true, cases);
    expect(s.itens.filter((i) => i.kind === 'revisao').map((i) => i.caseId)).not.toContain('r1');
    expect(s.paraComputador).toBe(1);
    expect(s.itens.find((i) => i.kind === 'novo')?.caseId).toBe('n2');
  });

  it('marca o que já foi feito hoje e mantém os mesmos itens', () => {
    const antes = todaySession(base(), TODAY, false, cases);
    const [a, b] = antes.itens;
    let p = recordReview(base(), a.caseId, true, d(TODAY));
    p = recordReview(p, b.caseId, false, d(TODAY));
    p = recordResult(p, 'n1', { correct: true, hintsUsed: 0 }, d(TODAY));
    const s = todaySession(p, TODAY, false, cases);
    expect(s.itens.map((i) => i.caseId)).toEqual(antes.itens.map((i) => i.caseId));
    expect(s.itens.map((i) => i.done)).toEqual([true, true, false, true, false]);
    expect(s.itens[0].correct).toBe(true);
    expect(s.itens[1].correct).toBe(false);
    expect(s.itens[3].correct).toBe(true);
    expect(s.faltam).toBe(2);
  });

  it('caso novo resolvido depois de errar conta como feito, mas não como acerto', () => {
    let p = recordResult(emptyProgress(), 'n1', { correct: false, hintsUsed: 0 }, d(TODAY));
    p = recordResult(p, 'n1', { correct: true, hintsUsed: 0 }, d(TODAY));
    const s = todaySession(p, TODAY, false, [mk('n1', 'investigacao', ['x']), mk('n2', 'investigacao', ['x'])]);
    expect(s.itens[0]).toEqual({ kind: 'novo', caseId: 'n1', done: true, correct: false });
  });

  it('usa o registro de eventos de hoje quando existe', () => {
    let p = recordReview(base(), 'r2', false, d(TODAY));
    p = recordEvent(p, ev('r2', iso(TODAY, 10), true, ['y'], 'revisao'));
    const s = todaySession(p, TODAY, false, cases);
    expect(s.itens.find((i) => i.caseId === 'r2')).toMatchObject({ done: true, correct: true });
  });

  it('termina quando tudo foi feito; sem nada pendente, a sessão fica vazia e concluída', () => {
    let p = base();
    for (const id of ['r1', 'r2', 'r3']) p = recordReview(p, id, true, d(TODAY));
    p = recordResult(p, 'n1', { correct: true, hintsUsed: 0 }, d(TODAY));
    p = recordResult(p, 'l1', { correct: true, hintsUsed: 0 }, d(TODAY));
    const s = todaySession(p, TODAY, false, cases);
    expect(s.itens).toHaveLength(5);
    expect(s.faltam).toBe(0);
    expect(s.concluida).toBe(true);
    const vazia = todaySession(emptyProgress(), TODAY, false, []);
    expect(vazia.itens).toEqual([]);
    expect(vazia.concluida).toBe(true);
  });

  it('não oferece caso de distrito bloqueado', () => {
    const s = todaySession(emptyProgress(), TODAY, false, [mk('n9', 'investigacao', ['x'], 2)]);
    expect(s.itens).toEqual([]);
  });
});

describe('sessionSummary', () => {
  it('conta acertos, acha o conceito que mais errou e a próxima revisão', () => {
    let p = base();
    p = recordReview(p, 'r1', true, d(TODAY));
    p = recordReview(p, 'r2', false, d(TODAY));
    p = recordReview(p, 'r3', true, d(TODAY));
    p = recordResult(p, 'n1', { correct: true, hintsUsed: 0 }, d(TODAY));
    p = recordResult(p, 'l1', { correct: false, hintsUsed: 0 }, d(TODAY));
    p = recordResult(p, 'l1', { correct: false, hintsUsed: 0 }, d(TODAY));
    p = recordResult(p, 'l1', { correct: true, hintsUsed: 0 }, d(TODAY));
    const s = todaySession(p, TODAY, false, cases);
    expect(sessionSummary(s, p, TODAY, cases)).toMatchObject({ dePrimeira: 3, feitos: 5, total: 5, casosResolvidos: 2, conceitoMaisErrado: 'z', proximaRevisao: TODAY });
  });

  it('com eventos de hoje, o conceito que mais errou vem deles', () => {
    let p = recordEvent(emptyProgress(), ev('n1', iso(TODAY, 9), false, ['x', 'y']));
    p = recordEvent(p, ev('n1', iso(TODAY, 10), false, ['x', 'y']));
    p = recordEvent(p, ev('n2', iso(TODAY, 11), false, ['y']));
    p = recordEvent(p, ev('n2', iso('2026-12-19'), false, ['x']));
    const s = todaySession(p, TODAY, false, cases);
    expect(sessionSummary(s, p, TODAY, cases).conceitoMaisErrado).toBe('y');
  });

  it('sem erros: o acerto de primeira também volta, com intervalo maior (3 dias)', () => {
    const p = recordResult(emptyProgress(), 'n1', { correct: true, hintsUsed: 0 }, d(TODAY));
    const s = todaySession(p, TODAY, false, cases);
    expect(sessionSummary(s, p, TODAY, cases)).toMatchObject({ conceitoMaisErrado: null, proximaRevisao: '2026-12-23' });
  });
  it('sem nada resolvido, sem revisão pendente', () => {
    const s = todaySession(emptyProgress(), TODAY, false, cases);
    expect(sessionSummary(s, emptyProgress(), TODAY, cases).proximaRevisao).toBeNull();
  });
  it('resposta revelada na múltipla escolha: o caso novo conta como feito, mas errado', () => {
    let p = recordResult(emptyProgress(), 'n1', { correct: false, hintsUsed: 0 }, d(TODAY));
    p = recordResult(p, 'n1', { correct: false, hintsUsed: 0, revelado: true }, d(TODAY));
    const s = todaySession(p, TODAY, false, [mk('n1', 'prever-saida', ['x']), mk('n2', 'prever-saida', ['x'])]);
    expect(s.itens[0]).toEqual({ kind: 'novo', caseId: 'n1', done: true, correct: false });
  });
});

describe('casesPerDay', () => {
  it('conta casos distintos por dia nos últimos 7 dias, do mais antigo para hoje', () => {
    let p = recordResult(emptyProgress(), 'a', { correct: true, hintsUsed: 0 }, d('2026-12-14'));
    p = recordResult(p, 'b', { correct: true, hintsUsed: 0 }, d(TODAY));
    p = recordResult(p, 'old', { correct: true, hintsUsed: 0 }, d('2026-12-01'));
    p = recordEvent(p, ev('b', iso(TODAY, 9), false, ['x']));
    p = recordEvent(p, ev('c', iso('2026-12-18'), true, ['x']));
    p = recordEvent(p, ev('c', iso('2026-12-18', 13), true, ['x']));
    const dias = casesPerDay(p, TODAY);
    expect(dias.map((x) => x.dia)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(dias.map((x) => x.casos)).toEqual([1, 0, 0, 0, 1, 0, 1]);
  });
});

describe('accuracyByConcept', () => {
  it('usa os eventos de um caso quando existem e, sem eles, o registro do caso', () => {
    let p = recordResult(emptyProgress(), 'r1', { correct: false, hintsUsed: 0 }, d(TODAY));
    p = recordResult(p, 'r1', { correct: true, hintsUsed: 0 }, d(TODAY));
    p = recordEvent(p, ev('n2', iso(TODAY, 9), false, ['y']));
    p = recordEvent(p, ev('n2', iso(TODAY, 10), true, ['y']));
    p = recordEvent(p, ev('n2', iso(TODAY, 11), true, ['y']));
    expect(accuracyByConcept(p, cases)).toEqual([
      { conceito: 'x', respostas: 2, acertos: 1, taxa: 0.5 },
      { conceito: 'y', respostas: 3, acertos: 2, taxa: 2 / 3 },
    ]);
  });
  it('sem histórico, lista vazia', () => {
    expect(accuracyByConcept(emptyProgress(), cases)).toEqual([]);
  });
});

import { calibration, recordAnswer } from '../src/progress/model';

describe('revisão: só a primeira resposta conta', () => {
  const resposta = (p: Progress, correct: boolean, h: number, jaRespondeu: boolean) => recordAnswer(p, {
    caseId: 'r2', correct, hintsUsed: 0, review: { variante: 0, jaRespondeu },
    evento: ev('r2', iso(TODAY, h), correct, ['y'], 'revisao', { confianca: 2 }),
  }, new Date(iso(TODAY, h)));

  it('errar e depois acertar grava um evento só (o erro), e a sessão marca erro', () => {
    const p = resposta(resposta(base(), false, 10, false), true, 11, true);
    expect(p.events.filter((e) => e.modo === 'revisao')).toHaveLength(1);
    expect(p.events[0].correto).toBe(false);
    expect(p.reviews.r2.step).toBe(0);
    expect(todaySession(p, TODAY, false, cases).itens.find((i) => i.caseId === 'r2')).toMatchObject({ done: true, correct: false });
    expect(calibration(p)[2]).toMatchObject({ respostas: 1, acertos: 0 });
    expect(accuracyByConcept(p, cases).find((a) => a.conceito === 'y')).toMatchObject({ respostas: 1, acertos: 0 });
  });
  it('fora da revisão, toda tentativa vira evento', () => {
    let p = recordAnswer(emptyProgress(), { caseId: 'n1', correct: false, hintsUsed: 0, evento: ev('n1', iso(TODAY, 10), false, ['x']) }, new Date(iso(TODAY, 10)));
    p = recordAnswer(p, { caseId: 'n1', correct: true, hintsUsed: 0, evento: ev('n1', iso(TODAY, 11), true, ['x']) }, new Date(iso(TODAY, 11)));
    expect(p.events).toHaveLength(2);
    expect(p.records.n1).toMatchObject({ solved: true, wrongAttempts: 1 });
  });
  it('com dois eventos de revisão no dia (dados antigos ou outro aparelho), vale o primeiro', () => {
    let p = recordReview(base(), 'r2', false, d(TODAY));
    p = recordEvent(p, ev('r2', iso(TODAY, 10), false, ['y'], 'revisao'));
    p = recordEvent(p, ev('r2', iso(TODAY, 11), true, ['y'], 'revisao'));
    expect(todaySession(p, TODAY, false, cases).itens.find((i) => i.caseId === 'r2')).toMatchObject({ done: true, correct: false });
  });
});

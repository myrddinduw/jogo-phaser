import { describe, expect, it } from 'vitest';
import { allCases } from '../src/content/index';
import {
  emptyProgress, isDistrictUnlocked, masteredConcepts, recordResult, recordReview, stars, type CaseRecord, type Progress,
} from '../src/progress/model';
import { comoAbrirDistrito, textoComoAbrir } from '../src/progress/desbloqueio';
import { mergeProgress, mergeRecord } from '../src/progress/sync';

const cases = allCases();
const d1 = cases.filter((c) => c.distrito === 1);
const comQualidade = d1.filter((c) => c.conceitos.includes('qualidade-dados'));

/** Todo o D1 resolvido limpo, menos `comDica`, resolvido com 1 dica. */
function d1ComUmaDica(comDica: string): Progress {
  let p = emptyProgress();
  const now = new Date('2026-12-01T12:00:00');
  for (const c of d1) p = recordResult(p, c.id, { correct: true, hintsUsed: c.id === comDica ? 1 : 0, errosTolerados: 2 }, now);
  return p;
}

describe('1. distrito não tranca para sempre: revisão certa conta para o domínio', () => {
  const alvo = comQualidade[0].id;

  it('qualidade-dados tem exatamente 3 casos (o cenário que travava)', () => {
    expect(comQualidade.length).toBe(3);
  });

  it('1 dica num dos 3 casos: D2 trancado até a revisão certa desse caso; as estrelas não mudam', () => {
    let p = d1ComUmaDica(alvo);
    expect(masteredConcepts(p, cases).has('qualidade-dados')).toBe(false);
    expect(isDistrictUnlocked(2, p, cases)).toBe(false);
    const estrelas = stars(p.records[alvo]);
    p = recordReview(p, alvo, true, new Date('2026-12-02T12:00:00'), 0, 2);
    expect(masteredConcepts(p, cases).has('qualidade-dados')).toBe(true);
    expect(isDistrictUnlocked(2, p, cases)).toBe(true);
    expect(stars(p.records[alvo])).toBe(estrelas);
  });

  it('revisão com "Chute" ou errada não conta', () => {
    let p = d1ComUmaDica(alvo);
    p = recordReview(p, alvo, true, new Date('2026-12-02T12:00:00'), 0, 0);
    p = recordReview(p, alvo, false, new Date('2026-12-03T12:00:00'), 0, 2);
    expect(masteredConcepts(p, cases).has('qualidade-dados')).toBe(false);
  });

  it('o acerto da revisão viaja na mescla (comutativa, guarda o mais antigo)', () => {
    const base = d1ComUmaDica(alvo);
    const a = recordReview(base, alvo, true, new Date('2026-12-02T12:00:00'), 0, 2);
    const b = recordReview(base, alvo, true, new Date('2026-12-05T12:00:00'), 0, 2);
    const m = mergeProgress(a, base);
    expect(masteredConcepts(m, cases).has('qualidade-dados')).toBe(true);
    expect(mergeProgress(base, a)).toEqual(m);
    expect(mergeRecord(a.records[alvo], b.records[alvo])).toEqual(mergeRecord(b.records[alvo], a.records[alvo]));
    expect(mergeRecord(a.records[alvo], b.records[alvo])!.revisaoLimpaEm).toBe(a.records[alvo].revisaoLimpaEm);
  });

  it('textoComoAbrir diz quais conceitos faltam e aponta o nivelamento do distrito', () => {
    const p = recordResult(d1ComUmaDica(alvo), alvo, { correct: true, hintsUsed: 0 }, new Date());
    const info = comoAbrirDistrito(2, p, cases)!;
    expect(info.faltam).toEqual(['qualidade-dados']);
    const t = textoComoAbrir(info);
    expect(t).toContain('Falta: Caçar dados impossíveis');
    expect(t).toContain('Nivelamento da Agência Central');
  });
});

describe('2. sincronizar não tira estrelas', () => {
  const cel: CaseRecord = { caseId: 'd1-03', solved: false, hintsUsed: 0, wrongAttempts: 1, updatedAt: '2026-12-01T10:00:00.000Z', errosTolerados: 0, versaoRegra: 2 };
  const pc: CaseRecord = { caseId: 'd1-03', solved: true, hintsUsed: 0, wrongAttempts: 2, updatedAt: '2026-12-02T10:00:00.000Z', solvedAt: '2026-12-02T10:00:00.000Z', errosTolerados: 2, versaoRegra: 2 };

  it('celular (achar-erro tolera 0, não resolvido) + computador (tolera 2, 3 ★): continua 3 ★, nos dois sentidos', () => {
    expect(stars(pc)).toBe(3);
    expect(stars(mergeRecord(cel, pc))).toBe(3);
    expect(mergeRecord(pc, cel)).toEqual(mergeRecord(cel, pc));
  });

  it('os dois resolvidos: vale a tolerância que não regride; idempotente', () => {
    const celResolvido: CaseRecord = { ...cel, solved: true, solvedAt: '2026-12-01T10:00:00.000Z', wrongAttempts: 0 };
    const m = mergeRecord(celResolvido, pc)!;
    expect(stars(m)).toBe(3);
    expect(mergeRecord(pc, celResolvido)).toEqual(m);
    expect(mergeRecord(m, pc)).toEqual(m);
  });
});

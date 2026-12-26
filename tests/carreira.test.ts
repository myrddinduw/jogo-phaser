import { describe, expect, it } from 'vitest';
import { allCases, casesOfDistrict } from '../src/content';
import {
  concluirPromocao, estadoDaCarreira, faseDaCarreira, FASES, PROMOCOES, promocaoPendente,
} from '../src/progress/carreira';
import { emptyProgress, registrarCartaoTecnico, tecId, withPlacement, type Progress } from '../src/progress/model';

const cases = allCases();
const agora = new Date('2026-12-26T12:00:00Z');
const conceitosDe = (...ds: number[]) => [...new Set(ds.flatMap((n) => casesOfDistrict(n).flatMap((c) => c.conceitos)))];
const resolver = (p: Progress, id: string): Progress => ({
  ...p, records: { ...p.records, [id]: { caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: agora.toISOString(), updatedAt: agora.toISOString() } },
});
/** D1, D2 e D3 dominados pelo nivelamento, com os chefes do D1, D2 e D3 resolvidos. */
const ateD3 = (): Progress => {
  let p = withPlacement(emptyProgress(), conceitosDe(1, 2, 3), agora);
  for (const id of ['d1-15', 'd2-18', 'd3-18']) p = resolver(p, id);
  return p;
};

describe('carreira calculada', () => {
  it('FASES e PROMOCOES seguem o plano', () => {
    expect(FASES.map((f) => [f.fase, f.cargo, f.selo, f.abreComDistrito])).toEqual([
      [1, 'Estágio em Dados', 'TREINAMENTO', null],
      [2, 'Estágio em Dados', 'HOMOLOGAÇÃO', 3],
      [3, 'Analista de Dados Júnior', 'PORTAL DE DADOS', 4],
      [4, 'Analista de Dados Júnior', 'PORTAL DE DADOS', 6],
      [5, 'Analista de Dados Pleno', 'PRODUÇÃO SOMENTE LEITURA', 10],
      [6, 'Cientista de Dados Pleno', 'PRODUÇÃO SOMENTE LEITURA', 12],
    ]);
    expect(PROMOCOES).toEqual([{ id: 'promocao-1', aoChegarNaFase: 3 }, { id: 'promocao-2', aoChegarNaFase: 5 }]);
  });

  it('sem progresso: fase 1, Estágio em Dados, TREINAMENTO, sem promoção', () => {
    const e = estadoDaCarreira(emptyProgress(), cases);
    expect(e.fase).toBe(1);
    expect(e.cargo).toBe('Estágio em Dados');
    expect(e.selo).toBe('TREINAMENTO');
    expect(e.promocaoPendente).toBeNull();
    expect(promocaoPendente(emptyProgress(), cases)).toBeNull();
  });

  it('D2 dominado e d2-18 resolvido: fase 2, HOMOLOGAÇÃO', () => {
    let p = withPlacement(emptyProgress(), conceitosDe(1, 2), agora);
    p = resolver(resolver(p, 'd1-15'), 'd2-18');
    const e = estadoDaCarreira(p, cases);
    expect(e.fase).toBe(2);
    expect(e.cargo).toBe('Estágio em Dados');
    expect(e.selo).toBe('HOMOLOGAÇÃO');
    expect(e.promocaoPendente).toBeNull();
  });

  it('D2 dominado sem o chefe: continua na fase 1', () => {
    const p = resolver(withPlacement(emptyProgress(), conceitosDe(1, 2), agora), 'd1-15');
    expect(faseDaCarreira(p, cases)).toBe(1);
  });

  it('D3 dominado e d3-18 resolvido: fase 3, Analista de Dados Júnior, promoção promocao-1 pendente', () => {
    const e = estadoDaCarreira(ateD3(), cases);
    expect(e.fase).toBe(3);
    expect(e.cargo).toBe('Analista de Dados Júnior');
    expect(e.selo).toBe('PORTAL DE DADOS');
    expect(e.promocaoPendente).toBe('promocao-1');
  });

  it('a fase não pula: D3 dominado sem a fase 2 completa fica na fase 1', () => {
    let p = withPlacement(emptyProgress(), conceitosDe(1, 2, 3), agora);
    p = resolver(resolver(p, 'd1-15'), 'd3-18');
    expect(faseDaCarreira(p, cases)).toBe(1);
    expect(promocaoPendente(p, cases)).toBeNull();
  });

  it('promoção vista não volta; concluir duas vezes dá o mesmo progresso', () => {
    const uma = concluirPromocao(ateD3(), 'promocao-1', ['sql-count', 'sql-null'], agora);
    expect(uma.promocoesVistas).toEqual(['promocao-1']);
    expect(promocaoPendente(uma, cases)).toBeNull();
    expect(estadoDaCarreira(uma, cases).fase).toBe(3);
    const duas = concluirPromocao(uma, 'promocao-1', ['sql-count', 'sql-null'], new Date('2026-12-27T12:00:00Z'));
    expect(duas).toEqual(uma);
  });

  it('concluirPromocao põe só os cartões novos na revisão e não mexe nos que já estão', () => {
    let p = registrarCartaoTecnico(ateD3(), 'sql-count', false, new Date('2026-12-20T12:00:00Z'));
    p = registrarCartaoTecnico(p, 'sql-count', true, new Date('2026-12-21T12:00:00Z'));
    p = registrarCartaoTecnico(p, 'sql-count', true, new Date('2026-12-24T12:00:00Z'));
    const antes = p.reviews[tecId('sql-count')];
    expect(antes.step).toBe(2);
    const m = concluirPromocao(p, 'promocao-1', ['sql-count', 'sql-null'], agora);
    expect(m.reviews[tecId('sql-count')]).toEqual(antes);
    expect(m.reviews[tecId('sql-null')]).toMatchObject({ step: 0, due: '2026-12-27' });
    expect(m.records).toEqual(p.records);
  });

  it('proxima diz o que falta para a fase seguinte', () => {
    expect(estadoDaCarreira(emptyProgress(), cases).proxima).toMatchObject({ distrito: 3, aberto: false });
    const fase2 = resolver(resolver(withPlacement(emptyProgress(), conceitosDe(1, 2), agora), 'd1-15'), 'd2-18');
    expect(estadoDaCarreira(fase2, cases).proxima).toMatchObject({ distrito: 4, anterior: 3, chefeResolvido: false, aberto: false });
  });
});

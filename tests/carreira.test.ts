import { describe, expect, it } from 'vitest';
import { allCases, casesOfDistrict } from '../src/content';
import {
  comoAbrirMissoes, concluirPromocao, estadoDaCarreira, missoesAbertas, faseDaCarreira, FASES, PROMOCOES, passagemDaFase, promocaoPendente, type Fase,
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

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
describe('carreira calculada', () => {
  it('FASES e PROMOCOES seguem o plano', () => {
    expect(FASES.map((f) => [f.fase, f.cargo, f.selo, f.abreComDistrito])).toEqual([
      [1, 'Estágio em Dados', 'TREINAMENTO', null],
      [2, 'Estágio em Dados', 'HOMOLOGAÇÃO', 3],
      [3, 'Analista de Dados Júnior', 'PRODUÇÃO · LEITURA', 4],
      [4, 'Analista de Dados Júnior', 'PRODUÇÃO · LEITURA', 6],
      [5, 'Analista de Dados Pleno', 'PRODUÇÃO · LEITURA', 10],
      [6, 'Cientista de Dados Pleno', 'PRODUÇÃO · LEITURA', 12],
    ]);
    expect(PROMOCOES).toEqual([{ id: 'promocao-1', aoChegarNaFase: 3 }, { id: 'promocao-2', aoChegarNaFase: 5 }]);
  });

  it('passagens: efetivação na fase 3, promoção na 5 e mudança de trilha na 6, sem lei nem prazo', () => {
    expect(FASES.map((f) => f.passagem)).toEqual([
      null, null,
      'Efetivação: você sai do estágio e passa a Analista de Dados Júnior.',
      null,
      'Promoção: de Analista de Dados Júnior a Analista de Dados Pleno.',
      'Mudança de trilha: de Analista de Dados Pleno a Cientista de Dados Pleno.',
    ]);
    expect(FASES[5].passagem).not.toMatch(/promo/i);
    for (const f of FASES) if (f.passagem) expect(f.passagem).not.toMatch(/\blei\b|\d|\bano|\bmes|prazo/i);
    expect([1, 2, 3, 4, 5, 6].map((f) => passagemDaFase(f as Fase))).toEqual([
      null, null, FASES[2].passagem, FASES[2].passagem, FASES[4].passagem, FASES[5].passagem,
    ]);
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
    expect(e.selo).toBe('PRODUÇÃO · LEITURA');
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

import { comoAbrirDistrito, textoComoAbrir } from '../src/progress/desbloqueio';

describe('desbloqueio das missões (Portal de Dados)', () => {
  const nD3 = conceitosDe(3).length;
  const chefeD3 = casesOfDistrict(3).find((c) => c.chefe)!;
  /** D1 e D2 completos (fase 2) e, do D3, só os conceitos pedidos e, se `chefe`, o d3-18. */
  const fase2Com = (conceitosD3: string[], chefe: boolean): Progress => {
    let p = withPlacement(emptyProgress(), [...conceitosDe(1, 2), ...conceitosD3], agora);
    p = resolver(resolver(p, 'd1-15'), 'd2-18');
    return chefe ? resolver(p, 'd3-18') : p;
  };

  it('missoesAbertas: falso sem o D3; verdadeiro com D3 dominado e d3-18, sem ver a promoção', () => {
    expect(missoesAbertas(emptyProgress(), cases)).toBe(false);
    expect(missoesAbertas(fase2Com([], false), cases)).toBe(false);
    expect(missoesAbertas(fase2Com(conceitosDe(3), false), cases)).toBe(false);
    const p = ateD3();
    expect(p.promocoesVistas ?? []).toEqual([]);
    expect(missoesAbertas(p, cases)).toBe(true);
    // D3 dominado sem a fase 2 completa: a fase não pula, o Portal continua fechado.
    const pulando = resolver(resolver(withPlacement(emptyProgress(), conceitosDe(1, 2, 3), agora), 'd1-15'), 'd3-18');
    expect(missoesAbertas(pulando, cases)).toBe(false);
  });

  it('comoAbrirMissoes: textos dos três casos', () => {
    const tudo = comoAbrirMissoes(fase2Com([], false), cases);
    expect(tudo.aberto).toBe(false);
    expect(tudo.texto).toMatch(new RegExp(`^${esc(`Para abrir o Portal de Dados: domine os ${nD3} conceitos da Câmara de Compensação (0/${nD3}) e resolva 🎯 ${chefeD3.titulo}`)}\\. Faltam?: `));
    expect(tudo.fracao).toBe(0);
    const soChefe = comoAbrirMissoes(fase2Com(conceitosDe(3), false), cases);
    expect(soChefe.texto).toBe(`Para abrir o Portal de Dados: resolva 🎯 ${chefeD3.titulo} (conceitos da Câmara de Compensação: ${nD3}/${nD3} ✓)`);
    expect(soChefe.fracao).toBeCloseTo(nD3 / (nD3 + 1));
    const soConceitos = comoAbrirMissoes(fase2Com([], true), cases);
    expect(soConceitos.texto).toMatch(new RegExp(`^${esc(`Para abrir o Portal de Dados: domine os ${nD3} conceitos da Câmara de Compensação (0/${nD3}) · 🎯 ${chefeD3.titulo} ✓`)}\\. Faltam?: `));
    expect(comoAbrirMissoes(ateD3(), cases)).toEqual({ aberto: true, texto: 'O Portal de Dados está aberto.', fracao: 1 });
  });

  it('comoAbrirMissoes sem progresso aponta o que falta antes (a Tesouraria), nunca diz aberto', () => {
    const r = comoAbrirMissoes(emptyProgress(), cases);
    expect(r.aberto).toBe(false);
    expect(r.texto.startsWith('Para abrir o Portal de Dados: domine os ')).toBe(true);
    expect(r.texto).toContain('da Tesouraria');
    // D3 dominado sem a fase 2: o que falta é a Tesouraria, não o D3.
    const pulando = resolver(resolver(withPlacement(emptyProgress(), conceitosDe(1, 3), agora), 'd1-15'), 'd3-18');
    const t = comoAbrirMissoes(pulando, cases);
    expect(t.aberto).toBe(false);
    expect(t.texto).toContain('da Tesouraria');
  });

  it('textoComoAbrir sem alvo continua igual; com alvo troca só o nome', () => {
    const info = comoAbrirDistrito(4, fase2Com([], false), cases)!;
    expect(textoComoAbrir(info)).toMatch(new RegExp(`^${esc(`Para abrir o Arquivo Morto: domine os ${nD3} conceitos da Câmara de Compensação (0/${nD3}) e resolva 🎯 ${chefeD3.titulo}`)}\\. Faltam?: `));
    expect(textoComoAbrir(info, { nome: 'Sala Nova', feminino: true })).toMatch(new RegExp(`^${esc(`Para abrir a Sala Nova: domine os ${nD3} conceitos da Câmara de Compensação (0/${nD3}) e resolva 🎯 ${chefeD3.titulo}`)}\\. Faltam?: `));
    const aberto = comoAbrirDistrito(4, ateD3(), cases)!;
    expect(textoComoAbrir(aberto)).toBe('O Arquivo Morto está aberto.');
    expect(textoComoAbrir(aberto, { nome: 'Sala Nova', feminino: true })).toBe('A Sala Nova está aberta.');
  });
});

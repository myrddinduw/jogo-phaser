import { describe, expect, it } from 'vitest';
import { allCases, casesOfDistrict } from '../../src/content';
import { andaresDoPredio } from '../../src/os/predio/andares';
import { tituloDoRelatorio, linhaDeCarreira } from '../../src/os/relatorio/textosDoRelatorio';
import { estadoDaCarreira } from '../../src/progress/carreira';
import { consolidatedDistricts, emptyProgress, withPlacement, type Progress } from '../../src/progress/model';
import type { SessionItem, TodaySession } from '../../src/progress/session';

const cases = allCases();
const conceitosDe = (n: number) => [...new Set(casesOfDistrict(n).flatMap((c) => c.conceitos))];
const resolver = (p: Progress, id: string, quando: Date): Progress => ({
  ...p, records: { ...p.records, [id]: { caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: quando.toISOString(), updatedAt: quando.toISOString() } },
});

describe('Prédio Aurora: andares', () => {
  it('sem progresso: andar 1 aberto, 2 trancado com o que falta, 3 trancado, 4 a 13 em obras', () => {
    const a = andaresDoPredio(emptyProgress(), cases);
    expect(a.map((x) => x.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(a[0]).toMatchObject({ estado: 'aberto', nome: 'Agência Central', comoAbrir: null, conceitosDominados: 0, resolvidos: 0 });
    expect(a[0].casos).toBe(casesOfDistrict(1).length);
    expect(a[0].conceitos).toBe(conceitosDe(1).length);
    expect(a[1].estado).toBe('trancado');
    expect(a[1].comoAbrir).toMatch(/^Para abrir a Tesouraria: domine os \d+ conceitos da Agência Central \(0\/\d+\) e resolva 🎯 /);
    expect(a[2].estado).toBe('trancado');
    for (const x of a.slice(3)) expect(x).toMatchObject({ estado: 'em-obras', casos: 0, conceitos: 0, comoAbrir: null });
  });

  it('D1 dominado e d1-15 resolvido: andar 2 abre', () => {
    const agora = new Date('2026-12-26T12:00:00Z');
    const p = resolver(withPlacement(emptyProgress(), conceitosDe(1), agora), 'd1-15', agora);
    const a = andaresDoPredio(p, cases);
    expect(a[0]).toMatchObject({ estado: 'aberto', conceitosDominados: conceitosDe(1).length, resolvidos: 1 });
    expect(a[1]).toMatchObject({ estado: 'aberto', comoAbrir: null });
    expect(a[2].estado).toBe('trancado');
  });

  it('consolidado segue consolidatedDistricts', () => {
    const dominio = new Date('2026-12-10T12:00:00');
    let p = withPlacement(emptyProgress(), conceitosDe(1), dominio);
    expect(andaresDoPredio(p, cases).some((x) => x.consolidado)).toBe(false);
    for (const c of casesOfDistrict(1)) p = resolver(p, c.id, new Date('2026-12-20T12:00:00'));
    const esperado = consolidatedDistricts(p, cases);
    expect(esperado.has(1)).toBe(true);
    expect(andaresDoPredio(p, cases).filter((x) => x.consolidado).map((x) => x.numero)).toEqual([...esperado].sort((x, y) => x - y));
  });
});

describe('Relatório do expediente', () => {
  const item = (done: boolean): SessionItem => ({ kind: 'novo', caseId: 'd1-01', done, correct: done ? true : null });
  const sessao = (itens: SessionItem[]): TodaySession => ({
    itens, faltam: itens.filter((i) => !i.done).length, paraComputador: 0, concluida: itens.every((i) => i.done),
  });
  it('tituloDoRelatorio: concluído, faltam 3 itens, falta 1 item', () => {
    expect(tituloDoRelatorio(sessao([item(true), item(true)]))).toBe('Relatório do expediente: concluído ✓');
    expect(tituloDoRelatorio(sessao([item(true), item(false), item(false), item(false)]))).toBe('Expediente em andamento: faltam 3 itens');
    expect(tituloDoRelatorio(sessao([item(true), item(false)]))).toBe('Expediente em andamento: falta 1 item');
  });
  it('linha de carreira: cargo, selo e o que falta para a fase seguinte', () => {
    expect(linhaDeCarreira(estadoDaCarreira(emptyProgress(), cases)))
      .toMatch(/^Estágio em Dados · TREINAMENTO · Próxima fase: Para abrir a Câmara de Compensação: /);
    expect(linhaDeCarreira({ fase: 6, cargo: 'Cientista de Dados Pleno', selo: 'PRODUÇÃO SOMENTE LEITURA', promocaoPendente: null, proxima: null }))
      .toBe('Cientista de Dados Pleno · PRODUÇÃO SOMENTE LEITURA');
  });
});

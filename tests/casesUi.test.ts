import { describe, expect, it } from 'vitest';
import { allSelecaoCases, type SelecaoCase } from '../src/selecao/cases';
import {
  avancar, carregarEstado, caseIdEtapa, chaveEstado, concluirEtapa, etapaInicial, etapasFeitasPorEventos, lerNumero,
  estadoAoAbrir, juntarEventos, novoEstado, recomecado, responder, salvarEstado, situacao, type EstadoCase,
} from '../src/selecao/casesUi';
import type { ProgressEvent } from '../src/progress/model';

class Mem {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const quebrado = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };

const c: SelecaoCase = allSelecaoCases()[0]; // telecom: pedido, estrutura, estimativa, sql, indicadores, recomendacao
const AGORA = new Date('2026-12-21T10:00:00Z');
const feitas = (e: EstadoCase, ...is: number[]) => is.reduce((x, i) => concluirEtapa(x, i), e);

describe('lerNumero', () => {
  it('aceita vírgula ou ponto como decimal', () => {
    expect(lerNumero('90')).toBe(90);
    expect(lerNumero('2,5')).toBe(2.5);
    expect(lerNumero('2.5')).toBe(2.5);
    expect(lerNumero(' 0,125 ')).toBe(0.125);
    expect(lerNumero('-3')).toBe(-3);
  });
  it('separador de milhar no jeito brasileiro', () => {
    expect(lerNumero('1.500')).toBe(1500);
    expect(lerNumero('1.500,75')).toBe(1500.75);
    expect(lerNumero('1.234.567')).toBe(1234567);
    expect(lerNumero('1 500')).toBe(1500);
  });
  it('ignora unidade e símbolo em volta', () => {
    expect(lerNumero('25%')).toBe(25);
    expect(lerNumero('R$ 600')).toBe(600);
    expect(lerNumero('90 clientes')).toBe(90);
  });
  it('recusa o que não é número', () => {
    for (const t of ['', '   ', 'abc', '1,2,3', '1..2', ',', '-', '1-2', '12abc34']) expect(lerNumero(t)).toBeNull();
  });
});

describe('andar entre as etapas', () => {
  it('começa na primeira etapa, nada feito', () => {
    const e = novoEstado(c, AGORA);
    expect(e).toMatchObject({ caseId: c.id, atual: 0, inicio: AGORA.toISOString(), finalRegistrado: false });
    expect(e.feitas).toEqual([false, false, false, false, false, false]);
    expect(etapaInicial(c, e, false)).toBe(0);
  });
  it('concluir não muda a etapa mostrada; avançar vai para a próxima não feita', () => {
    let e = concluirEtapa(novoEstado(c, AGORA), 0);
    expect(e.feitas[0]).toBe(true);
    expect(e.atual).toBe(0);
    e = avancar(c, e, false);
    expect(e.atual).toBe(1);
  });
  it('no computador, a etapa SQL vem na ordem', () => {
    const e = avancar(c, { ...feitas(novoEstado(c, AGORA), 0, 1, 2), atual: 2 }, false);
    expect(e.atual).toBe(3);
  });
  it('no modo leve, avançar também mostra a etapa SQL (que pede o computador), e pular segue para a seguinte', () => {
    const e = avancar(c, { ...feitas(novoEstado(c, AGORA), 0, 1, 2), atual: 2 }, true);
    expect(e.atual).toBe(3);
    const depois = avancar(c, e, true);
    expect(depois.atual).toBe(4);
  });
  it('no fim, avançar vai para -1; no modo leve, a SQL pendente não prende', () => {
    const tudo = feitas(novoEstado(c, AGORA), 0, 1, 2, 3, 4, 5);
    expect(avancar(c, { ...tudo, atual: 5 }, false).atual).toBe(-1);
    const semSql = { ...feitas(novoEstado(c, AGORA), 0, 1, 2, 4, 5), atual: 5 };
    expect(avancar(c, semSql, true).atual).toBe(-1);
    expect(avancar(c, semSql, false).atual).toBe(3);
  });
  it('ao reabrir: etapa salva se ainda não feita; senão a primeira que falta', () => {
    expect(etapaInicial(c, { ...feitas(novoEstado(c, AGORA), 0), atual: 0 }, false)).toBe(1);
    expect(etapaInicial(c, { ...novoEstado(c, AGORA), atual: 2 }, false)).toBe(2);
    // No computador, a SQL que ficou para depois volta a ser a etapa da vez.
    expect(etapaInicial(c, { ...feitas(novoEstado(c, AGORA), 0, 1, 2, 4, 5), atual: -1 }, false)).toBe(3);
    expect(etapaInicial(c, { ...feitas(novoEstado(c, AGORA), 0, 1, 2, 4, 5), atual: -1 }, true)).toBe(-1);
    expect(etapaInicial(c, { ...novoEstado(c, AGORA), atual: 99 }, false)).toBe(0);
  });
  it('situação do case', () => {
    expect(situacao(c, novoEstado(c, AGORA))).toBe('andamento');
    expect(situacao(c, feitas(novoEstado(c, AGORA), 0, 1, 2, 4, 5))).toBe('falta-computador');
    expect(situacao(c, feitas(novoEstado(c, AGORA), 0, 1, 2, 3, 4, 5))).toBe('resolvido');
  });
  it('responder guarda a resposta da etapa sem mexer nas outras', () => {
    let e = responder(novoEstado(c, AGORA), 2, { texto: '90' });
    e = responder(e, 2, { erradas: [1] });
    e = responder(e, 5, { texto: 'Recomendo.' });
    expect(e.respostas[2]).toEqual({ texto: '90', erradas: [1] });
    expect(e.respostas[5]).toEqual({ texto: 'Recomendo.' });
  });
});

describe('estado salvo (sessionStorage)', () => {
  it('ida e volta', () => {
    const s = new Mem();
    const e = responder(feitas(novoEstado(c, AGORA), 0, 1), 2, { texto: '1,5' });
    salvarEstado(s, e);
    expect(s.m.has(chaveEstado(c.id))).toBe(true);
    expect(carregarEstado(s, c)).toEqual(e);
  });
  it('sem nada salvo, ou salvo quebrado ou de outro formato: null', () => {
    const s = new Mem();
    expect(carregarEstado(s, c)).toBeNull();
    s.setItem(chaveEstado(c.id), '{quebrado');
    expect(carregarEstado(s, c)).toBeNull();
    s.setItem(chaveEstado(c.id), JSON.stringify({ ...novoEstado(c, AGORA), feitas: [true] }));
    expect(carregarEstado(s, c)).toBeNull();
    s.setItem(chaveEstado(c.id), JSON.stringify({ ...novoEstado(c, AGORA), caseId: 'outro' }));
    expect(carregarEstado(s, c)).toBeNull();
  });
  it('armazenamento que falha não quebra', () => {
    expect(() => salvarEstado(quebrado, novoEstado(c, AGORA))).not.toThrow();
    expect(carregarEstado(quebrado, c)).toBeNull();
    expect(() => salvarEstado(undefined, novoEstado(c, AGORA))).not.toThrow();
    expect(carregarEstado(undefined, c)).toBeNull();
  });
});

describe('progresso pelos eventos', () => {
  const ev = (caseId: string, correto: boolean, modo: ProgressEvent['modo'] = 'case'): ProgressEvent => ({
    at: '2026-12-21T10:00:00Z', caseId, tipo: 'x', conceitos: [], modo, correto, dicas: 0, segundos: 1,
  });
  it('caseId de etapa começa em 1', () => {
    expect(caseIdEtapa(c, 0)).toBe(`${c.id}#1`);
    expect(caseIdEtapa(c, 5)).toBe(`${c.id}#6`);
  });
  it('etapa feita = algum evento certo do case naquela etapa', () => {
    const eventos = [
      ev(`${c.id}#1`, true), ev(`${c.id}#2`, false), ev(`${c.id}#4`, false), ev(`${c.id}#4`, true),
      ev(`${c.id}#3`, true, 'caso'), ev(`outro#5`, true),
    ];
    expect(etapasFeitasPorEventos(c, eventos)).toEqual([true, false, false, true, false, false]);
  });
});

describe('case começado em outro aparelho (estado pelos eventos)', () => {
  const ev = (caseId: string, correto: boolean): ProgressEvent => ({
    at: '2026-12-20T10:00:00.000Z', caseId, tipo: 'x', conceitos: [c.setor], modo: 'case', correto, dicas: 0, segundos: 5,
  });
  // No celular: todas as etapas menos a SQL (índice 3).
  const doCelular = [0, 1, 2, 4, 5].map((i) => ev(caseIdEtapa(c, i), true));

  it('sem estado salvo, monta as etapas feitas pelos eventos e abre a primeira que falta', () => {
    const e = estadoAoAbrir(c, new Mem(), doCelular, false, AGORA);
    expect(e.feitas).toEqual([true, true, true, false, true, true]);
    expect(e.atual).toBe(3);
    expect(e.finalRegistrado).toBe(false);
    expect(situacao(c, e)).toBe('falta-computador');
    // completar a última etapa que faltava resolve o case (a tela grava o evento final)
    expect(situacao(c, concluirEtapa(e, 3))).toBe('resolvido');
  });

  it('no modo leve, só faltando a SQL, abre no fim pedindo o computador', () => {
    const e = estadoAoAbrir(c, undefined, doCelular, true, AGORA);
    expect(e.atual).toBe(-1);
    expect(situacao(c, e)).toBe('falta-computador');
  });

  it('case já resolvido em outro aparelho não grava o evento final de novo', () => {
    const tudo = [...doCelular, ev(caseIdEtapa(c, 3), true), ev(c.id, true)];
    const e = estadoAoAbrir(c, new Mem(), tudo, false, AGORA);
    expect(situacao(c, e)).toBe('resolvido');
    expect(e.finalRegistrado).toBe(true);
  });

  it('estado salvo neste aparelho ganha as etapas feitas em outro; eventos errados não contam', () => {
    const m = new Mem();
    salvarEstado(m, responder({ ...concluirEtapa(novoEstado(c, AGORA), 0), atual: 1 }, 2, { texto: '90' }));
    const e = estadoAoAbrir(c, m, doCelular, false, AGORA);
    expect(e.feitas).toEqual([true, true, true, false, true, true]);
    expect(e.respostas[2]).toEqual({ texto: '90' });
    expect(e.atual).toBe(3);
    const errado = estadoAoAbrir(c, new Mem(), [ev(caseIdEtapa(c, 0), false)], false, AGORA);
    expect(errado.feitas.every((f) => !f)).toBe(true);
    expect(errado.atual).toBe(0);
  });

  it('eventos que chegam depois (sincronização) completam as etapas; depois de recomeçar, não', () => {
    const e = juntarEventos(c, { ...novoEstado(c, AGORA), atual: 0 }, doCelular);
    expect(e.feitas).toEqual([true, true, true, false, true, true]);
    expect(e.atual).toBe(0);
    const r = recomecado(c, AGORA);
    expect(juntarEventos(c, r, doCelular)).toBe(r);
    const m = new Mem();
    salvarEstado(m, r);
    expect(estadoAoAbrir(c, m, doCelular, false, AGORA).feitas.every((f) => !f)).toBe(true);
    // sem nada novo, devolve o mesmo objeto (o efeito da tela não entra em laço)
    expect(juntarEventos(c, e, doCelular)).toBe(e);
  });
});

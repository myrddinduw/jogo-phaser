import { describe, expect, it } from 'vitest';
import type { Case, Tipo } from '../src/content/schema';
import { aptId } from '../src/aptidao/simulado';
import {
  emptyProgress, recordEvent, recordResult, recordReview, registrarCartaoTecnico, reviewQueue, salvarHistoria,
  tipoDoItemDeRevisao, type Progress, type ProgressEvent, type ReviewItem,
} from '../src/progress/model';
import { todaySession, QUESTOES_TREINO_TRILHA } from '../src/progress/session';
import { resumoSelecao } from '../src/selecao/centro';
import { CENTRO_SELECAO, DISTRICTS } from '../src/map/districts';

const d = (s: string, h = 12) => new Date(`${s}T${String(h).padStart(2, '0')}:00:00`);
const TODAY = '2026-12-21';
const mk = (id: string, tipo: Tipo, conceitos: string[]): Case => ({
  id, distrito: 1, ordem: 1, titulo: id, tipo, conceitos, chefe: false, historia: '', pergunta: '', pistas: [],
  dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false, correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false },
  area: 'atendimento', dificuldade: 1, minutos: 8, pedirConfianca: false, porQue: {}, variantes: [], permiteDuckdb: false,
});
const item = (caseId: string, due: string, step = 0): ReviewItem => ({ caseId, step, due, updatedAt: d('2026-12-19').toISOString() });
const comRevisoes = (p: Progress, ...its: ReviewItem[]): Progress => ({ ...p, reviews: { ...p.reviews, ...Object.fromEntries(its.map((i) => [i.caseId, i])) } });
const evApt = (cat: string, at: Date, correto: boolean, n = 1): ProgressEvent => ({
  at: at.toISOString(), caseId: `${cat}:${n}:1`, tipo: cat, conceitos: [cat], modo: 'aptidao', correto, dicas: 0, segundos: 40,
});

describe('classificação dos itens da fila de revisão', () => {
  it('apt: e tec: têm tela própria; o resto é caso', () => {
    expect(tipoDoItemDeRevisao('apt:matrizes')).toBe('apt');
    expect(tipoDoItemDeRevisao('tec:sql-where-having')).toBe('tec');
    expect(tipoDoItemDeRevisao('d1-03')).toBe('caso');
    expect(tipoDoItemDeRevisao('aptidao')).toBe('caso');
    expect(tipoDoItemDeRevisao('tecnico')).toBe('caso');
  });
  it('no modo leve, revisões apt: e tec: ficam na fila (não vão "para o computador")', () => {
    const cases = [mk('inv', 'investigacao', ['x']), mk('pv', 'prever-saida', ['y'])];
    const p = comRevisoes(emptyProgress(), item('inv', TODAY), item('pv', TODAY), item('apt:logica', TODAY), item('tec:sql-x', TODAY));
    const leve = reviewQueue(p, TODAY, true, cases);
    expect(leve.fila).toEqual(expect.arrayContaining(['pv', 'apt:logica', 'tec:sql-x']));
    expect(leve.fila).not.toContain('inv');
    expect(leve.paraComputador).toBe(1);
    expect(reviewQueue(p, TODAY, false, cases).fila).toHaveLength(4);
  });
  it('a fila pode abrir num item pedido (link da Sessão de hoje): ele vem primeiro, o resto na ordem de sempre', () => {
    const cases = [mk('inv', 'investigacao', ['x']), mk('pv', 'prever-saida', ['y'])];
    const p = comRevisoes(emptyProgress(), item('inv', TODAY), item('pv', TODAY), item('apt:logica', TODAY), item('tec:sql-x', TODAY));
    const normal = reviewQueue(p, TODAY, false, cases).fila;
    expect(normal.indexOf('tec:sql-x')).toBeGreaterThan(0);
    const aberta = reviewQueue(p, TODAY, false, cases, 'tec:sql-x').fila;
    expect(aberta).toEqual(['tec:sql-x', ...normal.filter((id) => id !== 'tec:sql-x')]);
    expect(reviewQueue(p, TODAY, false, cases, 'tec:outro').fila).toEqual(normal);
  });
});

describe('Sessão de hoje com a Trilha', () => {
  const cases = [mk('r1', 'investigacao', ['x']), mk('n1', 'investigacao', ['x']), mk('l1', 'logica', ['z'])];
  const base = () => {
    let p = recordResult(emptyProgress(), 'r1', { correct: false, hintsUsed: 0 }, d('2026-12-20'));
    p = recordResult(p, 'r1', { correct: true, hintsUsed: 0 }, d('2026-12-20'));
    return p;
  };

  it('sem a opção, a sessão é a de sempre (e revisões apt:/tec: não entram como revisão de caso)', () => {
    const p = comRevisoes(base(), item('apt:logica', TODAY), item('tec:sql-x', TODAY));
    const s = todaySession(p, TODAY, false, cases);
    expect(s.itens.map((i) => [i.kind, i.caseId])).toEqual([['revisao', 'r1'], ['novo', 'n1'], ['enigma', 'l1']]);
  });

  it('com a opção, +1 item da Trilha no fim, que conta em "faltam"', () => {
    const s = todaySession(base(), TODAY, false, cases, { trilha: true });
    expect(s.itens.map((i) => i.kind)).toEqual(['revisao', 'novo', 'enigma', 'trilha']);
    expect(s.faltam).toBe(4);
    const t = s.itens[3];
    expect(t.trilha).toEqual({ tipo: 'treino', categoria: 'sequencias', href: '#/selecao/treino/sequencias/sessao' });
    expect(t.done).toBe(false);
  });

  it('a revisão apt: ou tec: vencida mais antiga vem antes do treino', () => {
    const p = comRevisoes(base(), item('tec:sql-x', '2026-12-20'), item('apt:matrizes', TODAY));
    const t = todaySession(p, TODAY, true, cases, { trilha: true }).itens.at(-1)!;
    expect(t).toMatchObject({ kind: 'trilha', caseId: 'tec:sql-x', done: false, trilha: { tipo: 'tec', href: '#/revisao/tec%3Asql-x' } });
    const p2 = comRevisoes(base(), item('apt:matrizes', TODAY));
    expect(todaySession(p2, TODAY, true, cases, { trilha: true }).itens.at(-1)).toMatchObject({
      caseId: 'apt:matrizes', trilha: { tipo: 'apt', categoria: 'matrizes', href: '#/revisao/apt%3Amatrizes' },
    });
  });

  it('revisão da Trilha feita hoje continua na sessão, marcada como feita', () => {
    let p = comRevisoes(base(), item('apt:matrizes', TODAY));
    p = recordReview(p, 'apt:matrizes', true, d(TODAY, 15));
    const t = todaySession(p, TODAY, false, cases, { trilha: true }).itens.at(-1)!;
    expect(t).toMatchObject({ caseId: 'apt:matrizes', done: true, correct: true });
  });

  it('o treino é do ponto fraco até ontem e fica estável ao longo do dia', () => {
    let p = base();
    for (let i = 0; i < 3; i++) p = recordEvent(p, evApt('porcentagem', d('2026-12-20', 9 + i), false, i));
    for (let i = 0; i < 3; i++) p = recordEvent(p, evApt('logica', d('2026-12-20', 9 + i), true, i));
    const antes = todaySession(p, TODAY, false, cases, { trilha: true }).itens.at(-1)!;
    expect(antes.trilha).toEqual({ tipo: 'treino', categoria: 'porcentagem', href: '#/selecao/treino/porcentagem/sessao' });
    // hoje acerta várias de porcentagem: o ponto fraco mudaria, mas o item do dia continua o mesmo
    for (let i = 0; i < QUESTOES_TREINO_TRILHA; i++) p = recordEvent(p, evApt('porcentagem', d(TODAY, 9 + i), true, 10 + i));
    const depois = todaySession(p, TODAY, false, cases, { trilha: true }).itens.at(-1)!;
    expect(depois.trilha).toMatchObject({ categoria: 'porcentagem' });
    expect(depois).toMatchObject({ done: true, correct: true });
  });

  it('treino conta como feito só com o número mínimo de questões da categoria hoje', () => {
    let p = base();
    for (let i = 0; i < QUESTOES_TREINO_TRILHA - 1; i++) p = recordEvent(p, evApt('sequencias', d(TODAY, 9 + i), true, i));
    expect(todaySession(p, TODAY, false, cases, { trilha: true }).itens.at(-1)).toMatchObject({ done: false, correct: null });
    p = recordEvent(p, evApt('sequencias', d(TODAY, 20), false, 99));
    expect(todaySession(p, TODAY, false, cases, { trilha: true }).itens.at(-1)).toMatchObject({ done: true, correct: true });
  });
});

describe('resumo do Centro de Seleção', () => {
  const casesSel = [
    { id: 'a', etapas: [{}, {}] }, { id: 'b', etapas: [{}] }, { id: 'c', etapas: [{}] },
  ] as unknown as Parameters<typeof resumoSelecao>[2];
  const evCase = (id: string, correto = true): ProgressEvent => ({
    at: d(TODAY).toISOString(), caseId: id, tipo: 'case', conceitos: [], modo: 'case', correto, dicas: 0, segundos: 60,
  });

  it('vazio no começo', () => {
    expect(resumoSelecao(emptyProgress(), TODAY, casesSel)).toEqual({
      pontoFraco: null, revisoesApt: 0, respostasSemana: 0, casesResolvidos: 0, casesTotal: 3,
      historias: 0, cartoesVencidos: 0, cartoesVistos: 0,
    });
  });

  it('conta cases resolvidos (todas as etapas), histórias, cartões e revisões', () => {
    let p = emptyProgress();
    for (const e of [evCase('a#1'), evCase('a#2'), evCase('b#1', false), evCase('c#1')]) p = recordEvent(p, e);
    for (let i = 0; i < 3; i++) p = recordEvent(p, evApt('deducao', d(TODAY, 9 + i), false, i));
    p = salvarHistoria(p, { id: 'h1', titulo: 't', tema: 'erro', situacao: 's', tarefa: 't', acao: 'a', resultado: 'r', palavrasChave: [] }, d(TODAY));
    p = registrarCartaoTecnico(p, 'sql-x', true, d('2026-12-19'));
    p = registrarCartaoTecnico(p, 'sql-y', true, d(TODAY));
    p = comRevisoes(p, item(aptId('deducao'), TODAY), item(aptId('logica'), '2026-12-25'));
    expect(resumoSelecao(p, TODAY, casesSel)).toEqual({
      pontoFraco: 'deducao', revisoesApt: 1, respostasSemana: 3, casesResolvidos: 2, casesTotal: 3,
      historias: 1, cartoesVencidos: 1, cartoesVistos: 2,
    });
  });
});

describe('prédio do Centro de Seleção no mapa', () => {
  it('leva a #/selecao, cabe no mapa e não encosta nos distritos', () => {
    expect(CENTRO_SELECAO.nome).toBe('Centro de Seleção');
    expect(CENTRO_SELECAO.href).toBe('#/selecao');
    expect(CENTRO_SELECAO.x).toBeGreaterThan(40); expect(CENTRO_SELECAO.x).toBeLessThan(920);
    expect(CENTRO_SELECAO.y).toBeGreaterThan(80); expect(CENTRO_SELECAO.y).toBeLessThan(500);
    for (const dd of DISTRICTS) expect(Math.hypot(dd.x - CENTRO_SELECAO.x, dd.y - CENTRO_SELECAO.y), dd.nome).toBeGreaterThan(120);
  });
});

import { accuracyByConcept, casesPerDay, sessionSummary } from '../src/progress/session';

describe('a Trilha não mistura com a evolução dos casos', () => {
  const evOutro = (modo: ProgressEvent['modo'], caseId: string, conceitos: string[]): ProgressEvent => ({
    at: d(TODAY).toISOString(), caseId, tipo: 'x', conceitos, modo, correto: false, dicas: 0, segundos: 30,
  });
  const comTrilha = () => {
    let p = emptyProgress();
    p = recordEvent(p, evOutro('aptidao', 'logica:1:1', ['logica']));
    p = recordEvent(p, evOutro('case', 'telecom-churn#1', []));
    p = recordEvent(p, evOutro('entrevista', 'tec:sql-x', []));
    return p;
  };
  it('casos por dia e acerto por conceito ignoram eventos da Sala de Testes, de Cases e de Entrevista', () => {
    let p = comRevisoes(comTrilha(), item('tec:sql-x', TODAY), item('apt:logica', TODAY));
    p = recordReview(recordReview(p, 'tec:sql-x', true, d(TODAY)), 'apt:logica', false, d(TODAY));
    expect(casesPerDay(p, TODAY).at(-1)).toEqual({ dia: TODAY, casos: 0 });
    expect(accuracyByConcept(p, [])).toEqual([]);
  });
  it('o conceito mais errado da sessão não vem de uma categoria de raciocínio', () => {
    const p = comTrilha();
    const s = todaySession(p, TODAY, false, [], { trilha: true });
    expect(sessionSummary(s, p, TODAY, []).conceitoMaisErrado).toBeNull();
  });
});

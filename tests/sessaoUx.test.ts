import { describe, expect, it } from 'vitest';
import type { Case, Tipo } from '../src/content/schema';
import {
  conceitosDominadosEm, emptyProgress, recordEvent, recordResult, recordReview, withPlacement, type Progress, type ProgressEvent,
} from '../src/progress/model';
import { casesPerDay, sessionSummary, statusDoItem, todaySession } from '../src/progress/session';
import { diasSeguidos, metaDaSemana, progressoDominio, textoProgressoDominio, textoMotivacao } from '../src/progress/motivacao';
import { comoAbrirDistrito, textoComoAbrir } from '../src/progress/desbloqueio';
import { lerRetomada, mostrarBoasVindas, textoMudancaNivelamento } from '../src/progress/primeirosPassos';

const d = (s: string, h = 12) => new Date(`${s}T${String(h).padStart(2, '0')}:00:00`);
const iso = (s: string, h = 12) => d(s, h).toISOString();
const mk = (id: string, tipo: Tipo, conceitos: string[], distrito = 1, extra: Partial<Case> = {}): Case => ({
  id, distrito, ordem: 1, titulo: `Caso ${id}`, tipo, conceitos, chefe: false, historia: '', pergunta: '', pistas: [],
  dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false, correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false },
  area: 'atendimento', dificuldade: 1, minutos: 8, pedirConfianca: false, porQue: {}, variantes: [], permiteDuckdb: false, ...extra,
});
const ev = (caseId: string, at: string, correto: boolean, modo: ProgressEvent['modo'] = 'caso', conceitos = ['x']): ProgressEvent =>
  ({ at, caseId, tipo: 'investigacao', conceitos, modo, correto, dicas: 0, segundos: 30 });

const TODAY = '2026-12-20'; // domingo
const limpo = (p: Progress, id: string, dia = TODAY) => recordResult(p, id, { correct: true, hintsUsed: 0, errosTolerados: 0 }, d(dia));

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
describe('Sessão de hoje: status de cada item', () => {
  const cases = [mk('n1', 'investigacao', ['x']), mk('l1', 'logica', ['z']), mk('r1', 'prever-saida', ['y'])];
  it('caso resolvido depois de errar fica ✓ com as estrelas, sem o selo "de primeira"', () => {
    let p = recordResult(emptyProgress(), 'n1', { correct: false, hintsUsed: 0, errosTolerados: 0 }, d(TODAY));
    p = recordResult(p, 'n1', { correct: true, hintsUsed: 1, errosTolerados: 0 }, d(TODAY));
    const s = todaySession(p, TODAY, false, cases);
    expect(statusDoItem(s.itens[0], p)).toEqual({ icone: '✓', rotulo: 'resolvido', estrelas: 1, dePrimeira: false });
  });
  it('acerto de primeira ganha o selo', () => {
    const p = limpo(emptyProgress(), 'n1');
    const s = todaySession(p, TODAY, false, cases);
    expect(statusDoItem(s.itens[0], p)).toEqual({ icone: '✓', rotulo: 'resolvido', estrelas: 3, dePrimeira: true });
  });
  it('revisão errada não é ✗: volta amanhã; revisão certa é ✓ de primeira; pendente é ○', () => {
    let p = recordResult(emptyProgress(), 'r1', { correct: false, hintsUsed: 0 }, d('2026-12-19'));
    p = recordResult(p, 'r1', { correct: true, hintsUsed: 0 }, d('2026-12-19'));
    const pendente = todaySession(p, TODAY, false, cases).itens[0];
    expect(statusDoItem(pendente, p)).toMatchObject({ icone: '○', dePrimeira: false });
    const errou = recordReview(p, 'r1', false, d(TODAY));
    expect(statusDoItem(todaySession(errou, TODAY, false, cases).itens[0], errou)).toEqual({ icone: '↻', rotulo: 'volta amanhã', estrelas: 0, dePrimeira: false });
    const acertou = recordReview(p, 'r1', true, d(TODAY));
    expect(statusDoItem(todaySession(acertou, TODAY, false, cases).itens[0], acertou)).toEqual({ icone: '✓', rotulo: 'lembrou', estrelas: 0, dePrimeira: true });
  });
});

describe('sessionSummary: conquistas antes dos erros', () => {
  const cases = [mk('n1', 'investigacao', ['x']), mk('n0a', 'investigacao', ['x']), mk('n0b', 'investigacao', ['x']), mk('l1', 'logica', ['z'])];
  it('conta itens feitos, casos resolvidos, de primeira, estrelas e conceitos dominados hoje', () => {
    let p = limpo(emptyProgress(), 'n0a', '2026-12-18');
    p = limpo(p, 'n0b', '2026-12-18');
    p = limpo(p, 'n1'); // 3º caso limpo de x: x fica dominado hoje
    p = recordResult(p, 'l1', { correct: false, hintsUsed: 0, errosTolerados: 0 }, d(TODAY));
    p = recordResult(p, 'l1', { correct: true, hintsUsed: 0, errosTolerados: 0 }, d(TODAY));
    const s = todaySession(p, TODAY, false, cases);
    const r = sessionSummary(s, p, TODAY, cases);
    expect(r).toMatchObject({ feitos: 2, total: 2, casosResolvidos: 2, dePrimeira: 1, estrelas: 5, conceitosDominados: ['x'], conceitoMaisErrado: 'z' });
  });
  it('conceitosDominadosEm: só os que ficaram dominados naquele dia', () => {
    let p = limpo(emptyProgress(), 'n0a', '2026-12-18');
    p = limpo(p, 'n0b', '2026-12-18');
    expect(conceitosDominadosEm(p, cases, TODAY)).toEqual([]);
    p = limpo(p, 'n1');
    expect(conceitosDominadosEm(p, cases, TODAY)).toEqual(['x']);
    expect(conceitosDominadosEm(p, cases, '2026-12-21')).toEqual([]);
  });
});

describe('Perfil: casos por dia', () => {
  it('não conta as perguntas do nivelamento nem as salas da Trilha, só casos e revisões', () => {
    let p = recordEvent(emptyProgress(), ev('n1-01', iso(TODAY, 9), true, 'nivelamento'));
    p = recordEvent(p, ev('n1-02', iso(TODAY, 9), true, 'nivelamento'));
    p = recordEvent(p, ev('apt:x', iso(TODAY, 9), true, 'aptidao'));
    p = recordEvent(p, ev('c1', iso(TODAY, 10), false, 'caso'));
    p = recordEvent(p, ev('c2', iso(TODAY, 11), true, 'revisao'));
    expect(casesPerDay(p, TODAY).at(-1)).toEqual({ dia: TODAY, casos: 2 });
  });
});

describe('motivação: dias seguidos e meta da semana', () => {
  const ativo = (p: Progress, dia: string, modo: ProgressEvent['modo'] = 'caso') => recordEvent(p, ev(`c-${dia}`, iso(dia, 10), true, modo));
  it('dias seguidos terminando hoje; se hoje ainda não teve resposta, conta até ontem', () => {
    let p = emptyProgress();
    expect(diasSeguidos(p, TODAY)).toBe(0);
    for (const dia of ['2026-12-15', '2026-12-17', '2026-12-18', '2026-12-19']) p = ativo(p, dia);
    expect(diasSeguidos(p, TODAY)).toBe(3);
    p = ativo(p, TODAY);
    expect(diasSeguidos(p, TODAY)).toBe(4);
    expect(diasSeguidos(p, '2026-12-22')).toBe(0);
  });
  it('reflexão não é resposta e não conta; dia local (23h conta no próprio dia)', () => {
    let p = recordEvent(emptyProgress(), ev('c', iso('2026-12-19', 23), true, 'reflexao'));
    expect(diasSeguidos(p, '2026-12-19')).toBe(0);
    p = recordEvent(p, ev('c2', iso('2026-12-19', 23), true, 'caso'));
    expect(diasSeguidos(p, '2026-12-19')).toBe(1);
  });
  it('meta da semana: dias com estudo de segunda a domingo da semana de hoje, meta 5', () => {
    let p = emptyProgress();
    for (const dia of ['2026-12-13', '2026-12-14', '2026-12-16', TODAY]) p = ativo(p, dia);
    p = ativo(p, '2026-12-16', 'revisao'); // mesmo dia não conta duas vezes
    expect(metaDaSemana(p, TODAY)).toEqual({ feitos: 3, meta: 5 }); // 13/12 é o domingo anterior
    expect(metaDaSemana(p, '2026-12-21')).toEqual({ feitos: 0, meta: 5 });
  });
  it('texto curto da motivação', () => {
    expect(textoMotivacao(3, { feitos: 2, meta: 5 })).toBe('🔥 3 dias seguidos · meta da semana 2/5 sessões');
    expect(textoMotivacao(1, { feitos: 1, meta: 5 })).toBe('🔥 1 dia seguido · meta da semana 1/5 sessões');
    expect(textoMotivacao(0, { feitos: 5, meta: 5 })).toBe('meta da semana 5/5 sessões ✓');
    expect(textoMotivacao(0, { feitos: 0, meta: 5 })).toBeNull(); // primeira visita: nada a mostrar
  });
});

describe('progresso de domínio de um conceito (regra nova)', () => {
  const cases = [mk('a', 'investigacao', ['where']), mk('b', 'prever-saida', ['where']), mk('c', 'investigacao', ['where']), mk('e', 'investigacao', ['outro'])];
  it('conta casos limpos; com dica ou chute não conta', () => {
    let p = limpo(emptyProgress(), 'a');
    p = recordResult(p, 'b', { correct: true, hintsUsed: 1, errosTolerados: 0 }, d(TODAY));
    expect(progressoDominio(p, cases, 'where')).toEqual({ limpos: 1, meta: 3, dominado: false });
    expect(textoProgressoDominio('Filtrar com WHERE', progressoDominio(p, cases, 'where'))).toBe('Filtrar com WHERE: 1 de 3 casos limpos para dominar');
    p = limpo(p, 'c');
    p = limpo(emptyProgress(), 'a'); p = limpo(p, 'b'); p = limpo(p, 'c');
    expect(progressoDominio(p, cases, 'where')).toEqual({ limpos: 3, meta: 3, dominado: true });
    expect(textoProgressoDominio('Filtrar com WHERE', progressoDominio(p, cases, 'where'))).toBe('Filtrar com WHERE: dominado ✓');
  });
  it('dominado pelo nivelamento', () => {
    const p = withPlacement(emptyProgress(), ['where'], d(TODAY));
    expect(progressoDominio(p, cases, 'where')).toEqual({ limpos: 0, meta: 3, dominado: true });
  });
});

describe('como abrir o próximo distrito', () => {
  const cases = [
    mk('d1-01', 'investigacao', ['a', 'b']), mk('d1-02', 'investigacao', ['a', 'c']), mk('d1-03', 'investigacao', ['a', 'b', 'c']),
    mk('d1-04', 'investigacao', ['b'], 1, { chefe: true, titulo: 'O cadastro fantasma' }),
    mk('d2-01', 'investigacao', ['g'], 2),
  ];
  it('conta os conceitos dominados do distrito anterior e o chefe', () => {
    let p = limpo(emptyProgress(), 'd1-01'); p = limpo(p, 'd1-02'); p = limpo(p, 'd1-03'); // a dominado (3), b e c com 2
    const info = comoAbrirDistrito(2, p, cases)!;
    expect(info).toMatchObject({ distrito: 2, anterior: 1, dominados: 1, total: 3, chefe: { id: 'd1-04', titulo: 'O cadastro fantasma' }, chefeResolvido: false, aberto: false });
    expect(info.fracao).toBeCloseTo(1 / 4);
    expect(textoComoAbrir(info)).toMatch(new RegExp(`^${esc('Para abrir a Tesouraria: domine os 3 conceitos da Agência Central (1/3) e resolva 🎯 O cadastro fantasma')}\\. Faltam?: `));
    expect(textoComoAbrir(info)).toContain('. Faltam: b; c. Acerte a revisão dos casos feitos com ajuda ou faça o Nivelamento da Agência Central.');
  });
  it('com tudo feito, fica aberto; só falta o chefe ou só faltam conceitos', () => {
    let p = withPlacement(emptyProgress(), ['a', 'b', 'c'], d(TODAY));
    expect(textoComoAbrir(comoAbrirDistrito(2, p, cases)!)).toBe('Para abrir a Tesouraria: resolva 🎯 O cadastro fantasma (conceitos da Agência Central: 3/3 ✓)');
    p = limpo(p, 'd1-04');
    const aberto = comoAbrirDistrito(2, p, cases)!;
    expect(aberto).toMatchObject({ aberto: true, fracao: 1 });
    expect(textoComoAbrir(aberto)).toBe('A Tesouraria está aberta.');
    const soChefe = limpo(emptyProgress(), 'd1-04');
    expect(textoComoAbrir(comoAbrirDistrito(2, soChefe, cases)!)).toMatch(new RegExp(`^${esc('Para abrir a Tesouraria: domine os 3 conceitos da Agência Central (0/3) · 🎯 O cadastro fantasma ✓')}\\. Faltam?: `));
  });
  it('distrito 1 ou sem distrito anterior com casos: null', () => {
    expect(comoAbrirDistrito(1, emptyProgress(), cases)).toBeNull();
    expect(comoAbrirDistrito(4, emptyProgress(), cases)).toBeNull();
  });
});

describe('primeiros passos', () => {
  it('boas-vindas até o primeiro caso resolvido ou até fechar', () => {
    expect(mostrarBoasVindas(emptyProgress(), false)).toBe(true);
    expect(mostrarBoasVindas(emptyProgress(), true)).toBe(false);
    const tentou = recordResult(emptyProgress(), 'a', { correct: false, hintsUsed: 0 }, d(TODAY));
    expect(mostrarBoasVindas(tentou, false)).toBe(true);
    expect(mostrarBoasVindas(limpo(emptyProgress(), 'a'), false)).toBe(false);
  });
  it('mensagem do que mudou depois de salvar o nivelamento', () => {
    expect(textoMudancaNivelamento(['x'], ['x', 'y', 'z', 'w'])).toBe('3 conceitos marcados como dominados: os casos deles viram treino opcional (o caso-chefe 🎯 continua valendo para abrir o próximo distrito).');
    expect(textoMudancaNivelamento([], ['y'])).toBe('1 conceito marcado como dominado: os casos dele viram treino opcional (o caso-chefe 🎯 continua valendo para abrir o próximo distrito).');
    expect(textoMudancaNivelamento(['x', 'y'], ['x'])).toBe('Nenhum conceito novo marcado como dominado; 1 deixou de valer pelo nivelamento e volta a depender dos casos.');
    expect(textoMudancaNivelamento(['x'], ['x'])).toBe('Nenhum conceito novo marcado como dominado: os casos continuam ensinando.');
  });
  it('retomada do nivelamento: aceita só um estado coerente com os itens', () => {
    const itens = [{ id: 'n-1' }, { id: 'n-2' }, { id: 'n-3' }];
    const ok = { ids: ['n-1', 'n-2', 'n-3'], respostas: [{ escolha: 1, confianca: 2, correto: true }] };
    expect(lerRetomada(JSON.stringify(ok), itens)).toEqual(ok.respostas);
    expect(lerRetomada(null, itens)).toBeNull();
    expect(lerRetomada('{lixo', itens)).toBeNull();
    expect(lerRetomada(JSON.stringify({ ...ok, ids: ['n-1', 'n-2'] }), itens)).toBeNull(); // nivelamento mudou
    expect(lerRetomada(JSON.stringify({ ...ok, respostas: [] }), itens)).toBeNull(); // nada para retomar
    expect(lerRetomada(JSON.stringify({ ...ok, respostas: [{ escolha: 'a', confianca: 2, correto: true }] }), itens)).toBeNull();
    const todas = { ids: ok.ids, respostas: [ok.respostas[0], ok.respostas[0], ok.respostas[0]] };
    expect(lerRetomada(JSON.stringify(todas), itens)).toEqual(todas.respostas); // terminou mas não salvou: vai ao resultado
  });
});

import { inicioDoNivelamento } from '../src/progress/primeirosPassos';
describe('nivelamento respondido até o fim e não salvo', () => {
  const r = { escolha: 0, confianca: 1 as const, correto: true };
  it('com todas as respostas guardadas, abre direto no resultado (não "parou na pergunta 12 de 12")', () => {
    expect(inicioDoNivelamento([r, r, r], 3)).toEqual({ i: 3, respostas: [r, r, r] });
  });
  it('incompleto ou sem nada: abre na apresentação (com ou sem "continuar")', () => {
    expect(inicioDoNivelamento([r], 3)).toEqual({ i: -1, respostas: [] });
    expect(inicioDoNivelamento(null, 3)).toEqual({ i: -1, respostas: [] });
  });
});

import { describe, expect, it } from 'vitest';
import type { Case, Tipo } from '../src/content/schema';
import {
  emptyProgress, recordEvent, recordResult, registrarCartaoTecnico, type Progress, type ProgressEvent,
} from '../src/progress/model';
import {
  DIAS_DO_PLANO, categoriaDoItemPlano, estadoDoPlano, filaComAntecipada, itemDoPlano, ligarPlano, mergePlano, pausarPlano,
  planoValido, registrarDiaDoPlano, resumoDoPlano, retomarPlano, sortearDiaDoPlano, type CatalogoPlano,
} from '../src/progress/planoSelecao';
import { todaySession } from '../src/progress/session';
import { fromRows, mergeProgress, toRows } from '../src/progress/sync';
import { sanearProgresso } from '../src/progress/validacao';
import { addDays } from '../src/progress/model';

const d = (s: string, h = 12) => new Date(`${s}T${String(h).padStart(2, '0')}:00:00`);
const iso = (s: string, h = 12) => d(s, h).toISOString();
const mk = (id: string, tipo: Tipo, distrito = 1): Case => ({
  id, distrito, ordem: 1, titulo: id, tipo, conceitos: [`k-${id}`], chefe: false, historia: '', pergunta: '', pistas: [],
  dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false, correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false },
  area: 'atendimento', dificuldade: 1, minutos: 8, pedirConfianca: false, porQue: {}, variantes: [], permiteDuckdb: false,
});
const ev = (caseId: string, at: string, correto: boolean, modo: ProgressEvent['modo'], tipo = 'x'): ProgressEvent =>
  ({ at, caseId, tipo, conceitos: [], modo, correto, dicas: 0, segundos: 20 });

const DIA1 = '2027-01-04';
const CASES = [
  mk('d1-01', 'investigacao'), mk('d1-02', 'prever-saida'), mk('d2-01', 'investigacao', 2), mk('d3-01', 'logica', 3),
  mk('d4-01', 'investigacao', 4),
];
const CATALOGO: CatalogoPlano = { tec: ['t1', 't2', 't3', 't4', 't5'], perguntas: ['p1', 'p2', 'p3', 'p4'] };

/** Casos do D1–D3 resolvidos na véspera do plano (revisão no passo 1: vence no Dia 3). */
function comCasos(ids = ['d1-01', 'd1-02', 'd2-01', 'd3-01'], p: Progress = emptyProgress()): Progress {
  for (const id of ids) p = recordResult(p, id, { correct: true, hintsUsed: 0 }, d(addDays(DIA1, -1)));
  return p;
}

/** Roda o plano dia a dia (abrindo a Sessão de hoje todos os dias), devolvendo o progresso e os itens de cada dia. */
function rodar(p: Progress, dias: number, opcoes: { light?: boolean; catalogo?: CatalogoPlano; cases?: Case[] } = {}) {
  const porDia: string[][] = [];
  for (let i = 0; i < dias; i++) {
    const hoje = addDays(DIA1, i);
    const itens = sortearDiaDoPlano(p, hoje, opcoes.light ?? false, opcoes.cases ?? CASES, opcoes.catalogo ?? CATALOGO);
    p = registrarDiaDoPlano(p, hoje, itens);
    porDia.push(itens);
  }
  return { p, porDia };
}

describe('plano de seleção: ligar, contar os dias, pausar', () => {
  it('desligado até ligar; ligado começa no Dia 1 de 14, ainda sem itens registrados', () => {
    expect(estadoDoPlano(emptyProgress(), DIA1).situacao).toBe('desligado');
    const p = ligarPlano(emptyProgress(), d(DIA1, 9));
    expect(estadoDoPlano(p, DIA1)).toMatchObject({ situacao: 'ativo', dia: 1, registrado: false });
    expect(DIAS_DO_PLANO).toBe(14);
  });

  it('o dia registrado guarda os itens; o dia seguinte é o Dia 2; dias sem abrir não contam', () => {
    let p = ligarPlano(comCasos(), d(DIA1, 9));
    const itens = sortearDiaDoPlano(p, DIA1, false, CASES, CATALOGO);
    p = registrarDiaDoPlano(p, DIA1, itens);
    expect(estadoDoPlano(p, DIA1)).toMatchObject({ situacao: 'ativo', dia: 1, registrado: true, itens });
    // registrar de novo no mesmo dia não muda nada (o que foi sorteado fica)
    expect(registrarDiaDoPlano(p, DIA1, ['apt:matrizes'])).toBe(p);
    expect(estadoDoPlano(p, addDays(DIA1, 5))).toMatchObject({ situacao: 'ativo', dia: 2, registrado: false });
  });

  it('pausar não perde nada: o dia pausado não conta, e ao retomar segue do dia seguinte com os itens guardados', () => {
    let { p } = rodar(ligarPlano(comCasos(), d(DIA1, 9)), 3);
    const guardados = { ...p.planoSelecao!.dias };
    p = pausarPlano(p, d(addDays(DIA1, 3), 8));
    expect(estadoDoPlano(p, addDays(DIA1, 3))).toMatchObject({ situacao: 'pausado', dia: 3 });
    // pausado: abrir a sessão não registra o dia
    expect(registrarDiaDoPlano(p, addDays(DIA1, 3), ['apt:matrizes'])).toBe(p);
    p = retomarPlano(p, d(addDays(DIA1, 10), 8));
    expect(estadoDoPlano(p, addDays(DIA1, 10))).toMatchObject({ situacao: 'ativo', dia: 4, registrado: false });
    expect(p.planoSelecao!.dias).toEqual(guardados);
    // ligar de novo (botão) também retoma, sem recomeçar
    const religado = ligarPlano(pausarPlano(p, d(addDays(DIA1, 11), 8)), d(addDays(DIA1, 11), 9));
    expect(estadoDoPlano(religado, addDays(DIA1, 11)).situacao).toBe('ativo');
    expect(religado.planoSelecao!.ligadoEm).toBe(p.planoSelecao!.ligadoEm);
  });

  it('depois de 14 dias registrados o plano fica concluído e não registra mais dias', () => {
    const { p } = rodar(ligarPlano(comCasos(), d(DIA1, 9)), 14);
    expect(estadoDoPlano(p, addDays(DIA1, 13))).toMatchObject({ situacao: 'ativo', dia: 14, registrado: true });
    const depois = addDays(DIA1, 14);
    expect(estadoDoPlano(p, depois)).toMatchObject({ situacao: 'concluido', dia: 14 });
    expect(registrarDiaDoPlano(p, depois, ['apt:matrizes'])).toBe(p);
  });
});

describe('plano de seleção: sorteio do dia', () => {
  const cats = (itens: string[]) => itens.map(categoriaDoItemPlano);

  it('categorias pelo id: apt:, tec:, star: e caso', () => {
    expect(cats(['apt:matrizes', 'tec:t1', 'star:p1', 'd1-01'])).toEqual(['apt', 'tec', 'star', 'sql']);
  });

  it('as 4 categorias em todos os 14 dias, sem item repetido em 3 dias seguidos', () => {
    // pools pequenos (3 casos, 3 cartões, 3 perguntas) forçam a regra dos 3 dias
    const catalogo = { tec: ['t1', 't2', 't3'], perguntas: ['p1', 'p2', 'p3'] };
    const p0 = ligarPlano(comCasos(['d1-01', 'd1-02', 'd2-01']), d(DIA1, 9));
    const { porDia } = rodar(p0, 14, { catalogo });
    for (const itens of porDia) {
      expect(itens).toHaveLength(4);
      expect(new Set(cats(itens))).toEqual(new Set(['apt', 'tec', 'sql', 'star']));
    }
    for (let i = 2; i < porDia.length; i++) {
      const janela = [...porDia[i - 2], ...porDia[i - 1], ...porDia[i]];
      expect(new Set(janela).size).toBe(janela.length);
    }
  });

  it('revisão vencida vem primeiro, mas não repete em 3 dias seguidos', () => {
    // apt:matrizes e o cartão t4 ficam vencidos o plano todo (ninguém faz a revisão)
    let p = comCasos();
    p = { ...p, reviews: { ...p.reviews, 'apt:matrizes': { caseId: 'apt:matrizes', step: 0, due: '2026-12-01', updatedAt: iso('2026-11-30') } } };
    p = registrarCartaoTecnico(p, 't4', false, d('2026-11-30'));
    const { porDia } = rodar(ligarPlano(p, d(DIA1, 9)), 6);
    expect(porDia[0].slice(0, 2).sort()).toEqual(['apt:matrizes', 'tec:t4'].sort());
    expect(porDia[1]).not.toContain('apt:matrizes');
    expect(porDia[2]).not.toContain('apt:matrizes');
    expect(porDia[3]).toContain('apt:matrizes');
    expect(porDia[3]).toContain('tec:t4');
  });

  it('caso vencido do D1–D3 tem prioridade; distritos acima do 3 e missões não entram', () => {
    let p = comCasos();
    p = { ...p, reviews: { ...p.reviews, 'd2-01': { ...p.reviews['d2-01'], due: '2026-10-01' } } };
    p = recordResult(p, 'd4-01', { correct: true, hintsUsed: 0 }, d('2026-11-01'));
    const { porDia } = rodar(ligarPlano(p, d(DIA1, 9)), 14);
    expect(porDia[0]).toContain('d2-01');
    expect(porDia.flat()).not.toContain('d4-01');
  });

  it('é determinístico pelo dia', () => {
    const p = ligarPlano(comCasos(), d(DIA1, 9));
    expect(sortearDiaDoPlano(p, DIA1, false, CASES, CATALOGO)).toEqual(sortearDiaDoPlano(p, DIA1, false, CASES, CATALOGO));
    const semanas = Array.from({ length: 8 }, (_, i) => sortearDiaDoPlano(p, addDays(DIA1, i), false, CASES, CATALOGO).join());
    expect(new Set(semanas).size).toBeGreaterThan(1);
  });

  it('intercala: a ordem das categorias muda de um dia para o outro', () => {
    const { porDia } = rodar(ligarPlano(comCasos(), d(DIA1, 9)), 4);
    expect(new Set(porDia.map((x) => cats(x).join())).size).toBeGreaterThan(1);
  });

  it('sem cartão técnico disponível, cai para outra categoria (sem repetir item)', () => {
    let p = comCasos();
    for (const t of CATALOGO.tec) p = registrarCartaoTecnico(p, t, true, d(DIA1, 8)); // todos já vistos hoje: voltam amanhã
    const itens = sortearDiaDoPlano(ligarPlano(p, d(DIA1, 9)), DIA1, false, CASES, CATALOGO);
    expect(itens).toHaveLength(4);
    expect(cats(itens)).not.toContain('tec');
    expect(new Set(itens).size).toBe(4);
  });

  it('sem caso resolvido do D1–D3, cai para outra categoria', () => {
    const itens = sortearDiaDoPlano(ligarPlano(emptyProgress(), d(DIA1, 9)), DIA1, false, CASES, CATALOGO);
    expect(itens).toHaveLength(4);
    expect(cats(itens)).not.toContain('sql');
    expect(new Set(cats(itens))).toEqual(new Set(['apt', 'tec', 'star']));
  });

  it('celular: prefere o caso que roda no celular; só com SQL, o item fica 📌 para o computador', () => {
    const p = ligarPlano(comCasos(['d1-01', 'd1-02', 'd2-01']), d(DIA1, 9));
    for (let i = 0; i < 5; i++) {
      const itens = sortearDiaDoPlano(p, addDays(DIA1, i), true, CASES, CATALOGO);
      expect(itens.filter((x) => categoriaDoItemPlano(x) === 'sql')).toEqual(['d1-02']);
    }
    const soSql = ligarPlano(comCasos(['d1-01']), d(DIA1, 9));
    const itens = sortearDiaDoPlano(soSql, DIA1, true, CASES, CATALOGO);
    expect(itens).toContain('d1-01');
    const it = itemDoPlano(soSql, DIA1, 'd1-01', true, CASES);
    expect(it.paraComputador).toBe(true);
    expect(itemDoPlano(soSql, DIA1, 'd1-01', false, CASES).paraComputador).toBe(false);
  });
});

describe('plano de seleção: itens na Sessão de hoje', () => {
  it('cada item tem link e fica feito pelo que quem joga fez hoje', () => {
    const p0 = ligarPlano(comCasos(), d(DIA1, 9));
    expect(itemDoPlano(p0, DIA1, 'apt:matrizes', false, CASES)).toMatchObject({ categoria: 'apt', done: false, href: '#/selecao/treino/matrizes/selecao' });
    expect(itemDoPlano(p0, DIA1, 'tec:t1', false, CASES).href).toBe('#/revisao/tec%3At1');
    expect(itemDoPlano(p0, DIA1, 'd1-01', false, CASES).href).toBe('#/revisao/d1-01');
    expect(itemDoPlano(p0, DIA1, 'star:p2', false, CASES).href).toBe('#/selecao/entrevista/treinar/p2');
    let p = recordEvent(p0, ev('x', iso(DIA1, 10), true, 'aptidao', 'matrizes'));
    p = recordEvent(p, ev('tec:t1', iso(DIA1, 10), false, 'entrevista', 'cartao-tecnico'));
    p = recordEvent(p, ev('p2', iso(DIA1, 10), true, 'entrevista', 'comportamental'));
    p = recordEvent(p, ev('d1-01', iso(DIA1, 10), true, 'revisao'));
    expect(itemDoPlano(p, DIA1, 'apt:matrizes', false, CASES)).toMatchObject({ done: true, correct: true });
    expect(itemDoPlano(p, DIA1, 'tec:t1', false, CASES)).toMatchObject({ done: true, correct: false });
    expect(itemDoPlano(p, DIA1, 'star:p2', false, CASES)).toMatchObject({ done: true, correct: true });
    expect(itemDoPlano(p, DIA1, 'd1-01', false, CASES)).toMatchObject({ done: true, correct: true });
    // feito ontem não conta hoje
    expect(itemDoPlano(p, addDays(DIA1, 1), 'apt:matrizes', false, CASES).done).toBe(false);
  });

  it('revisão apt: vencida abre a Revisão, não o treino', () => {
    let p = comCasos();
    p = { ...p, reviews: { ...p.reviews, 'apt:matrizes': { caseId: 'apt:matrizes', step: 0, due: DIA1, updatedAt: iso('2027-01-03') } } };
    expect(itemDoPlano(p, DIA1, 'apt:matrizes', false, CASES).href).toBe('#/revisao/apt%3Amatrizes');
  });

  it('todaySession com o plano: as revisões de caso vencidas primeiro (até 2) e os 4 itens do dia', () => {
    let p = ligarPlano(comCasos(), d(DIA1, 9));
    const itens = sortearDiaDoPlano(p, DIA1, false, CASES, CATALOGO);
    p = registrarDiaDoPlano(p, DIA1, itens);
    const s = todaySession(p, DIA1, false, CASES, { trilha: true, selecao: itens });
    expect(s.itens.map((i) => i.kind)).toEqual(['selecao', 'selecao', 'selecao', 'selecao']);
    expect(s.itens.map((i) => i.caseId)).toEqual(itens);
    expect(s.faltam).toBe(4);
    // com casos vencidos fora do plano, até 2 revisões vêm antes
    let q = comCasos(['d1-01', 'd1-02', 'd2-01', 'd3-01']);
    for (const id of Object.keys(q.reviews)) q = { ...q, reviews: { ...q.reviews, [id]: { ...q.reviews[id], due: '2026-12-01' } } };
    const sq = todaySession(q, DIA1, false, CASES, { selecao: ['apt:matrizes', 'tec:t1', 'd1-01', 'star:p1'] });
    expect(sq.itens.map((i) => i.kind)).toEqual(['revisao', 'revisao', 'selecao', 'selecao', 'selecao', 'selecao']);
    expect(sq.itens.slice(0, 2).map((i) => i.caseId)).not.toContain('d1-01');
  });

  it('no celular, o item 📌 não conta como pendente', () => {
    const p = ligarPlano(comCasos(['d1-01']), d(DIA1, 9));
    const s = todaySession(p, DIA1, true, CASES, { selecao: ['apt:matrizes', 'tec:t1', 'd1-01', 'star:p1'] });
    expect(s.faltam).toBe(3);
    expect(s.itens.find((i) => i.caseId === 'd1-01')!.selecao!.paraComputador).toBe(true);
  });

  it('a Revisão abre o item do plano mesmo antes de vencer (caso do D1–D3 já resolvido, cartão técnico novo)', () => {
    const p = comCasos();
    expect(filaComAntecipada(['d2-01'], 'd1-01', p, false, CASES)).toEqual(['d1-01', 'd2-01']);
    expect(filaComAntecipada([], 'tec:t9', p, false, CASES)).toEqual(['tec:t9']);
    expect(filaComAntecipada(['d1-01'], 'd1-01', p, false, CASES)).toEqual(['d1-01']);
    // caso não resolvido, missão ou investigação no celular: não entra
    expect(filaComAntecipada([], 'd4-01', p, false, CASES)).toEqual([]);
    expect(filaComAntecipada([], 'm-01', p, false, CASES)).toEqual([]);
    expect(filaComAntecipada([], 'd1-01', p, true, CASES)).toEqual([]);
    expect(filaComAntecipada([], undefined, p, false, CASES)).toEqual([]);
  });
});

describe('plano de seleção: resumo dos 14 dias', () => {
  it('o que melhorou (primeira semana × segunda) e o que revisar', () => {
    let { p, porDia } = rodar(ligarPlano(comCasos(), d(DIA1, 9)), 14);
    // Sala de Testes: erra na primeira semana, acerta na segunda. Cartões: o contrário.
    porDia.forEach((itens, i) => {
      const dia = addDays(DIA1, i);
      for (const id of itens) {
        const c = categoriaDoItemPlano(id);
        if (c === 'apt') p = recordEvent(p, ev('q', iso(dia, 10), i >= 7, 'aptidao', id.slice(4)));
        if (c === 'tec') p = recordEvent(p, ev(id, iso(dia, 11), i < 7, 'entrevista', 'cartao-tecnico'));
      }
    });
    const r = resumoDoPlano(p);
    expect(r.dias).toBe(14);
    expect(r.melhorou.map((m) => m.categoria)).toEqual(['apt']);
    expect(r.melhorou[0]).toMatchObject({ antes: 0, depois: 1 });
    expect(r.piorou.map((m) => m.categoria)).toEqual(['tec']);
    // revisar: os cartões da segunda semana marcados "não sabia"
    // (ou uma categoria da Sala de Testes que só apareceu na primeira semana, quando errava)
    const tecSegunda = new Set(porDia.slice(7).flat().filter((x) => x.startsWith('tec:')));
    const aptSegunda = new Set(porDia.slice(7).flat().filter((x) => x.startsWith('apt:')));
    expect(r.revisar.some((id) => tecSegunda.has(id))).toBe(true);
    for (const id of r.revisar) expect(tecSegunda.has(id) || (id.startsWith('apt:') && !aptSegunda.has(id))).toBe(true);
    expect(r.feitos).toBeGreaterThan(0);
    expect(r.total).toBe(porDia.flat().length);
  });
});

describe('plano de seleção: mescla, nuvem, transferência e validação', () => {
  const pa = rodar(ligarPlano(comCasos(), d(DIA1, 9)), 3).p;
  const pb = (() => {
    let p = ligarPlano(comCasos(), d(DIA1, 7));
    const dia = addDays(DIA1, 5);
    p = registrarDiaDoPlano(p, dia, ['apt:logica', 'tec:t2', 'd1-02', 'star:p3']);
    return pausarPlano(p, d(dia, 20));
  })();

  it('união dos dias, ligadoEm mais antigo, pausa e retomada pela data mais nova; comutativa', () => {
    const m = mergePlano(pa.planoSelecao, pb.planoSelecao)!;
    expect(Object.keys(m.dias).sort()).toEqual([DIA1, addDays(DIA1, 1), addDays(DIA1, 2), addDays(DIA1, 5)]);
    expect(m.ligadoEm).toBe(iso(DIA1, 7));
    expect(m.pausadoEm).toBe(pb.planoSelecao!.pausadoEm);
    expect(mergePlano(pb.planoSelecao, pa.planoSelecao)).toEqual(m);
    expect(mergePlano(undefined, pa.planoSelecao)).toEqual(pa.planoSelecao);
    expect(mergePlano(undefined, undefined)).toBeUndefined();
  });

  it('o mesmo dia sorteado diferente em dois aparelhos: escolha fixa, igual nos dois sentidos', () => {
    const a = registrarDiaDoPlano(ligarPlano(emptyProgress(), d(DIA1, 9)), DIA1, ['apt:logica', 'tec:t1', 'star:p1', 'apt:matrizes']);
    const b = registrarDiaDoPlano(ligarPlano(emptyProgress(), d(DIA1, 9)), DIA1, ['apt:deducao', 'tec:t2', 'star:p2', 'apt:tabelas']);
    expect(mergePlano(a.planoSelecao, b.planoSelecao)).toEqual(mergePlano(b.planoSelecao, a.planoSelecao));
  });

  it('mergeProgress, nuvem (toRows/fromRows) e validação levam o plano junto', () => {
    const m = mergeProgress(pa, pb);
    expect(m.planoSelecao).toEqual(mergePlano(pa.planoSelecao, pb.planoSelecao));
    expect('planoSelecao' in mergeProgress(emptyProgress(), emptyProgress())).toBe(false);
    const nuvem = fromRows(toRows(m, 'u1'));
    expect(nuvem.planoSelecao).toEqual(m.planoSelecao);
    expect(sanearProgresso(JSON.parse(JSON.stringify(m))).progress.planoSelecao).toEqual(m.planoSelecao);
    for (const ruim of [3, 'x', { ligadoEm: 1, dias: {} }, { ligadoEm: iso(DIA1), dias: { [DIA1]: [1] } }, { ligadoEm: iso(DIA1), dias: [] }]) {
      expect(planoValido(ruim)).toBe(false);
      expect('planoSelecao' in sanearProgresso({ ...emptyProgress(), planoSelecao: ruim }).progress).toBe(false);
      expect('planoSelecao' in fromRows([{ item_id: 'selecao', data: ruim }])).toBe(false);
    }
    expect(planoValido(pa.planoSelecao)).toBe(true);
  });
});

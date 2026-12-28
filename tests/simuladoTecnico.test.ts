import { describe, expect, it } from 'vitest';
import type { Case, Tipo } from '../src/content/schema';
import { emptyProgress, recordResult, registrarCartaoTecnico, type Progress } from '../src/progress/model';
import {
  DURACAO_TECNICO, autoavaliar, avisoDeTempo, chaveDoItem, entregaSql, entregarTecnico, fontesDoSimulado, iniciarTecnico,
  irParaItem, lerEstadoTecnico, montarSimuladoTecnico, pausarTecnico, registrarSimuladoTecnico, relatorioTecnico,
  responderEscolha, resultadoDoItem, retomarTecnico, tempoRestanteTecnico, textoDoTempo, ultimoSimuladoTecnico,
  verificarTempoTecnico, ondeRevisar, rotuloDoTipo, type EstadoTecnico, type FontesTecnico, type ItemTecnico,
} from '../src/selecao/simuladoTecnico';
import {
  mergeSimuladosTecnicos, simuladoTecnicoValido, type SimuladoTecnicoRegistro,
} from '../src/selecao/historicoTecnico';
import { fromRows, mergeProgress, toRows } from '../src/progress/sync';
import { sanearProgresso } from '../src/progress/validacao';
import { juntarImportado } from '../src/progress/transferencia';

const T0 = new Date('2027-01-11T12:00:00Z').getTime();
const seg = (s: number) => T0 + s * 1000;

const mk = (id: string, tipo: Tipo, distrito = 1, extra: Partial<Case> = {}): Case => ({
  id, distrito, ordem: 1, titulo: id, tipo, conceitos: [`k-${id}`], chefe: false, historia: '', pergunta: '', pistas: [],
  dicas: ['a', 'b', 'c'], explicacao: '', permiteVazio: false, correcao: { ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: true },
  area: 'atendimento', dificuldade: 1, minutos: 8, pedirConfianca: false, porQue: {}, variantes: [], permiteDuckdb: false, ...extra,
});
const variante = { pergunta: 'v', opcoes: ['a', 'b'], resposta: 0, porQue: {} };

const CASOS = [
  mk('d1-01', 'investigacao'), mk('d1-02', 'prever-saida', 1, { variantes: [variante, variante] }), mk('d1-03', 'logica', 1, { tempoLimite: 90 }),
  mk('d1-04', 'prever-saida', 1, { variantes: [variante] }), mk('d2-01', 'dados-sujos', 2), mk('d2-02', 'investigacao', 2),
  mk('d2-14', 'investigacao', 2, { etapas: [{ pergunta: 'a' } as never, { pergunta: 'b' } as never] }),
  mk('d3-01', 'achar-erro', 3), mk('d4-01', 'investigacao', 4),
];
const EXPRESSA = [mk('x-01', 'investigacao', 0), mk('x-02', 'investigacao', 0)];
const CARTOES = [
  { id: 'est-media', area: 'estatistica' }, { id: 'est-p', area: 'estatistica' }, { id: 'sql-join', area: 'sql' },
] as const;
const CASES_SELECAO = [
  { id: 'telecom-churn', setor: 'telecom', etapas: [{ tipo: 'pedido' }, { tipo: 'estrutura' }, { tipo: 'estimativa' }] },
  { id: 'banco-inad', setor: 'banco', etapas: [{ tipo: 'pedido' }, { tipo: 'estrutura' }, { tipo: 'sql' }] },
] as const;

function resolvidos(ids: string[], p: Progress = emptyProgress()): Progress {
  for (const id of ids) p = recordResult(p, id, { correct: true, hintsUsed: 0 }, new Date(T0 - 86_400_000));
  return p;
}
const fontes = (p: Progress, light = false): FontesTecnico => fontesDoSimulado(p, CASOS, EXPRESSA, [...CARTOES], [...CASES_SELECAO], light);

describe('simulado de entrevista técnica: de onde vêm os itens', () => {
  it('computador: SQL dos casos D1–D3 resolvidos (sem etapas) e da trilha expressa; o resto fica de fora', () => {
    const f = fontes(resolvidos(['d1-01', 'd2-01', 'd2-14', 'd4-01', 'd1-02']));
    expect(f.sql).toEqual(['d1-01', 'd2-01', 'x-01', 'x-02']);
    expect(f.cartoesEstatistica).toEqual(['est-media', 'est-p']);
    expect(f.cases).toEqual([
      { id: 'telecom-churn', setor: 'telecom', etapas: [{ indice: 0, tipo: 'pedido' }, { indice: 1, tipo: 'estrutura' }] },
      { id: 'banco-inad', setor: 'banco', etapas: [{ indice: 0, tipo: 'pedido' }, { indice: 1, tipo: 'estrutura' }] },
    ]);
  });

  it('celular: sem SQL; prever a saída e lógica dos casos resolvidos, com todas as variantes', () => {
    const f = fontes(resolvidos(['d1-01', 'd1-02', 'd1-03']), true);
    expect(f.sql).toEqual([]);
    expect(f.escolhas).toEqual([{ caseId: 'd1-02', variantes: [0, 1, 2] }, { caseId: 'd1-03', variantes: [0] }]);
  });

  it('com menos de 2 escolhas resolvidas, entram as de prever a saída do D1 ainda não resolvidas, só pelas variantes', () => {
    const f = fontes(emptyProgress(), true);
    expect(f.escolhas).toEqual([{ caseId: 'd1-02', variantes: [1, 2] }, { caseId: 'd1-04', variantes: [1] }]);
  });
});

describe('simulado de entrevista técnica: sorteio', () => {
  const p = resolvidos(['d1-01', 'd2-01', 'd2-02', 'd1-02']);
  it('2 SQL, 1 conceito de estatística e 1 case curto, nessa ordem', () => {
    for (let s = 1; s <= 50; s++) {
      const itens = montarSimuladoTecnico(s, fontes(p));
      expect(itens.map((i) => i.tipo === 'apt' ? 'tec' : i.tipo)).toEqual(['sql', 'sql', 'tec', 'case']);
      expect(itens[0]).not.toEqual(itens[1]);
    }
  });

  it('o conceito de estatística é cartão técnico de estatística ou questão de escolha (métricas)', () => {
    const tipos = new Set<string>();
    for (let s = 1; s <= 60; s++) {
      const it = montarSimuladoTecnico(s, fontes(p))[2];
      tipos.add(it.tipo);
      if (it.tipo === 'tec') expect(['est-media', 'est-p']).toContain(it.cartaoId);
      if (it.tipo === 'apt') { expect(it.categoria).toBe('metricas'); expect(it.seed).toBeGreaterThan(0); }
    }
    expect(tipos).toEqual(new Set(['tec', 'apt']));
  });

  it('é determinístico pela semente e muda com ela', () => {
    expect(montarSimuladoTecnico(7, fontes(p))).toEqual(montarSimuladoTecnico(7, fontes(p)));
    const varios = new Set(Array.from({ length: 20 }, (_, s) => JSON.stringify(montarSimuladoTecnico(s + 1, fontes(p)))));
    expect(varios.size).toBeGreaterThan(5);
  });

  it('não repete itens do simulado anterior quando há alternativa', () => {
    for (let s = 1; s <= 40; s++) {
      const a = montarSimuladoTecnico(s, fontes(p));
      const b = montarSimuladoTecnico(s + 1000, fontes(p), a.map(chaveDoItem));
      const antes = new Set(a.map(chaveDoItem));
      // SQL: 5 candidatos (3 resolvidos + 2 da expressa), sobram 3 → nenhum repete; case: 4 etapas, sobram 3.
      for (const it of b) if (it.tipo !== 'tec' && it.tipo !== 'apt') expect(antes.has(chaveDoItem(it))).toBe(false);
      if (a[2].tipo === 'tec' && b[2].tipo === 'tec') expect(b[2].cartaoId).not.toBe(a[2].cartaoId);
    }
  });

  it('celular: as 2 questões de SQL viram escolhas (prever a saída/lógica), com a variante sorteada', () => {
    const itens = montarSimuladoTecnico(3, fontes(resolvidos(['d1-02', 'd1-03']), true));
    expect(itens.slice(0, 2).map((i) => i.tipo)).toEqual(['escolha', 'escolha']);
    for (const it of itens.slice(0, 2)) if (it.tipo === 'escolha') expect(it.caseId === 'd1-03' ? [0] : [0, 1, 2]).toContain(it.variante);
  });

  it('chave do item: o mesmo caso em SQL ou escolha conta como repetido', () => {
    expect(chaveDoItem({ tipo: 'sql', caseId: 'd1-01' })).toBe('caso:d1-01');
    expect(chaveDoItem({ tipo: 'escolha', caseId: 'd1-01', variante: 2 })).toBe('caso:d1-01');
    expect(chaveDoItem({ tipo: 'tec', cartaoId: 'est-p' })).toBe('tec:est-p');
    expect(chaveDoItem({ tipo: 'apt', categoria: 'metricas', seed: 9, dificuldade: 2 })).toBe('apt:metricas:9:2');
    expect(chaveDoItem({ tipo: 'case', caseId: 'telecom-churn', etapa: 1, setor: 'telecom', tipoEtapa: 'estrutura' })).toBe('case:telecom-churn#2');
  });
});

describe('simulado de entrevista técnica: tempo, respostas e pausa', () => {
  const p = resolvidos(['d1-01', 'd2-01']);
  const novo = () => iniciarTecnico(11, fontes(p), [], T0, false);

  it('30 minutos; o tempo restante sai do relógio, não de um contador', () => {
    const e = novo();
    expect(DURACAO_TECNICO).toBe(1800);
    expect(e.duracao).toBe(1800);
    expect(e.itens).toHaveLength(4);
    expect(tempoRestanteTecnico(e, seg(0))).toBe(1800);
    expect(tempoRestanteTecnico(e, seg(61.2))).toBe(1739);
    expect(tempoRestanteTecnico(e, seg(4000))).toBe(0);
  });

  it('texto acessível do tempo e avisos só nas marcas (a cada 5 min e no último minuto)', () => {
    expect(textoDoTempo(1800)).toBe('Faltam 30 minutos');
    expect(textoDoTempo(61)).toBe('Faltam 1 minuto e 1 segundo');
    expect(textoDoTempo(59)).toBe('Faltam 59 segundos');
    expect(textoDoTempo(1)).toBe('Falta 1 segundo');
    expect(textoDoTempo(0)).toBe('Tempo esgotado');
    expect(avisoDeTempo(1500)).toBe('Faltam 25 minutos');
    expect(avisoDeTempo(1499)).toBeNull();
    expect(avisoDeTempo(60)).toBe('Falta 1 minuto');
    expect(avisoDeTempo(1800)).toBeNull();
  });

  it('respostas: escolha pode ser trocada; SQL certo fica travado; cartão por autoavaliação; tempo por item', () => {
    let e = novo();
    e = entregaSql(e, false, seg(100));
    e = entregaSql(e, true, seg(200));
    e = entregaSql(e, false, seg(210));
    expect(e.respostas[0]).toEqual({ correto: true, tentativas: 2 });
    e = irParaItem(e, 3, seg(300));
    expect(e.tempos[0]).toBe(300_000);
    e = responderEscolha(e, 1, false, seg(320));
    e = responderEscolha(e, 0, true, seg(330));
    expect(e.respostas[3]).toEqual({ escolha: 0, correto: true, tentativas: 2 });
    e = irParaItem(e, 2, seg(340));
    e = autoavaliar(e, false, seg(400));
    expect(e.respostas[2]).toEqual({ correto: false, tentativas: 1 });
    expect(e.tempos[3]).toBe(40_000);
    expect(resultadoDoItem(e.respostas[1])).toBe('sem-resposta');
    expect(resultadoDoItem(e.respostas[0])).toBe('certo');
    expect(resultadoDoItem(e.respostas[2])).toBe('errado');
  });

  it('pausa congela o relógio, bloqueia respostas e conta no relatório', () => {
    let e = novo();
    e = pausarTecnico(e, seg(600));
    expect(e.pausas).toBe(1);
    expect(tempoRestanteTecnico(e, seg(5000))).toBe(1200);
    expect(verificarTempoTecnico(e, seg(5000))).toBe(e);
    expect(entregaSql(e, true, seg(700))).toBe(e);
    expect(pausarTecnico(e, seg(700))).toBe(e);
    e = retomarTecnico(e, seg(1600));
    expect(tempoRestanteTecnico(e, seg(1600))).toBe(1200);
    expect(e.tempos[0]).toBe(600_000);
    e = entregaSql(e, true, seg(1700));
    expect(e.tempos[0]).toBe(600_000); // continua contando só ao sair do item
    e = irParaItem(e, 1, seg(1700));
    expect(e.tempos[0]).toBe(700_000);
    // O tempo acaba 1200 s depois de retomar.
    expect(verificarTempoTecnico(e, seg(2799)).entregue).toBe(false);
    const fim = verificarTempoTecnico(e, seg(2900));
    expect(fim.entregue).toBe(true);
    expect(fim.motivo).toBe('tempo');
    expect(fim.fim).toBe(seg(2800));
    expect(fim.tempos[1]).toBe(1_100_000);
    const r = relatorioTecnico(fim);
    expect(r.houvePausa).toBe(true);
    expect(r.pausas).toBe(1);
  });

  it('tempo esgotado: itens sem resposta contam como não respondidos, não como erro', () => {
    let e = novo();
    e = entregaSql(e, false, seg(100));
    e = verificarTempoTecnico(e, seg(1801));
    expect(e.entregue).toBe(true);
    expect(responderEscolha(e, 0, true, seg(1900))).toBe(e);
    const r = relatorioTecnico(e);
    expect(r).toMatchObject({ total: 4, acertos: 0, erros: 1, semResposta: 3, motivo: 'tempo', houvePausa: false });
    expect(r.itens.map((i) => i.resultado)).toEqual(['errado', 'sem-resposta', 'sem-resposta', 'sem-resposta']);
    expect(r.revisar.map((i) => i.resultado)).toEqual(['errado', 'sem-resposta', 'sem-resposta', 'sem-resposta']);
  });

  it('entregar pausado fecha a pausa sem contar o tempo parado', () => {
    let e = pausarTecnico(novo(), seg(100));
    e = entregarTecnico(e, seg(900));
    expect(e.entregue).toBe(true);
    expect(e.motivo).toBe('entrega');
    expect(e.pausadoEm).toBeUndefined();
    expect(e.pausadoMs).toBe(800_000);
    expect(relatorioTecnico(e).tempoUsado).toBe(100);
  });

  it('estado salvo: lê o próprio formato e recusa o resto', () => {
    const e = entregaSql(novo(), true, seg(10));
    expect(lerEstadoTecnico(JSON.stringify(e))).toEqual(e);
    expect(lerEstadoTecnico(null)).toBeNull();
    expect(lerEstadoTecnico('{')).toBeNull();
    expect(lerEstadoTecnico(JSON.stringify({ ...e, v: 2 }))).toBeNull();
    expect(lerEstadoTecnico(JSON.stringify({ ...e, tempos: [1] }))).toBeNull();
    expect(lerEstadoTecnico(JSON.stringify({ ...e, itens: [{ tipo: 'outro' }, ...e.itens.slice(1)] }))).toBeNull();
    expect(lerEstadoTecnico(JSON.stringify({ ...e, atual: 9 }))).toBeNull();
  });
});

describe('simulado de entrevista técnica: registro no progresso', () => {
  const base = registrarCartaoTecnico(resolvidos(['d1-01', 'd2-01', 'd1-02']), 'est-p', true, new Date(T0 - 86_400_000));
  const itens: ItemTecnico[] = [
    { tipo: 'sql', caseId: 'd1-01' }, { tipo: 'sql', caseId: 'x-01' },
    { tipo: 'tec', cartaoId: 'est-media' }, { tipo: 'case', caseId: 'telecom-churn', etapa: 1, setor: 'telecom', tipoEtapa: 'estrutura' },
  ];
  const estado = (): EstadoTecnico => ({ ...iniciarTecnico(1, fontes(base), [], T0, false), itens: [...itens] });

  it('grava o histórico, os eventos e manda para a revisão só o que errou, do jeito de cada tipo', () => {
    let e = estado();
    e = entregaSql(e, false, seg(100));               // d1-01 errado → revisão do caso amanhã
    e = irParaItem(e, 1, seg(100));
    e = entregaSql(e, false, seg(200));               // x-01 errado → fora da revisão
    e = irParaItem(e, 2, seg(200));
    e = autoavaliar(e, false, seg(260));              // est-media errado → tec: amanhã
    e = entregarTecnico(e, seg(300));                 // case sem resposta
    const agora = new Date(seg(300));
    const p = registrarSimuladoTecnico(base, e, agora);
    const amanha = '2027-01-12';
    expect(p.reviews['d1-01']).toMatchObject({ step: 0, due: amanha });
    expect(p.reviews['x-01']).toBeUndefined();
    expect(p.reviews['tec:est-media']).toMatchObject({ step: 0, due: amanha });
    expect(Object.keys(p.reviews).filter((k) => k.startsWith('telecom'))).toEqual([]);
    const evs = p.events.slice(base.events.length);
    expect(evs.map((x) => [x.caseId, x.modo, x.correto])).toEqual([
      ['d1-01', 'entrevista', false], ['x-01', 'entrevista', false], ['tec:est-media', 'entrevista', false],
    ]);
    const reg = Object.values(p.simuladosTecnicos ?? {});
    expect(reg).toHaveLength(1);
    expect(reg[0]).toMatchObject({ seed: 1, motivo: 'entrega', pausas: 0, leve: false });
    expect(reg[0].itens.map((i) => [i.chave, i.resultado, i.segundos])).toEqual([
      ['caso:d1-01', 'errado', 100], ['caso:x-01', 'errado', 100], ['tec:est-media', 'errado', 100], ['case:telecom-churn#2', 'sem-resposta', 0],
    ]);
    expect(simuladoTecnicoValido(reg[0].id, reg[0])).toBe(true);
    expect(ultimoSimuladoTecnico(p)).toEqual(['caso:d1-01', 'caso:x-01', 'tec:est-media', 'case:telecom-churn#2']);
    // De novo: nada muda.
    expect(registrarSimuladoTecnico(p, e, agora)).toBe(p);
  });

  it('acerto não mexe na revisão; case certo grava o evento da etapa (modo case); questão de métricas vai como apt:', () => {
    let e: EstadoTecnico = { ...estado(), itens: [{ tipo: 'apt', categoria: 'metricas', seed: 5, dificuldade: 2 } as const, itens[3]] , respostas: [{ tentativas: 0 }, { tentativas: 0 }], tempos: [0, 0] };
    e = responderEscolha(e, 1, false, seg(30));
    e = irParaItem(e, 1, seg(30));
    e = responderEscolha(e, 2, true, seg(50));
    e = entregarTecnico(e, seg(60));
    const p = registrarSimuladoTecnico(base, e, new Date(seg(60)));
    expect(p.reviews['apt:metricas']).toMatchObject({ step: 0, due: '2027-01-12' });
    const evs = p.events.slice(base.events.length);
    expect(evs.map((x) => [x.caseId, x.modo, x.tipo, x.correto])).toEqual([
      ['metricas:5:2', 'aptidao', 'metricas', false], ['telecom-churn#2', 'case', 'estrutura', true],
    ]);
  });

  it('caso com revisão encerrada reabre amanhã; revisão já vencida continua vencida', () => {
    const p0: Progress = { ...base, reviews: { ...base.reviews, 'd1-01': { ...base.reviews['d1-01'], done: true }, 'd2-01': { ...base.reviews['d2-01'], due: '2027-01-02' } } };
    let e: EstadoTecnico = { ...estado(), itens: [{ tipo: 'sql', caseId: 'd1-01' } as const, { tipo: 'sql', caseId: 'd2-01' } as const], respostas: [{ tentativas: 0 }, { tentativas: 0 }], tempos: [0, 0] };
    e = entregaSql(e, false, seg(10));
    e = irParaItem(e, 1, seg(10));
    e = entregaSql(e, false, seg(20));
    const p = registrarSimuladoTecnico(p0, entregarTecnico(e, seg(30)), new Date(seg(30)));
    expect(p.reviews['d1-01']).toMatchObject({ step: 0, due: '2027-01-12' });
    expect(p.reviews['d1-01'].done).toBeUndefined();
    expect(p.reviews['d2-01'].due).toBe('2027-01-02');
  });
});

describe('simulado de entrevista técnica: histórico com mescla segura', () => {
  const reg = (id: string, fim: string, extra: Partial<SimuladoTecnicoRegistro> = {}): SimuladoTecnicoRegistro => ({
    id, seed: 1, inicio: fim, fim, updatedAt: fim, motivo: 'entrega', pausas: 0, leve: false,
    itens: [{ chave: 'caso:d1-01', tipo: 'sql', resultado: 'certo', segundos: 30 }], ...extra,
  });
  const a = { 'st-1': reg('st-1', '2027-01-10T10:00:00.000Z'), 'st-2': reg('st-2', '2027-01-11T10:00:00.000Z') };
  const b = { 'st-2': reg('st-2', '2027-01-11T10:00:00.000Z', { pausas: 1 }), 'st-3': reg('st-3', '2027-01-12T10:00:00.000Z') };

  it('união por id, comutativa e idempotente', () => {
    const m = mergeSimuladosTecnicos(a, b)!;
    expect(Object.keys(m).sort()).toEqual(['st-1', 'st-2', 'st-3']);
    expect(mergeSimuladosTecnicos(b, a)).toEqual(m);
    expect(mergeSimuladosTecnicos(m, m)).toEqual(m);
    expect(mergeSimuladosTecnicos(undefined, undefined)).toBeUndefined();
    expect(mergeSimuladosTecnicos(a, undefined)).toEqual(a);
  });

  it('mergeProgress, nuvem (toRows/fromRows), validação e transferência levam o histórico', () => {
    const pa: Progress = { ...emptyProgress(), simuladosTecnicos: a };
    const pb: Progress = { ...emptyProgress(), simuladosTecnicos: b };
    const m = mergeProgress(pa, pb);
    expect(Object.keys(m.simuladosTecnicos!).sort()).toEqual(['st-1', 'st-2', 'st-3']);
    expect('simuladosTecnicos' in mergeProgress(emptyProgress(), emptyProgress())).toBe(false);
    const linhas = toRows(m, 'u1');
    expect(linhas.filter((r) => r.item_id.startsWith('simt:')).map((r) => [r.item_id, r.updated_at])).toEqual([
      ['simt:st-1', '2027-01-10T10:00:00.000Z'], ['simt:st-2', '2027-01-11T10:00:00.000Z'], ['simt:st-3', '2027-01-12T10:00:00.000Z'],
    ]);
    expect(fromRows(linhas).simuladosTecnicos).toEqual(m.simuladosTecnicos);
    expect(sanearProgresso(JSON.parse(JSON.stringify(m))).progress.simuladosTecnicos).toEqual(m.simuladosTecnicos);
    expect(juntarImportado(pa, pb).simuladosTecnicos).toEqual(m.simuladosTecnicos);
  });

  it('item malformado fica de fora (local, importação e nuvem)', () => {
    const ruins: unknown[] = [3, null, { ...reg('st-9', 'x'), id: 'outro' }, { ...reg('st-9', 'x'), itens: [{ chave: 1 }] },
      { ...reg('st-9', 'x'), motivo: 'sei-la' }, { ...reg('st-9', 'x'), fim: '' }, { ...reg('st-9', 'x'), itens: [{ chave: 'a', tipo: 'sql', resultado: 'talvez', segundos: 1 }] }];
    for (const ruim of ruins) {
      expect(simuladoTecnicoValido('st-9', ruim)).toBe(false);
      const s = sanearProgresso({ ...emptyProgress(), simuladosTecnicos: { 'st-9': ruim } });
      expect(s.progress.simuladosTecnicos).toEqual({});
      expect(s.descartados).toBe(1);
      expect(fromRows([{ item_id: 'simt:st-9', data: ruim }]).simuladosTecnicos).toBeUndefined();
    }
    expect('simuladosTecnicos' in sanearProgresso(emptyProgress()).progress).toBe(false);
  });
});

describe('simulado de entrevista técnica: o que revisar', () => {
  it('cada tipo diz para onde ir e se volta na revisão (só os errados voltam)', () => {
    expect(ondeRevisar({ tipo: 'sql', caseId: 'd1-01' }, 'errado')).toEqual({ href: '#/caso/d1-01', texto: 'Volta na sua Revisão amanhã, na base B.' });
    expect(ondeRevisar({ tipo: 'escolha', caseId: 'd1-02', variante: 1 }, 'sem-resposta')).toEqual({ href: '#/caso/d1-02', texto: 'Ficou sem resposta: refaça o caso quando puder.' });
    expect(ondeRevisar({ tipo: 'sql', caseId: 'x-03' }, 'errado').href).toBe('#/caso/x-03');
    expect(ondeRevisar({ tipo: 'sql', caseId: 'x-03' }, 'errado').texto).toMatch(/trilha expressa não entra na revisão/);
    expect(ondeRevisar({ tipo: 'tec', cartaoId: 'est-p' }, 'errado')).toEqual({ href: '#/selecao/entrevista', texto: 'O cartão volta na sua Revisão amanhã.' });
    expect(ondeRevisar({ tipo: 'apt', categoria: 'metricas', seed: 1, dificuldade: 1 }, 'errado')).toEqual({ href: '#/selecao/treino/metricas', texto: 'Métricas de modelo volta na sua Revisão amanhã, com uma questão nova.' });
    expect(ondeRevisar({ tipo: 'case', caseId: 'telecom-churn', etapa: 0, setor: 'telecom', tipoEtapa: 'pedido' }, 'errado')).toEqual({ href: '#/selecao/case/telecom-churn', texto: 'Refaça o case na Sala de Cases (os cases não entram na revisão).' });
  });

  it('rótulo de cada tipo', () => {
    expect(rotuloDoTipo({ tipo: 'sql', caseId: 'd1-01' })).toBe('SQL');
    expect(rotuloDoTipo({ tipo: 'escolha', caseId: 'd1-01', variante: 0 })).toBe('SQL (escolha)');
    expect(rotuloDoTipo({ tipo: 'tec', cartaoId: 'x' })).toBe('Estatística (cartão técnico)');
    expect(rotuloDoTipo({ tipo: 'apt', categoria: 'metricas', seed: 1, dificuldade: 1 })).toBe('Estatística (métricas)');
    expect(rotuloDoTipo({ tipo: 'case', caseId: 'a', etapa: 1, setor: 'banco', tipoEtapa: 'estrutura' })).toBe('Case curto (estrutura)');
  });
});

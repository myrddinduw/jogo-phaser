import { describe, expect, it } from 'vitest';
import { CATEGORIAS, gerarQuestao } from '../src/aptidao';
import type { CategoriaAptidao } from '../src/aptidao/types';
import {
  CONFIG_SIMULADO, acertoRecente, agendarRevisaoApt, ajustarTreino, aptId, categoriaDeAptId, corrigir, entregar,
  estatisticaSemanal, eventoDaResposta, eventosDoSimulado, iniciarSimulado, irPara, itemDaTrilha, lerEstado,
  montarSimulado, novaSemente, pontoFraco, pular, questaoDaRevisao, questaoDoItem, registrarRevisaoApt,
  registrarSimulado, responder, sementesVistas, tempoRestante, treinoInicial, verificarTempo, voltar,
  type EstadoSimulado,
} from '../src/aptidao/simulado';
import { emptyProgress, recordEvent, type Progress, type ProgressEvent } from '../src/progress/model';

const T0 = new Date('2026-12-21T12:00:00Z').getTime();
const seg = (s: number) => T0 + s * 1000;

function evento(categoria: CategoriaAptidao, seed: number, correto: boolean, at: string, segundos = 30): ProgressEvent {
  return { at, caseId: `${categoria}:${seed}:1`, tipo: categoria, conceitos: [categoria], modo: 'aptidao', correto, dicas: 0, segundos };
}

describe('montarSimulado', () => {
  it('10 min = 12 questões, 20 min = 25 questões', () => {
    expect(montarSimulado(10, 1).itens).toHaveLength(12);
    expect(montarSimulado(20, 1).itens).toHaveLength(25);
    expect(montarSimulado(10, 1).duracao).toBe(600);
    expect(montarSimulado(20, 1).duracao).toBe(1200);
    expect(CONFIG_SIMULADO[10]).toEqual({ questoes: 12, duracao: 600 });
  });

  it('é determinístico pela semente e muda com a semente', () => {
    expect(montarSimulado(20, 5)).toEqual(montarSimulado(20, 5));
    expect(montarSimulado(20, 5)).not.toEqual(montarSimulado(20, 6));
  });

  it('mistura categorias: todas as 8 (com métricas) no de 20 e no de 10, sem duas iguais seguidas', () => {
    for (let s = 1; s <= 200; s++) {
      for (const tipo of [10, 20] as const) {
        const { itens } = montarSimulado(tipo, s);
        const cats = new Set(itens.map((i) => i.categoria));
        expect(cats.size).toBe(CATEGORIAS.length);
        expect(cats.has('metricas')).toBe(true);
        for (let i = 1; i < itens.length; i++) expect(itens[i].categoria).not.toBe(itens[i - 1].categoria);
      }
    }
  });

  it('dificuldade crescente: começa em 1, termina em 3 e nunca desce', () => {
    for (const tipo of [10, 20] as const) {
      const { itens } = montarSimulado(tipo, 3);
      expect(itens[0].dificuldade).toBe(1);
      expect(itens[itens.length - 1].dificuldade).toBe(3);
      expect(itens.some((i) => i.dificuldade === 2)).toBe(true);
      for (let i = 1; i < itens.length; i++) expect(itens[i].dificuldade).toBeGreaterThanOrEqual(itens[i - 1].dificuldade);
    }
  });

  it('as questões geradas são válidas e não se repetem', () => {
    for (let s = 1; s <= 30; s++) {
      const { itens } = montarSimulado(20, s);
      const qs = itens.map(questaoDoItem);
      expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
      expect(new Set(qs.map((q) => q.enunciado + q.opcoes.join('|') + (q.figuraSvg ?? ''))).size).toBe(qs.length);
      for (const q of qs) expect(q.resposta).toBeLessThan(q.opcoes.length);
    }
  });
});

describe('estado do simulado', () => {
  const novo = () => iniciarSimulado(10, 7, T0);

  it('começa na questão 0, sem respostas, com o tempo cheio', () => {
    const e = novo();
    expect(e.atual).toBe(0);
    expect(e.respostas.every((r) => r === null)).toBe(true);
    expect(tempoRestante(e, T0)).toBe(600);
    expect(tempoRestante(e, seg(61.4))).toBe(539);
  });

  it('tempo restante vem de início e agora (sobrevive a recarregar)', () => {
    const e = lerEstado(JSON.stringify(novo()))!;
    expect(tempoRestante(e, seg(300))).toBe(300);
    expect(tempoRestante(e, seg(9999))).toBe(0);
  });

  it('responder grava a escolha, mede o tempo da questão e vai para a próxima', () => {
    let e = novo();
    e = responder(e, 2, seg(20));
    expect(e.respostas[0]).toBe(2);
    expect(e.tempos[0]).toBe(20_000);
    expect(e.atual).toBe(1);
    e = responder(e, 0, seg(50));
    expect(e.tempos[1]).toBe(30_000);
    expect(e.atual).toBe(2);
  });

  it('pular marca a questão e segue; voltar e ir para N navegam e somam o tempo', () => {
    let e = novo();
    e = pular(e, seg(10));
    expect(e.pulos[0]).toBe(true);
    expect(e.atual).toBe(1);
    e = voltar(e, seg(15));
    expect(e.atual).toBe(0);
    expect(e.tempos[1]).toBe(5_000);
    e = responder(e, 1, seg(25));
    expect(e.tempos[0]).toBe(20_000);
    expect(e.pulos[0]).toBe(false);
    e = irPara(e, 9, seg(30));
    expect(e.atual).toBe(9);
    e = voltar(irPara(e, 0, seg(31)), seg(32));
    expect(e.atual).toBe(0); // não passa do começo
    expect(irPara(e, 99, seg(33)).atual).toBe(0); // índice inválido não muda
  });

  it('responder a última vai para a primeira pendente; com tudo respondido fica onde está', () => {
    let e = novo();
    e = pular(e, seg(1));
    for (let i = 1; i < 12; i++) e = responder(e, 0, seg(1 + i));
    expect(e.atual).toBe(0);
    e = responder(e, 1, seg(20));
    expect(e.atual).toBe(0);
  });

  it('ao zerar o tempo, entrega sozinho; a questão atual conta só até o fim do tempo', () => {
    let e = novo();
    e = responder(e, 0, seg(100));
    e = verificarTempo(e, seg(700));
    expect(e.entregue).toBe(true);
    expect(e.motivo).toBe('tempo');
    expect(e.fim).toBe(seg(600));
    expect(e.tempos[1]).toBe(500_000);
    // depois de entregue, nada muda
    expect(responder(e, 1, seg(701))).toBe(e);
    expect(verificarTempo(novo(), seg(10)).entregue).toBe(false);
  });

  it('ações depois do tempo esgotado entregam em vez de responder', () => {
    const e = responder(novo(), 0, seg(601));
    expect(e.entregue).toBe(true);
    expect(e.respostas[0]).toBeNull();
  });

  it('lerEstado recusa texto inválido ou de outro formato', () => {
    expect(lerEstado('lixo')).toBeNull();
    expect(lerEstado('null')).toBeNull();
    expect(lerEstado(JSON.stringify({ v: 99 }))).toBeNull();
    const e = novo();
    expect(lerEstado(JSON.stringify({ ...e, respostas: [1] }))).toBeNull();
    expect(lerEstado(JSON.stringify(e))).toEqual(e);
  });
});

function respondeTudo(e: EstadoSimulado, certas: number[], erradasEmBranco: number[] = []): EstadoSimulado {
  let t = 0;
  for (let i = 0; i < e.itens.length; i++) {
    e = irPara(e, i, seg(t));
    if (erradasEmBranco.includes(i)) continue;
    const q = questaoDoItem(e.itens[i]);
    const escolha = certas.includes(i) ? q.resposta : (q.resposta + 1) % q.opcoes.length;
    t += 10;
    e = responder(e, escolha, seg(t));
  }
  return entregar(e, seg(t));
}

describe('corrigir', () => {
  it('nota geral, por categoria, tempo médio e erradas (em branco também aparecem)', () => {
    const e = respondeTudo(iniciarSimulado(10, 7, T0), [0, 1, 2, 3, 4, 5, 6, 7], [11]);
    const r = corrigir(e);
    expect(r.total).toBe(12);
    expect(r.acertos).toBe(8);
    expect(r.nota).toBeCloseTo(8 / 12);
    const somaCat = Object.values(r.porCategoria).reduce((a, c) => a + c!.total, 0);
    expect(somaCat).toBe(12);
    expect(Object.values(r.porCategoria).reduce((a, c) => a + c!.acertos, 0)).toBe(8);
    expect(r.erradas.map((x) => x.indice)).toEqual([8, 9, 10, 11]);
    expect(r.erradas[3].escolha).toBeNull();
    expect(r.erradas[0].questao.id).toBe(questaoDoItem(e.itens[8]).id);
    // 11 respondidas com 10 s cada (a 12ª em branco não soma tempo) → 110 s ÷ 12 questões
    expect(r.tempoMedio).toBeCloseTo(110 / 12);
  });
});

describe('eventos e revisão do simulado', () => {
  it('cada questão respondida vira um evento aptidao com o tempo dela', () => {
    const e = respondeTudo(iniciarSimulado(10, 7, T0), [0, 1], [5]);
    const evs = eventosDoSimulado(e);
    expect(evs).toHaveLength(11);
    const q0 = questaoDoItem(e.itens[0]);
    expect(evs[0]).toMatchObject({ caseId: q0.id, tipo: q0.categoria, conceitos: [q0.categoria], modo: 'aptidao', correto: true, segundos: 10, dicas: 0 });
    expect(evs[2].correto).toBe(false);
    expect(new Set(evs.map((x) => x.at)).size).toBe(11);
  });

  it('registrarSimulado grava eventos e põe cada categoria com erro na revisão (passo 0, amanhã); repetir não duplica', () => {
    const e = respondeTudo(iniciarSimulado(10, 7, T0), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter((i) => i !== 3 && i !== 4));
    const errCats = new Set([3, 4].map((i) => e.itens[i].categoria));
    const agora = new Date(e.fim!);
    let p = registrarSimulado(emptyProgress(), e, agora);
    expect(p.events).toHaveLength(12);
    expect(Object.keys(p.reviews).sort()).toEqual([...errCats].map(aptId).sort());
    for (const r of Object.values(p.reviews)) expect(r).toMatchObject({ step: 0, due: '2026-12-22' });
    p = registrarSimulado(p, e, agora);
    expect(p.events).toHaveLength(12);
  });

  it('agendarRevisaoApt: erro volta o passo para 0 e reabre item encerrado', () => {
    const agora = new Date('2026-12-21T12:00:00');
    let p: Progress = { ...emptyProgress(), reviews: { 'apt:logica': { caseId: 'apt:logica', step: 3, due: '2026-12-30', updatedAt: 'x' } } };
    p = agendarRevisaoApt(p, 'logica', agora);
    expect(p.reviews['apt:logica']).toMatchObject({ step: 0, due: '2026-12-22' });
    p = { ...p, reviews: { 'apt:logica': { caseId: 'apt:logica', step: 5, due: '2026-12-01', done: true, updatedAt: 'x' } } };
    p = agendarRevisaoApt(p, 'logica', agora);
    expect(p.reviews['apt:logica'].done).toBeFalsy();
    expect(p.reviews['apt:logica'].step).toBe(0);
  });

  it('ids apt:<categoria>', () => {
    expect(aptId('matrizes')).toBe('apt:matrizes');
    expect(categoriaDeAptId('apt:matrizes')).toBe('matrizes');
    expect(categoriaDeAptId('apt:xyz')).toBeNull();
    expect(categoriaDeAptId('d1-01')).toBeNull();
  });
});

describe('questão de revisão apt:', () => {
  it('nunca repete uma semente nem um enunciado já visto da categoria', () => {
    let p = emptyProgress();
    p = { ...p, reviews: { 'apt:sequencias': { caseId: 'apt:sequencias', step: 0, due: '2026-12-21', updatedAt: '2026-12-20T10:00:00Z' } } };
    const vistos = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const q = questaoDaRevisao(p, 'apt:sequencias')!;
      expect(q.categoria).toBe('sequencias');
      const chave = q.enunciado + q.opcoes.join('|') + (q.figuraSvg ?? '');
      expect(vistos.has(chave)).toBe(false);
      vistos.add(chave);
      p = registrarRevisaoApt(p, 'apt:sequencias', q, q.resposta, 20, new Date(T0 + i * 60_000));
      // continua na fila para o teste (passo volta por erro simulado)
      p = { ...p, reviews: { 'apt:sequencias': { ...p.reviews['apt:sequencias'], done: false } } };
    }
    expect(sementesVistas(p, 'sequencias').size).toBe(40);
  });

  it('é estável para o mesmo progresso (não muda a cada render)', () => {
    const p: Progress = { ...emptyProgress(), reviews: { 'apt:tabelas': { caseId: 'apt:tabelas', step: 1, due: '2026-12-21', updatedAt: 'a' } } };
    expect(questaoDaRevisao(p, 'apt:tabelas')).toEqual(questaoDaRevisao(p, 'apt:tabelas'));
    expect(questaoDaRevisao(p, 'apt:nada')).toBeNull();
    expect(questaoDaRevisao(p, 'd1-01')).toBeNull();
  });

  it('registrarRevisaoApt avança o item e grava o evento aptidao', () => {
    const agora = new Date('2026-12-21T12:00:00');
    let p: Progress = { ...emptyProgress(), reviews: { 'apt:logica': { caseId: 'apt:logica', step: 0, due: '2026-12-21', updatedAt: 'a' } } };
    const q = questaoDaRevisao(p, 'apt:logica')!;
    p = registrarRevisaoApt(p, 'apt:logica', q, q.resposta, 12, agora, 2);
    expect(p.reviews['apt:logica']).toMatchObject({ step: 1, due: '2026-12-24' });
    expect(p.events[0]).toMatchObject({ caseId: q.id, modo: 'aptidao', correto: true, segundos: 12, confianca: 2 });
  });

  it('novaSemente com 5.000 eventos da categoria escolhe em menos de 150 ms (antes: ~210 ms)', () => {
    for (const c of ['matrizes', 'sequencias'] as CategoriaAptidao[]) {
      const events = Array.from({ length: 5000 }, (_, i): ProgressEvent => ({
        ...evento(c, i + 1, i % 2 === 0, new Date(T0 + i * 1000).toISOString()), caseId: `${c}:${i + 1}:${(i % 3) + 1}`,
      }));
      const p: Progress = { ...emptyProgress(), events };
      const t = performance.now();
      const s = novaSemente(p, c, `perf-${c}`, 2);
      const ms = performance.now() - t;
      expect(s).toBeGreaterThan(5000);
      expect(ms, `${c}: ${ms.toFixed(1)} ms`).toBeLessThan(150);
    }
  });
  it('novaSemente pula as já vistas', () => {
    let p = emptyProgress();
    const s1 = novaSemente(p, 'deducao', 'base');
    p = recordEvent(p, evento('deducao', s1, true, '2026-12-21T10:00:00Z'));
    expect(novaSemente(p, 'deducao', 'base')).not.toBe(s1);
  });
});

describe('ponto fraco e acerto recente', () => {
  const hoje = '2026-12-21';
  const dia = (d: string) => `${d}T12:00:00`;
  it('sem dados → null', () => {
    expect(pontoFraco(emptyProgress(), hoje)).toBeNull();
  });

  it('pega a categoria com pior acerto nos últimos 7 dias (com mínimo de respostas)', () => {
    let p = emptyProgress();
    let s = 1;
    const add = (c: CategoriaAptidao, ok: boolean, d: string) => { p = recordEvent(p, evento(c, s++, ok, new Date(dia(d)).toISOString())); };
    // lógica: 1 de 3 (33%); porcentagem: 2 de 4 (50%); matrizes: 0 de 2 (abaixo do mínimo)
    add('logica', true, '2026-12-20'); add('logica', false, '2026-12-19'); add('logica', false, '2026-12-15');
    for (const ok of [true, true, false, false]) add('porcentagem', ok, '2026-12-21');
    add('matrizes', false, '2026-12-21'); add('matrizes', false, '2026-12-21');
    // fora da janela: não conta
    for (let i = 0; i < 5; i++) add('sequencias', false, '2026-12-14');
    expect(pontoFraco(p, hoje)).toBe('logica');
    const r = acertoRecente(p, hoje);
    expect(r.logica).toEqual({ respostas: 3, acertos: 1, taxa: 1 / 3 });
    expect(r.sequencias).toEqual({ respostas: 0, acertos: 0, taxa: null });
  });

  it('empate → a menos treinada', () => {
    let p = emptyProgress();
    let s = 1;
    const add = (c: CategoriaAptidao, ok: boolean) => { p = recordEvent(p, evento(c, s++, ok, new Date(dia(hoje)).toISOString())); };
    for (const ok of [true, false, true, false]) add('tabelas', ok); // 50%, 4 respostas
    for (const ok of [true, false, false, true, true, false]) add('deducao', ok); // 50%, 6 respostas
    expect(pontoFraco(p, hoje)).toBe('tabelas');
  });

  it('só eventos de modo aptidao contam', () => {
    let p = emptyProgress();
    for (let i = 0; i < 5; i++) p = recordEvent(p, { ...evento('logica', i, false, new Date(dia(hoje)).toISOString()), modo: 'caso' });
    expect(pontoFraco(p, hoje)).toBeNull();
  });
});

describe('treino livre', () => {
  it('sobe depois de 2 acertos seguidos e desce depois de 2 erros, entre 1 e 3', () => {
    let t = treinoInicial();
    expect(t.dificuldade).toBe(1);
    t = ajustarTreino(t, true); expect(t.dificuldade).toBe(1);
    t = ajustarTreino(t, true); expect(t.dificuldade).toBe(2);
    t = ajustarTreino(t, true); expect(t.dificuldade).toBe(2);
    t = ajustarTreino(t, false); t = ajustarTreino(t, true); expect(t.dificuldade).toBe(2);
    t = ajustarTreino(t, true); expect(t.dificuldade).toBe(3);
    t = ajustarTreino(ajustarTreino(t, true), true); expect(t.dificuldade).toBe(3);
    t = ajustarTreino(t, false); t = ajustarTreino(t, false); expect(t.dificuldade).toBe(2);
    t = ajustarTreino(t, false); expect(t.dificuldade).toBe(2);
    t = ajustarTreino(t, false); expect(t.dificuldade).toBe(1);
    t = ajustarTreino(ajustarTreino(t, false), false); expect(t.dificuldade).toBe(1);
  });

  it('eventoDaResposta monta o evento aptidao', () => {
    const q = gerarQuestao('velocidade', 3, 2);
    const ev = eventoDaResposta(q, q.resposta, 14.6, new Date(T0), 1);
    expect(ev).toEqual({
      at: new Date(T0).toISOString(), caseId: q.id, tipo: 'velocidade', conceitos: ['velocidade'], modo: 'aptidao',
      correto: true, dicas: 0, segundos: 15, confianca: 1,
    });
    expect(eventoDaResposta(q, (q.resposta + 1) % q.opcoes.length, 3, new Date(T0)).confianca).toBeUndefined();
  });
});

describe('para a integração (B4)', () => {
  it('estatisticaSemanal: acerto e tempo médio por categoria e semana (segunda-feira)', () => {
    let p = emptyProgress();
    p = recordEvent(p, evento('logica', 1, true, new Date('2026-12-21T10:00:00').toISOString(), 20)); // segunda
    p = recordEvent(p, evento('logica', 2, false, new Date('2026-12-27T10:00:00').toISOString(), 40)); // domingo, mesma semana
    p = recordEvent(p, evento('logica', 3, true, new Date('2026-12-15T10:00:00').toISOString(), 10)); // semana anterior
    p = recordEvent(p, evento('matrizes', 4, true, new Date('2026-12-22T10:00:00').toISOString(), 60));
    const st = estatisticaSemanal(p);
    expect(st.logica).toEqual([
      { semana: '2026-12-14', respostas: 1, acertos: 1, taxa: 1, tempoMedio: 10 },
      { semana: '2026-12-21', respostas: 2, acertos: 1, taxa: 0.5, tempoMedio: 30 },
    ]);
    expect(st.matrizes).toHaveLength(1);
    expect(st.sequencias).toEqual([]);
  });

  it('itemDaTrilha: revisão apt: vencida primeiro; senão o ponto fraco; sem dados, a categoria menos treinada', () => {
    const hoje = '2026-12-21';
    expect(itemDaTrilha(emptyProgress(), hoje)).toEqual({ tipo: 'treino', categoria: CATEGORIAS[0], motivo: 'menos-treinada', href: `#/selecao/treino/${CATEGORIAS[0]}` });
    let p = emptyProgress();
    for (let i = 0; i < 3; i++) p = recordEvent(p, evento('deducao', i, false, new Date(`${hoje}T10:00:0${i}`).toISOString()));
    expect(itemDaTrilha(p, hoje)).toMatchObject({ tipo: 'treino', categoria: 'deducao', motivo: 'ponto-fraco' });
    p = { ...p, reviews: { 'apt:matrizes': { caseId: 'apt:matrizes', step: 0, due: '2026-12-21', updatedAt: 'x' }, 'apt:logica': { caseId: 'apt:logica', step: 0, due: '2026-12-25', updatedAt: 'x' } } };
    expect(itemDaTrilha(p, hoje)).toEqual({ tipo: 'revisao', itemId: 'apt:matrizes', categoria: 'matrizes' });
  });
});

describe('simulado com revisão apt: já aberta (achado da revisão final)', () => {
  // apt:porcentagem vence em 20/12; no dia 21 um simulado erra porcentagem.
  function cenario() {
    let p = agendarRevisaoApt(emptyProgress(), 'porcentagem', new Date('2026-12-19T12:00:00'));
    const hoje = new Date('2026-12-21T09:00:00').getTime();
    let e = iniciarSimulado(10, 42, hoje);
    for (let i = 0; i < e.itens.length; i++) {
      const q = questaoDoItem(e.itens[e.atual]);
      e = responder(e, (q.resposta + 1) % q.opcoes.length, hoje + 1000 * (i + 1));
    }
    e = entregar(e, hoje + 60_000);
    return { p, e };
  }

  it('errar a categoria no simulado não marca a revisão vencida como feita hoje', async () => {
    const { itemTrilhaDoDia } = await import('../src/progress/session');
    const { p: antes, e } = cenario();
    expect(itemTrilhaDoDia(antes, '2026-12-21')).toMatchObject({ caseId: 'apt:porcentagem', done: false });
    const p = registrarSimulado(antes, e, new Date(e.fim!));
    expect(itemTrilhaDoDia(p, '2026-12-21')).toMatchObject({ caseId: 'apt:porcentagem', done: false, correct: null });
    // continua vencida: o vencimento mais cedo fica
    expect(p.reviews['apt:porcentagem'].due).toBe('2026-12-20');
    expect(p.reviews['apt:porcentagem'].step).toBe(0);
  });

  it('item revisado num dia anterior e reagendado hoje pelo simulado não conta como revisado hoje', async () => {
    const { itemTrilhaDoDia } = await import('../src/progress/session');
    const { recordReview } = await import('../src/progress/model');
    const { e } = cenario();
    let p = agendarRevisaoApt(emptyProgress(), 'porcentagem', new Date('2026-12-10T12:00:00'));
    p = recordReview(p, 'apt:porcentagem', true, new Date('2026-12-11T12:00:00'), 0); // passo 1, vence 14/12
    p = registrarSimulado(p, e, new Date(e.fim!));
    expect(p.reviews['apt:porcentagem']).toMatchObject({ step: 0, due: '2026-12-14' });
    expect(itemTrilhaDoDia(p, '2026-12-21')).toMatchObject({ caseId: 'apt:porcentagem', done: false });
  });

  it('registrar o mesmo simulado duas vezes não muda nada na segunda', () => {
    const { p: antes, e } = cenario();
    const uma = registrarSimulado(antes, e, new Date(e.fim!));
    const duas = registrarSimulado(uma, e, new Date(e.fim!));
    expect(duas).toEqual(uma);
    // também com o item encerrado antes (reabre na primeira, igual na segunda)
    const fechado: Progress = { ...antes, reviews: { 'apt:porcentagem': { caseId: 'apt:porcentagem', step: 5, due: '2026-12-01', done: true, updatedAt: 'x' } } };
    const a = registrarSimulado(fechado, e, new Date(e.fim!));
    expect(registrarSimulado(a, e, new Date(e.fim!))).toEqual(a);
  });
});

/** Ajuste de uso da Trilha de Seleção vindo do teste como jogador. */
import { describe, expect, it } from 'vitest';
import { emptyProgress, type Progress, type ProgressEvent } from '../src/progress/model';
import { progressoTreinoSessao } from '../src/aptidao/treinoSessao';
import { parseRoute, routeToHash } from '../src/app/router';

describe('treino aberto pela Sessão de hoje', () => {
  const ev = (at: string, tipo: string, modo: ProgressEvent['modo'] = 'aptidao'): ProgressEvent =>
    ({ at, caseId: `${tipo}:1:1`, tipo, conceitos: [], modo, correto: true, dicas: 0, segundos: 10 });
  const comEventos = (...e: ProgressEvent[]): Progress => ({ ...emptyProgress(), events: e });
  const hoje = '2026-12-24';
  const noDia = (h: number) => new Date(2026, 11, 24, h).toISOString();

  it('conta as questões da categoria respondidas hoje, até 5', () => {
    const p = comEventos(ev(noDia(9), 'logica'), ev(noDia(10), 'logica'), ev(noDia(10), 'matrizes'), ev(new Date(2026, 11, 23, 10).toISOString(), 'logica'));
    expect(progressoTreinoSessao(p, 'logica', hoje)).toEqual({ feitas: 2, meta: 5, fim: false });
  });

  it('termina na 5ª', () => {
    const p = comEventos(...[8, 9, 10, 11, 12, 13].map((h) => ev(noDia(h), 'logica')));
    expect(progressoTreinoSessao(p, 'logica', hoje)).toEqual({ feitas: 5, meta: 5, fim: true });
  });

  it('rota do treino com /sessao', () => {
    expect(parseRoute('#/selecao/treino/logica/sessao')).toEqual({ name: 'selecao-treino', categoria: 'logica', sessao: true });
    expect(parseRoute('#/selecao/treino/logica')).toEqual({ name: 'selecao-treino', categoria: 'logica' });
    expect(parseRoute('#/selecao/treino/logica/outra')).toEqual({ name: 'inicio' });
    expect(routeToHash({ name: 'selecao-treino', categoria: 'logica', sessao: true })).toBe('#/selecao/treino/logica/sessao');
    expect(routeToHash({ name: 'selecao-treino', categoria: 'logica' })).toBe('#/selecao/treino/logica');
  });

  it('modo Seleção: o treino aberto pelo plano é de 1 questão (#/selecao/treino/<categoria>/selecao)', () => {
    expect(parseRoute('#/selecao/treino/logica/selecao')).toEqual({ name: 'selecao-treino', categoria: 'logica', sessao: true, umaQuestao: true });
    expect(routeToHash({ name: 'selecao-treino', categoria: 'logica', sessao: true, umaQuestao: true })).toBe('#/selecao/treino/logica/selecao');
    expect(progressoTreinoSessao(comEventos(), 'logica', hoje, 1)).toEqual({ feitas: 0, meta: 1, fim: false });
    expect(progressoTreinoSessao(comEventos(ev(noDia(9), 'logica')), 'logica', hoje, 1)).toEqual({ feitas: 1, meta: 1, fim: true });
  });

  it('modo Seleção: a Sala de Entrevista abre no treino de uma pergunta (#/selecao/entrevista/treinar/<id>)', () => {
    expect(parseRoute('#/selecao/entrevista/treinar/conflito-equipe')).toEqual({ name: 'selecao-entrevista', pergunta: 'conflito-equipe' });
    expect(routeToHash({ name: 'selecao-entrevista', pergunta: 'conflito-equipe' })).toBe('#/selecao/entrevista/treinar/conflito-equipe');
    expect(parseRoute('#/selecao/entrevista')).toEqual({ name: 'selecao-entrevista' });
  });
});

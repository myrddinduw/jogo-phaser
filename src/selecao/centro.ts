import type { CategoriaAptidao } from '../aptidao/types';
import { acertoRecente, categoriaDeAptId, pontoFraco } from '../aptidao/simulado';
import { historiasAtivas, tipoDoItemDeRevisao, type Progress } from '../progress/model';
import type { SelecaoCase } from './cases';
import { etapasFeitasPorEventos } from './casesUi';

/** Resumo das três salas, para o Centro de Seleção e o Perfil (função pura). */
export interface ResumoSelecao {
  /** Sala de Testes: ponto fraco dos últimos 7 dias, revisões `apt:` vencidas e respostas na semana. */
  pontoFraco: CategoriaAptidao | null;
  revisoesApt: number;
  respostasSemana: number;
  /** Sala de Cases: cases com todas as etapas resolvidas. */
  casesResolvidos: number;
  casesTotal: number;
  /** Sala de Entrevista: histórias salvas e cartões técnicos (vencidos hoje e já vistos). */
  historias: number;
  cartoesVencidos: number;
  cartoesVistos: number;
}

export function resumoSelecao(p: Progress, hoje: string, cases: Pick<SelecaoCase, 'id' | 'etapas'>[]): ResumoSelecao {
  const reviews = Object.values(p.reviews);
  const vencida = (r: (typeof reviews)[number]) => !r.done && r.due <= hoje;
  const tec = reviews.filter((r) => tipoDoItemDeRevisao(r.caseId) === 'tec');
  const acerto = acertoRecente(p, hoje);
  return {
    pontoFraco: pontoFraco(p, hoje),
    revisoesApt: reviews.filter((r) => categoriaDeAptId(r.caseId) && vencida(r)).length,
    respostasSemana: Object.values(acerto).reduce((n, a) => n + a.respostas, 0),
    casesResolvidos: cases.filter((c) => etapasFeitasPorEventos(c as SelecaoCase, p.events).every(Boolean)).length,
    casesTotal: cases.length,
    historias: historiasAtivas(p).length,
    cartoesVencidos: tec.filter(vencida).length,
    cartoesVistos: tec.length,
  };
}

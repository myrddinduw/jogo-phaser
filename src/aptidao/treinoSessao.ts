import type { CategoriaAptidao } from './types';
import { localDay, type Progress } from '../progress/model';
import { QUESTOES_TREINO_TRILHA } from '../progress/session';

/**
 * Treino aberto pelo item da Trilha na Sessão de hoje (#/selecao/treino/<categoria>/sessao): conta as questões da
 * categoria respondidas hoje, com o mesmo critério da Sessão (QUESTOES_TREINO_TRILHA respostas; 1 no modo Seleção), e diz
 * quando acabou.
 */
export function progressoTreinoSessao(p: Progress, categoria: CategoriaAptidao, hoje: string, meta = QUESTOES_TREINO_TRILHA): { feitas: number; meta: number; fim: boolean } {
  const n = p.events.filter((e) => e.modo === 'aptidao' && e.tipo === categoria && localDay(new Date(e.at)) === hoje).length;
  return { feitas: Math.min(n, meta), meta, fim: n >= meta };
}

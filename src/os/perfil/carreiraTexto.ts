import { FASES, type EstadoCarreira } from '../../progress/carreira';
import { textoComoAbrir } from '../../progress/desbloqueio';

/** "Fase 2 de 6". */
export function textoDaFase(e: EstadoCarreira): string {
  return `Fase ${e.fase} de ${FASES.length}`;
}

/**
 * O que falta para a próxima fase. `proxima` é null na última fase e também quando o andar que abre a fase
 * seguinte ainda não tem casos (o andar anterior a ele está vazio): aí a fase chega com os próximos andares.
 */
export function textoProximaEtapa(e: EstadoCarreira): string {
  if (e.proxima) return `Próxima fase: ${textoComoAbrir(e.proxima)}`;
  if (e.fase >= FASES.length) return 'Você chegou à última fase da carreira.';
  return 'Próxima fase: chega com os próximos andares do prédio.';
}

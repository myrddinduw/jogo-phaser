import type { EstadoCarreira } from '../../progress/carreira';
import { textoComoAbrir } from '../../progress/desbloqueio';
import type { TodaySession } from '../../progress/session';

/** Título do Relatório do expediente: concluído ou quantos itens faltam. */
export function tituloDoRelatorio(s: TodaySession): string {
  if (s.concluida) return 'Relatório do expediente: concluído ✓';
  const n = s.itens.filter((i) => !i.done).length;
  return `Expediente em andamento: ${n === 1 ? 'falta 1 item' : `faltam ${n} itens`}`;
}

/** Linha de carreira do relatório: cargo, selo e, se houver fase seguinte, o que falta para chegar lá. */
export function linhaDeCarreira(e: EstadoCarreira): string {
  const base = `${e.cargo} · ${e.selo}`;
  return e.proxima ? `${base} · Próxima fase: ${textoComoAbrir(e.proxima)}` : base;
}

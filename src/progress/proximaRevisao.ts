import { addDays, type ReviewItem } from './model';

/**
 * Quando é a próxima revisão: para o resultado do simulado ("entraram na revisão de amanhã, sex., 25/12") e para a
 * Revisão vazia ("Próxima revisão: …"). Só lê as revisões; não muda nada.
 */

const DIAS_SEMANA = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];

/** "hoje", "amanhã, sex., 25/12" ou "dom., 27/12" (dias no formato YYYY-MM-DD, dia local). */
export function rotuloDia(dia: string, hoje: string): string {
  if (dia === hoje) return 'hoje';
  const [y, m, d] = dia.split('-').map(Number);
  const curto = `${DIAS_SEMANA[new Date(y, m - 1, d, 12).getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  return dia === addDays(hoje, 1) ? `amanhã, ${curto}` : curto;
}

/** Primeiro dia depois de hoje com revisão marcada (itens não encerrados) e quantos itens vencem nele; null se nenhum. */
export function proximaRevisao(reviews: Record<string, ReviewItem>, hoje: string): { dia: string; n: number } | null {
  const futuras = Object.values(reviews).filter((r) => !r.done && r.due > hoje).map((r) => r.due);
  if (!futuras.length) return null;
  const dia = futuras.reduce((a, b) => (b < a ? b : a));
  return { dia, n: futuras.filter((d) => d === dia).length };
}

/** Dia da revisão mais cedo entre os itens dados (abertos); null se nenhum deles está na revisão. */
export function revisaoDosItens(reviews: Record<string, ReviewItem>, ids: string[]): string | null {
  const dias = ids.map((id) => reviews[id]).filter((r) => r && !r.done).map((r) => r.due);
  return dias.length ? dias.reduce((a, b) => (b < a ? b : a)) : null;
}

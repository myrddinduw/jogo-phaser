import { addDays, type ReviewItem } from '../../progress/model';
import { rotuloDia } from '../../progress/proximaRevisao';

/** Um dia da faixa da semana na Agenda: quantas revisões vencem nele. */
export interface DiaAgenda { dia: string; rotulo: string; n: number; hoje: boolean }

/**
 * Faixa de `dias` dias a partir de hoje (dias no formato YYYY-MM-DD, dia local). Revisões vencidas somam no hoje;
 * revisões encerradas (`done`) não contam; as que vencem depois da faixa ficam de fora.
 */
export function semanaDaAgenda(reviews: Record<string, ReviewItem>, hoje: string, dias = 7): DiaAgenda[] {
  const semana: DiaAgenda[] = Array.from({ length: dias }, (_, i) => {
    const dia = addDays(hoje, i);
    return { dia, rotulo: rotuloDia(dia, hoje), n: 0, hoje: i === 0 };
  });
  const porDia = new Map(semana.map((d) => [d.dia, d]));
  for (const r of Object.values(reviews)) {
    if (r.done) continue;
    const d = r.due < hoje ? semana[0] : porDia.get(r.due);
    if (d) d.n += 1;
  }
  return semana;
}

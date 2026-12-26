import { isAnswerEvent, localDay, type Progress } from '../progress/model';
import type { TodaySession } from '../progress/session';

export interface Expediente { feitos: number; total: number; minutos: number; fracao: number; texto: string }

/** Barra do expediente: itens da Sessão de hoje feitos e minutos respondidos no dia local de `now` (reflexão não conta). */
export function expedienteDeHoje(s: Pick<TodaySession, 'itens'>, p: Progress, now: Date): Expediente {
  const hoje = localDay(now);
  const segundos = p.events
    .filter((e) => isAnswerEvent(e) && localDay(new Date(e.at)) === hoje)
    .reduce((soma, e) => soma + (e.segundos || 0), 0);
  const minutos = Math.floor(segundos / 60);
  const total = s.itens.length;
  const feitos = s.itens.filter((i) => i.done).length;
  if (!total) return { feitos: 0, total: 0, minutos, fracao: 1, texto: 'Expediente livre: nenhum item para hoje' };
  return { feitos, total, minutos, fracao: feitos / total, texto: `Expediente: ${feitos} de ${total} ${total === 1 ? 'item' : 'itens'} · ${minutos} min` };
}

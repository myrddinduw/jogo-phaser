import type { Case } from '../content/schema';
import { ACERTOS_PARA_DOMINAR, addDays, isAnswerEvent, localDay, masteredConcepts, resolvidoLimpo, type Progress } from './model';

/**
 * Motivação sem distração (funções puras, dia local): dias seguidos de estudo, meta da semana e quanto falta para
 * dominar um conceito pela regra nova (ACERTOS_PARA_DOMINAR casos limpos, ou o nivelamento).
 */

/** Sessões por semana que a meta pede. Uma "sessão" é um dia com pelo menos uma resposta. */
export const META_SEMANAL = 5;

/** Dias locais com pelo menos uma resposta (qualquer sala; a reflexão não é resposta). */
function diasComResposta(p: Progress): Set<string> {
  return new Set(p.events.filter(isAnswerEvent).map((e) => localDay(new Date(e.at))));
}

/** Dias seguidos com resposta, terminando hoje; se hoje ainda não teve resposta, a sequência de até ontem continua valendo. */
export function diasSeguidos(p: Progress, today: string): number {
  const dias = diasComResposta(p);
  let dia = dias.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (dias.has(dia)) { n++; dia = addDays(dia, -1); }
  return n;
}

/** Dias com resposta na semana de hoje (segunda a domingo), contra a META_SEMANAL. */
export function metaDaSemana(p: Progress, today: string): { feitos: number; meta: number } {
  const [y, m, d] = today.split('-').map(Number);
  const desdeSegunda = (new Date(y, m - 1, d, 12).getDay() + 6) % 7;
  const segunda = addDays(today, -desdeSegunda);
  const dias = diasComResposta(p);
  let feitos = 0;
  for (let i = 0; i < 7; i++) if (dias.has(addDays(segunda, i))) feitos++;
  return { feitos, meta: META_SEMANAL };
}

/** Linha curta da Sessão de hoje; null sem nenhum dia de estudo recente (primeira visita: nada a mostrar). */
export function textoMotivacao(seguidos: number, semana: { feitos: number; meta: number }): string | null {
  if (seguidos <= 0 && semana.feitos <= 0) return null;
  const meta = `meta da semana ${semana.feitos}/${semana.meta} sessões${semana.feitos >= semana.meta ? ' ✓' : ''}`;
  if (seguidos <= 0) return meta;
  return `🔥 ${seguidos} ${seguidos === 1 ? 'dia seguido' : 'dias seguidos'} · ${meta}`;
}

export interface ProgressoDominio { limpos: number; meta: number; dominado: boolean }

/** Casos limpos (resolvidoLimpo) do conceito e se ele já está dominado (inclui o nivelamento). */
export function progressoDominio(p: Progress, cases: Case[], conceito: string): ProgressoDominio {
  const limpos = cases.filter((c) => c.conceitos.includes(conceito) && resolvidoLimpo(p.records[c.id])).length;
  return { limpos, meta: ACERTOS_PARA_DOMINAR, dominado: masteredConcepts(p, cases).has(conceito) };
}

export function textoProgressoDominio(titulo: string, d: ProgressoDominio): string {
  if (d.dominado) return `${titulo}: dominado ✓`;
  return `${titulo}: ${Math.min(d.limpos, d.meta)} de ${d.meta} casos limpos para dominar`;
}

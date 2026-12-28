/**
 * Resumos para a gestão (E4) no progresso: `Progress.resumos`, um por caso ou missão. Escrever o resumo é opcional e
 * nunca muda registro nem estrelas. Mescla segura (duas abas, nuvem, importação): o mais recente vence por item.
 * `resumosEscritos` é a porta para o portfólio exportável (E5).
 */
import type { Progress, ResumoGestao } from './model';
import { cortar } from './limites';
import { ITENS_CONFERENCIA, LIMITE_RESUMO } from '../ui/resumoGestao';

export type { ResumoGestao };

const semMarcas = (): boolean[] => ITENS_CONFERENCIA.map(() => false);

/** Grava (ou reescreve) o resumo do caso; texto vazio não grava. Reescrever mantém as marcas da conferência. */
export function salvarResumo(p: Progress, caseId: string, texto: string, now: Date): Progress {
  const t = cortar(texto.trim(), LIMITE_RESUMO); // sem partir emoji: metade dele o jsonb da nuvem recusa (limites.ts)
  if (!t) return p;
  const antes = p.resumos?.[caseId];
  const novo: ResumoGestao = { caseId, texto: t, updatedAt: now.toISOString(), conferencia: [...(antes?.conferencia ?? semMarcas())] };
  return { ...p, resumos: { ...p.resumos, [caseId]: novo } };
}

/** Marca ou desmarca um item da lista de conferência (só de resumo já escrito). */
export function marcarConferencia(p: Progress, caseId: string, item: number, marcado: boolean, now: Date): Progress {
  const antes = p.resumos?.[caseId];
  if (!antes || item < 0 || item >= ITENS_CONFERENCIA.length) return p;
  const conferencia = ITENS_CONFERENCIA.map((_, i) => antes.conferencia?.[i] === true);
  conferencia[item] = marcado;
  return { ...p, resumos: { ...p.resumos, [caseId]: { ...antes, conferencia, updatedAt: now.toISOString() } } };
}

/**
 * Mescla de um item: vence o mais recente; no empate, o de maior texto serializado, para dar o mesmo resultado nos
 * dois sentidos (comutativa e idempotente).
 */
export function mergeResumo(a: ResumoGestao | undefined, b: ResumoGestao | undefined): ResumoGestao | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.updatedAt !== b.updatedAt) return b.updatedAt > a.updatedAt ? b : a;
  return JSON.stringify(b) > JSON.stringify(a) ? b : a;
}

/** Junta os resumos de dois progressos; undefined quando nenhum lado tem o campo. */
export function mergeResumos(a: Progress['resumos'], b: Progress['resumos']): Progress['resumos'] {
  if (!a && !b) return undefined;
  const ra = a ?? {}, rb = b ?? {};
  const out: Record<string, ResumoGestao> = {};
  for (const k of new Set([...Object.keys(ra), ...Object.keys(rb)])) out[k] = mergeResumo(ra[k], rb[k])!;
  return out;
}

/** Resumos com texto, o mais recente primeiro (para o portfólio exportável). */
export function resumosEscritos(p: Progress): ResumoGestao[] {
  return Object.values(p.resumos ?? {}).filter((r) => r.texto.trim())
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.caseId.localeCompare(b.caseId));
}

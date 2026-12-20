import { isMobileFriendly, type Case } from '../content/schema';

export interface CaseRecord { caseId: string; solved: boolean; hintsUsed: number; wrongAttempts: number; solvedAt?: string; updatedAt: string }
/** done=true é uma "lápide": a revisão acabou, mas fica registrada para a sincronização não ressuscitá-la. */
export interface ReviewItem { caseId: string; step: number; due: string; done?: boolean; updatedAt: string }
export interface Progress {
  records: Record<string, CaseRecord>;
  reviews: Record<string, ReviewItem>;
  placement: { concepts: string[]; updatedAt: string } | null;
}

export const INTERVALOS = [1, 3, 7, 14, 30];
export const ACERTOS_PARA_DOMINAR = 3;

export const emptyProgress = (): Progress => ({ records: {}, reviews: {}, placement: null });

const pad = (n: number) => String(n).padStart(2, '0');
export const localDay = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addDays(day: string, n: number): string {
  const [y, m, dd] = day.split('-').map(Number);
  return localDay(new Date(y, m - 1, dd + n, 12));
}

export function recordResult(p: Progress, caseId: string, r: { correct: boolean; hintsUsed: number }, now: Date): Progress {
  const old = p.records[caseId];
  if (old?.solved) return p;
  const ts = now.toISOString();
  const rec: CaseRecord = {
    caseId, solved: r.correct, hintsUsed: Math.max(old?.hintsUsed ?? 0, r.hintsUsed),
    wrongAttempts: (old?.wrongAttempts ?? 0) + (r.correct ? 0 : 1), updatedAt: ts,
  };
  if (r.correct) rec.solvedAt = ts;
  const next: Progress = { ...p, records: { ...p.records, [caseId]: rec } };
  if (r.correct && (rec.wrongAttempts > 0 || rec.hintsUsed > 0)) {
    next.reviews = { ...p.reviews, [caseId]: { caseId, step: 0, due: addDays(localDay(now), INTERVALOS[0]), updatedAt: ts } };
  }
  return next;
}

export function recordReview(p: Progress, caseId: string, correct: boolean, now: Date): Progress {
  const item = p.reviews[caseId];
  if (!item || item.done) return p;
  const today = localDay(now), ts = now.toISOString();
  let next: ReviewItem;
  if (!correct) next = { caseId, step: 0, due: addDays(today, INTERVALOS[0]), updatedAt: ts };
  else if (item.step + 1 >= INTERVALOS.length) next = { ...item, step: item.step + 1, done: true, updatedAt: ts };
  else next = { caseId, step: item.step + 1, due: addDays(today, INTERVALOS[item.step + 1]), updatedAt: ts };
  return { ...p, reviews: { ...p.reviews, [caseId]: next } };
}

export const dueReviews = (p: Progress, today: string): string[] =>
  Object.values(p.reviews).filter((r) => !r.done && r.due <= today).sort((a, b) => a.due.localeCompare(b.due)).map((r) => r.caseId);

/** Revisões de hoje. No celular, casos que exigem o editor ficam esperando o computador (sem contar como erro). */
export function reviewQueue(p: Progress, today: string, light: boolean, cases: Case[]): { fila: string[]; paraComputador: number } {
  const due = dueReviews(p, today);
  if (!light) return { fila: due, paraComputador: 0 };
  const byId = new Map(cases.map((c) => [c.id, c]));
  const fila = due.filter((id) => { const c = byId.get(id); return !!c && isMobileFriendly(c); });
  return { fila, paraComputador: due.length - fila.length };
}

export function stars(r?: CaseRecord): 0 | 1 | 2 | 3 {
  if (!r?.solved) return 0;
  return (3 - Math.min(r.hintsUsed, 2)) as 1 | 2 | 3;
}

export function withPlacement(p: Progress, concepts: string[], now: Date): Progress {
  return { ...p, placement: { concepts: [...concepts], updatedAt: now.toISOString() } };
}

export function masteredConcepts(p: Progress, cases: Case[]): Set<string> {
  const count = new Map<string, number>();
  for (const c of cases) {
    const r = p.records[c.id];
    if (r?.solved && r.hintsUsed === 0) for (const k of c.conceitos) count.set(k, (count.get(k) ?? 0) + 1);
  }
  const out = new Set([...count].filter(([, n]) => n >= ACERTOS_PARA_DOMINAR).map(([k]) => k));
  for (const k of p.placement?.concepts ?? []) out.add(k);
  return out;
}

export function isDistrictUnlocked(n: number, p: Progress, cases: Case[]): boolean {
  if (n <= 1) return true;
  const prev = cases.filter((c) => c.distrito === n - 1);
  if (prev.length === 0) return false;
  const mastered = masteredConcepts(p, cases);
  const allMastered = prev.every((c) => c.conceitos.every((k) => mastered.has(k)));
  const boss = prev.find((c) => c.chefe);
  return allMastered && !!boss && !!p.records[boss.id]?.solved;
}

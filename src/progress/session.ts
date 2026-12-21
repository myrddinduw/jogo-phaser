import { isMobileFriendly, type Case } from '../content/schema';
import { addDays, isAnswerEvent, isDistrictUnlocked, localDay, reviewQueue, type Progress, type ProgressEvent } from './model';

export const MAX_REVISOES_SESSAO = 3;

export type SessionKind = 'revisao' | 'novo' | 'enigma';
/** correct: null enquanto não foi feito; depois, se acertou de primeira (revisão: se acertou a revisão). */
export interface SessionItem { kind: SessionKind; caseId: string; done: boolean; correct: boolean | null }
export interface TodaySession { itens: SessionItem[]; faltam: number; paraComputador: number; concluida: boolean }

const dayOf = (isoTs: string | undefined): string | undefined => (isoTs ? localDay(new Date(isoTs)) : undefined);
const eventsOfDay = (p: Progress, today: string): ProgressEvent[] => p.events.filter((e) => dayOf(e.at) === today);

/** Revisões já feitas hoje (recordReview sempre grava ultimaVariante), da mais antiga para a mais nova. */
function reviewsDoneToday(p: Progress, today: string): string[] {
  const porEvento = eventsOfDay(p, today).filter((e) => e.modo === 'revisao').map((e) => e.caseId);
  const porItem = Object.values(p.reviews)
    .filter((r) => r.ultimaVariante !== undefined && dayOf(r.updatedAt) === today)
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)).map((r) => r.caseId);
  return [...new Set([...porEvento, ...porItem])];
}

function reviewResult(p: Progress, today: string, caseId: string): Pick<SessionItem, 'done' | 'correct'> {
  const es = eventsOfDay(p, today).filter((e) => e.modo === 'revisao' && e.caseId === caseId);
  // Só a primeira resposta da revisão conta (como em recordReview e recordAnswer).
  if (es.length) return { done: true, correct: es[0].correto };
  const r = p.reviews[caseId];
  if (r && r.ultimaVariante !== undefined && dayOf(r.updatedAt) === today) return { done: true, correct: !!r.done || r.step > 0 };
  return { done: false, correct: null };
}

/** Caso novo: feito quando foi resolvido pela primeira vez hoje; acerto = resolveu sem errar antes. */
function newCaseResult(p: Progress, today: string, caseId: string): Pick<SessionItem, 'done' | 'correct'> {
  const r = p.records[caseId];
  if (!r?.solved || dayOf(r.solvedAt) !== today) return { done: false, correct: null };
  const es = eventsOfDay(p, today).filter((e) => e.modo === 'caso' && e.caseId === caseId);
  return { done: true, correct: es.length ? es[0].correto : r.wrongAttempts === 0 };
}

/**
 * "Sessão de hoje" (15 a 20 minutos): até 3 revisões vencidas (fila intercalada), 1 caso novo e 1 enigma de lógica.
 * É função só do progresso e da data, e fica estável ao longo do dia: o que foi feito hoje continua na sessão,
 * marcado como feito. No modo leve, o caso novo só vem dos que cabem no celular, e as revisões que pedem o
 * editor ficam "para o computador" (paraComputador), sem contar como atraso.
 */
export function todaySession(p: Progress, today: string, light: boolean, cases: Case[]): TodaySession {
  const { fila, paraComputador } = reviewQueue(p, today, light, cases);
  const feitas = reviewsDoneToday(p, today);
  const revisoes = [...feitas, ...fila.filter((id) => !feitas.includes(id))].slice(0, MAX_REVISOES_SESSAO);
  const itens: SessionItem[] = revisoes.map((caseId) => ({ kind: 'revisao', caseId, ...reviewResult(p, today, caseId) }));

  const unlocked = new Map<number, boolean>();
  const aberto = (n: number) => { if (!unlocked.has(n)) unlocked.set(n, isDistrictUnlocked(n, p, cases)); return unlocked.get(n)!; };
  const escolhe = (kind: 'novo' | 'enigma') => {
    const doTipo = cases.filter((c) => (kind === 'enigma') === (c.tipo === 'logica') && !revisoes.includes(c.id));
    const hoje = doTipo.find((c) => p.records[c.id]?.solved && dayOf(p.records[c.id].solvedAt) === today);
    const pendente = doTipo.find((c) => !p.records[c.id]?.solved && aberto(c.distrito) && (!light || isMobileFriendly(c)));
    const c = hoje ?? pendente;
    if (c) itens.push({ kind, caseId: c.id, ...newCaseResult(p, today, c.id) });
  };
  escolhe('novo');
  escolhe('enigma');

  const faltam = itens.filter((i) => !i.done).length;
  return { itens, faltam, paraComputador, concluida: faltam === 0 };
}

export interface SessionSummary { acertos: number; total: number; conceitoMaisErrado: string | null; proximaRevisao: string | null }

/**
 * Resumo do fim da sessão. O conceito que mais errou vem dos eventos de hoje; sem eventos, das revisões erradas
 * e das tentativas erradas dos casos da sessão. Próxima revisão: o vencimento mais cedo ainda aberto (pode ser hoje).
 */
export function sessionSummary(s: TodaySession, p: Progress, today: string, cases: Case[]): SessionSummary {
  const feitos = s.itens.filter((i) => i.done);
  const erros = new Map<string, number>();
  const soma = (conceitos: string[], n: number) => { for (const k of conceitos) erros.set(k, (erros.get(k) ?? 0) + n); };
  const deHoje = eventsOfDay(p, today).filter(isAnswerEvent);
  if (deHoje.length) {
    for (const e of deHoje) if (!e.correto) soma(e.conceitos, 1);
  } else {
    const byId = new Map(cases.map((c) => [c.id, c]));
    for (const i of feitos) {
      const conceitos = byId.get(i.caseId)?.conceitos ?? [];
      if (i.kind === 'revisao') { if (i.correct === false) soma(conceitos, 1); }
      else soma(conceitos, p.records[i.caseId]?.wrongAttempts ?? 0);
    }
  }
  let conceitoMaisErrado: string | null = null;
  for (const [k, n] of erros) if (n > 0 && (conceitoMaisErrado === null || n > erros.get(conceitoMaisErrado)!)) conceitoMaisErrado = k;
  const abertas = Object.values(p.reviews).filter((r) => !r.done).map((r) => r.due).sort();
  return { acertos: feitos.filter((i) => i.correct).length, total: s.itens.length, conceitoMaisErrado, proximaRevisao: abertas[0] ?? null };
}

/** Casos distintos com atividade (resolvido, revisado ou tentado) em cada um dos últimos `dias` dias, até hoje. */
export function casesPerDay(p: Progress, today: string, dias = 7): { dia: string; casos: number }[] {
  const porDia = new Map<string, Set<string>>();
  const marca = (dia: string | undefined, caseId: string) => { if (!dia) return; if (!porDia.has(dia)) porDia.set(dia, new Set()); porDia.get(dia)!.add(caseId); };
  for (const r of Object.values(p.records)) if (r.solved) marca(dayOf(r.solvedAt), r.caseId);
  for (const r of Object.values(p.reviews)) if (r.ultimaVariante !== undefined) marca(dayOf(r.updatedAt), r.caseId);
  for (const e of p.events) marca(dayOf(e.at), e.caseId);
  return Array.from({ length: dias }, (_, i) => {
    const dia = addDays(today, i - dias + 1);
    return { dia, casos: porDia.get(dia)?.size ?? 0 };
  });
}

export interface ConceptAccuracy { conceito: string; respostas: number; acertos: number; taxa: number }

/**
 * Acerto por conceito. Para cada caso, usa os eventos registrados; um caso sem eventos (progresso antigo) entra
 * pelo registro: cada tentativa errada é uma resposta errada e a solução é uma certa. Ordem: a dos casos.
 */
export function accuracyByConcept(p: Progress, cases: Case[]): ConceptAccuracy[] {
  const tot = new Map<string, { respostas: number; acertos: number }>();
  for (const c of cases) for (const k of c.conceitos) if (!tot.has(k)) tot.set(k, { respostas: 0, acertos: 0 });
  const soma = (conceitos: string[], respostas: number, acertos: number) => {
    for (const k of conceitos) {
      const t = tot.get(k) ?? { respostas: 0, acertos: 0 };
      t.respostas += respostas; t.acertos += acertos; tot.set(k, t);
    }
  };
  const respostas = p.events.filter(isAnswerEvent);
  const comEventos = new Set(respostas.map((e) => e.caseId));
  for (const e of respostas) soma(e.conceitos, 1, e.correto ? 1 : 0);
  for (const c of cases) {
    const r = p.records[c.id];
    if (!r || comEventos.has(c.id)) continue;
    soma(c.conceitos, r.wrongAttempts + (r.solved ? 1 : 0), r.solved ? 1 : 0);
  }
  return [...tot].filter(([, t]) => t.respostas > 0).map(([conceito, t]) => ({ conceito, ...t, taxa: t.acertos / t.respostas }));
}

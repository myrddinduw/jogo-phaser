import { isMobileFriendly, type Case } from '../content/schema';
import type { CategoriaAptidao } from '../aptidao/types';
import { categoriaDeAptId, itemDaTrilha } from '../aptidao/trilha';
import { routeToHash } from '../app/router';
import {
  addDays, conceitosDominadosEm, isAnswerEvent, isDistrictUnlocked, localDay, reviewQueue, revisadoEm, stars, tipoDoItemDeRevisao,
  type Progress, type ProgressEvent,
} from './model';
import { itemDoPlano, MAX_REVISOES_COM_PLANO, type ItemPlano } from './planoSelecao';

export const MAX_REVISOES_SESSAO = 3;

/** Questões da categoria, no mesmo dia, para o treino da Trilha contar como feito (uns 5 a 10 minutos). */
export const QUESTOES_TREINO_TRILHA = 5;

export type SessionKind = 'revisao' | 'novo' | 'enigma' | 'trilha' | 'selecao';
/** O item da Trilha de Seleção: revisão `apt:`/`tec:` (na fila de revisão) ou treino de uma categoria. */
export type TrilhaSessao =
  | { tipo: 'apt'; categoria: CategoriaAptidao; href: string }
  | { tipo: 'tec'; href: string }
  | { tipo: 'treino'; categoria: CategoriaAptidao; href: string };
/**
 * correct: null enquanto não foi feito; depois, se acertou de primeira (revisão: se acertou a revisão; treino da
 * Trilha: se acertou a maioria das questões da categoria hoje). No treino, caseId é `treino:<categoria>`.
 */
export interface SessionItem { kind: SessionKind; caseId: string; done: boolean; correct: boolean | null; trilha?: TrilhaSessao; selecao?: ItemPlano }
export interface TodaySession { itens: SessionItem[]; faltam: number; paraComputador: number; concluida: boolean }

/** Eventos do jogo de casos (as salas da Trilha de Seleção têm a própria evolução, no Perfil). */
const MODOS_DE_CASO: ProgressEvent['modo'][] = ['caso', 'revisao', 'nivelamento', 'reflexao'];
const eventoDeCaso = (e: ProgressEvent): boolean => MODOS_DE_CASO.includes(e.modo);
const dayOf = (isoTs: string | undefined): string | undefined => (isoTs ? localDay(new Date(isoTs)) : undefined);
const eventsOfDay = (p: Progress, today: string): ProgressEvent[] => p.events.filter((e) => dayOf(e.at) === today);

/** Revisões já feitas hoje (recordReview grava revisadoEm), da mais antiga para a mais nova. */
function reviewsDoneToday(p: Progress, today: string): string[] {
  const porEvento = eventsOfDay(p, today).filter((e) => e.modo === 'revisao').map((e) => e.caseId);
  const porItem = Object.values(p.reviews)
    .filter((r) => dayOf(revisadoEm(r)) === today)
    .sort((a, b) => revisadoEm(a)!.localeCompare(revisadoEm(b)!)).map((r) => r.caseId);
  return [...new Set([...porEvento, ...porItem])];
}

function reviewResult(p: Progress, today: string, caseId: string): Pick<SessionItem, 'done' | 'correct'> {
  const es = eventsOfDay(p, today).filter((e) => e.modo === 'revisao' && e.caseId === caseId);
  // Só a primeira resposta da revisão conta (como em recordReview e recordAnswer).
  if (es.length) return { done: true, correct: es[0].correto };
  const r = p.reviews[caseId];
  if (r && dayOf(revisadoEm(r)) === today) return { done: true, correct: !!r.done || r.step > 0 };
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
export function todaySession(p: Progress, today: string, light: boolean, cases: Case[], opcoes: { trilha?: boolean; selecao?: string[] } = {}): TodaySession {
  const { fila, paraComputador } = reviewQueue(p, today, light, cases);
  if (opcoes.selecao) return sessaoDoPlano(p, today, light, cases, fila, paraComputador, opcoes.selecao);
  // Revisões apt:/tec: não são de caso: entram (uma por dia) pelo item da Trilha.
  const deCaso = (id: string) => tipoDoItemDeRevisao(id) === 'caso';
  const feitas = reviewsDoneToday(p, today).filter(deCaso);
  const revisoes = [...feitas, ...fila.filter((id) => deCaso(id) && !feitas.includes(id))].slice(0, MAX_REVISOES_SESSAO);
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
  if (opcoes.trilha) itens.push(itemTrilhaDoDia(p, today));

  const faltam = itens.filter((i) => !i.done).length;
  return { itens, faltam, paraComputador, concluida: faltam === 0 };
}

/**
 * Sessão de hoje com o modo Seleção ligado (planoSelecao.ts): as revisões de caso vencidas fora do plano primeiro
 * (até MAX_REVISOES_COM_PLANO; a revisão espaçada não fica para trás) e depois os itens sorteados do dia do plano, no
 * lugar do caso novo, do enigma e do item da Trilha. No celular, o caso de SQL 📌 não conta como pendente.
 */
function sessaoDoPlano(p: Progress, today: string, light: boolean, cases: Case[], fila: string[], paraComputador: number, ids: string[]): TodaySession {
  const deCaso = (id: string) => tipoDoItemDeRevisao(id) === 'caso' && !ids.includes(id);
  const feitas = reviewsDoneToday(p, today).filter(deCaso);
  const revisoes = [...feitas, ...fila.filter((id) => deCaso(id) && !feitas.includes(id))].slice(0, MAX_REVISOES_COM_PLANO);
  const itens: SessionItem[] = revisoes.map((caseId) => ({ kind: 'revisao', caseId, ...reviewResult(p, today, caseId) }));
  for (const id of ids) {
    const it = itemDoPlano(p, today, id, light, cases);
    itens.push({ kind: 'selecao', caseId: id, done: it.done, correct: it.correct, selecao: it });
  }
  const faltam = itens.filter((i) => !i.done && !i.selecao?.paraComputador).length;
  return { itens, faltam, paraComputador, concluida: faltam === 0 };
}

const trilhaDaRevisao = (id: string): TrilhaSessao => {
  const c = categoriaDeAptId(id);
  const href = routeToHash({ name: 'revisao', item: id });
  return c ? { tipo: 'apt', categoria: c, href } : { tipo: 'tec', href };
};
const ehDaTrilha = (id: string) => tipoDoItemDeRevisao(id) === 'apt' ? categoriaDeAptId(id) !== null : tipoDoItemDeRevisao(id) === 'tec';

/**
 * O item da Trilha de Seleção na Sessão de hoje (opção `trilha` de todaySession), estável ao longo do dia:
 * 1. uma revisão `apt:`/`tec:` já feita hoje continua, marcada como feita;
 * 2. senão, a revisão `apt:`/`tec:` vencida mais antiga;
 * 3. senão, um treino: o do ponto fraco (ou da categoria menos treinada) calculado com as respostas até ontem,
 *    para o item não mudar enquanto quem joga treina. Feito com QUESTOES_TREINO_TRILHA respostas da categoria hoje.
 */
export function itemTrilhaDoDia(p: Progress, today: string): SessionItem {
  const feita = Object.values(p.reviews)
    .filter((r) => ehDaTrilha(r.caseId) && dayOf(revisadoEm(r)) === today)
    .sort((a, b) => revisadoEm(a)!.localeCompare(revisadoEm(b)!))[0];
  if (feita) return { kind: 'trilha', caseId: feita.caseId, done: true, correct: !!feita.done || feita.step > 0, trilha: trilhaDaRevisao(feita.caseId) };
  const vencida = Object.values(p.reviews)
    .filter((r) => ehDaTrilha(r.caseId) && !r.done && r.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due) || a.caseId.localeCompare(b.caseId))[0];
  if (vencida) return { kind: 'trilha', caseId: vencida.caseId, done: false, correct: null, trilha: trilhaDaRevisao(vencida.caseId) };
  const ateOntem = { ...p, reviews: {}, events: p.events.filter((e) => (dayOf(e.at) ?? '') < today) };
  const t = itemDaTrilha(ateOntem, addDays(today, -1));
  const categoria = t.categoria;
  const deHoje = eventsOfDay(p, today).filter((e) => e.modo === 'aptidao' && e.tipo === categoria);
  const acertos = deHoje.filter((e) => e.correto).length;
  const done = deHoje.length >= QUESTOES_TREINO_TRILHA;
  return {
    kind: 'trilha', caseId: `treino:${categoria}`, done, correct: done ? acertos * 2 > deHoje.length : null,
    trilha: { tipo: 'treino', categoria, href: `#/selecao/treino/${categoria}/sessao` }, // /sessao: o treino termina na 5ª e volta à Sessão
  };
}

/**
 * Como um item aparece na lista da Sessão de hoje. Caso resolvido é sempre ✓ (com as estrelas), e acertar de primeira
 * é um selo à parte: resolver depois de errar não vira ✗. Revisão errada volta amanhã (↻), sem ✗.
 */
export interface StatusItem { icone: '✓' | '↻' | '○'; rotulo: string; estrelas: 0 | 1 | 2 | 3; dePrimeira: boolean }
export function statusDoItem(i: SessionItem, p: Progress): StatusItem {
  if (!i.done) return { icone: '○', rotulo: 'a fazer', estrelas: 0, dePrimeira: false };
  if (i.kind === 'novo' || i.kind === 'enigma') return { icone: '✓', rotulo: 'resolvido', estrelas: stars(p.records[i.caseId]), dePrimeira: i.correct === true };
  if (i.trilha?.tipo === 'treino') return { icone: '✓', rotulo: 'feito', estrelas: 0, dePrimeira: false };
  if (i.kind === 'selecao') return { icone: '✓', rotulo: 'feito', estrelas: 0, dePrimeira: i.correct === true };
  return i.correct
    ? { icone: '✓', rotulo: 'lembrou', estrelas: 0, dePrimeira: true }
    : { icone: '↻', rotulo: 'volta amanhã', estrelas: 0, dePrimeira: false };
}

export interface SessionSummary {
  feitos: number; total: number;
  /** Casos novos e enigmas resolvidos na sessão, as estrelas deles e quantos itens saíram certos de primeira. */
  casosResolvidos: number; estrelas: number; dePrimeira: number;
  /** Conceitos que ficaram dominados hoje. */
  conceitosDominados: string[];
  conceitoMaisErrado: string | null; proximaRevisao: string | null;
}

/**
 * Resumo do fim da sessão: conquistas (itens feitos, casos resolvidos, estrelas, conceitos dominados hoje) e o que
 * rever. O conceito que mais errou vem dos eventos de hoje; sem eventos, das revisões erradas e das tentativas erradas
 * dos casos da sessão. Próxima revisão: o vencimento mais cedo ainda aberto (pode ser hoje).
 */
export function sessionSummary(s: TodaySession, p: Progress, today: string, cases: Case[]): SessionSummary {
  const feitos = s.itens.filter((i) => i.done);
  const erros = new Map<string, number>();
  const soma = (conceitos: string[], n: number) => { for (const k of conceitos) erros.set(k, (erros.get(k) ?? 0) + n); };
  const deHoje = eventsOfDay(p, today).filter((e) => isAnswerEvent(e) && eventoDeCaso(e));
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
  const status = feitos.map((i) => statusDoItem(i, p));
  const casos = feitos.filter((i) => i.kind === 'novo' || i.kind === 'enigma');
  return {
    feitos: feitos.length, total: s.itens.length,
    casosResolvidos: casos.length,
    estrelas: casos.reduce((t, i) => t + stars(p.records[i.caseId]), 0),
    dePrimeira: status.filter((x) => x.dePrimeira).length,
    conceitosDominados: conceitosDominadosEm(p, cases, today),
    conceitoMaisErrado, proximaRevisao: abertas[0] ?? null,
  };
}

/**
 * Casos distintos com atividade (resolvido, revisado ou tentado) em cada um dos últimos `dias` dias, até hoje.
 * Só casos: eventos de modo caso ou revisão (as perguntas do nivelamento e as salas da Trilha não contam).
 */
export function casesPerDay(p: Progress, today: string, dias = 7): { dia: string; casos: number }[] {
  const porDia = new Map<string, Set<string>>();
  const marca = (dia: string | undefined, caseId: string) => { if (!dia) return; if (!porDia.has(dia)) porDia.set(dia, new Set()); porDia.get(dia)!.add(caseId); };
  for (const r of Object.values(p.records)) if (r.solved) marca(dayOf(r.solvedAt), r.caseId);
  for (const r of Object.values(p.reviews)) if (tipoDoItemDeRevisao(r.caseId) === 'caso') marca(dayOf(revisadoEm(r)), r.caseId);
  for (const e of p.events) if (e.modo === 'caso' || e.modo === 'revisao') marca(dayOf(e.at), e.caseId);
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
  const respostas = p.events.filter((e) => isAnswerEvent(e) && eventoDeCaso(e));
  const comEventos = new Set(respostas.map((e) => e.caseId));
  for (const e of respostas) soma(e.conceitos, 1, e.correto ? 1 : 0);
  for (const c of cases) {
    const r = p.records[c.id];
    if (!r || comEventos.has(c.id)) continue;
    soma(c.conceitos, r.wrongAttempts + (r.solved ? 1 : 0), r.solved ? 1 : 0);
  }
  return [...tot].filter(([, t]) => t.respostas > 0).map(([conceito, t]) => ({ conceito, ...t, taxa: t.acertos / t.respostas }));
}

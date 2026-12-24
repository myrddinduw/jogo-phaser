import { isMobileFriendly, type Case, type PlacementItem, type Tipo } from '../content/schema';

export interface CaseRecord { caseId: string; solved: boolean; hintsUsed: number; wrongAttempts: number; solvedAt?: string; updatedAt: string }
/**
 * done=true é uma "lápide": a revisão acabou, mas fica registrada para a sincronização não ressuscitá-la.
 * ultimaVariante: qual versão do item foi usada na última revisão (0 = original), para não repetir.
 * revisadoEm: instante da última revisão feita (só recordReview grava). updatedAt muda também quando o item é
 * reagendado sem revisão (erro no simulado reabre `apt:`), então não serve para saber se houve revisão hoje.
 */
export interface ReviewItem {
  caseId: string; step: number; due: string; done?: boolean; ultimaVariante?: number; revisadoEm?: string; updatedAt: string;
}

/** Instante da última revisão feita do item; itens antigos (sem revisadoEm) usam updatedAt se já foram revisados. */
export const revisadoEm = (r: ReviewItem): string | undefined =>
  r.revisadoEm ?? (r.ultimaVariante !== undefined ? r.updatedAt : undefined);

export type Confianca = 0 | 1 | 2;
export type ModoEvento = 'caso' | 'revisao' | 'nivelamento' | 'reflexao' | 'aptidao' | 'case' | 'entrevista';
/**
 * Uma tentativa registrada. Quem joga analisa esse histórico nos Distritos 9 e 10.
 * modo 'reflexao' não é resposta: é a autoexplicação depois de um acerto, gravada como evento à parte (ver
 * recordReflection). Eventos antigos podem trazer `reflexao` dentro do próprio evento do acerto.
 */
export interface ProgressEvent {
  at: string; caseId: string; tipo: Tipo | string; conceitos: string[]; modo: ModoEvento;
  correto: boolean; dicas: number; segundos: number; confianca?: Confianca; variante?: number; reflexao?: string;
}
export interface Progress {
  records: Record<string, CaseRecord>;
  reviews: Record<string, ReviewItem>;
  placement: { concepts: string[]; updatedAt: string } | null;
  events: ProgressEvent[];
  /** Banco de histórias STAR da Sala de Entrevista, por id. Apagar só marca `apagada` (ver apagarHistoria). */
  historias: Record<string, Historia>;
}

/**
 * História no formato STAR escrita por quem joga. `apagada` é lápide: a história fica registrada (sem o texto)
 * para a sincronização não trazê-la de volta de um aparelho desatualizado.
 */
export interface Historia {
  id: string; titulo: string; tema: string;
  situacao: string; tarefa: string; acao: string; resultado: string;
  palavrasChave: string[]; updatedAt: string; apagada?: boolean;
}
export type HistoriaNova = Omit<Historia, 'updatedAt' | 'apagada'>;

export const INTERVALOS = [1, 3, 7, 14, 30];
export const ACERTOS_PARA_DOMINAR = 3;

/**
 * Teto de eventos guardados, por grupo: os eventos dos casos (caso, revisão, nivelamento, reflexão), que alimentam
 * calibração e acerto por conceito, e os da Trilha de Seleção (aptidao, case, entrevista). Cada simulado grava até
 * 25 eventos; com um teto só, eles empurrariam para fora os eventos de caso. 2000 eventos da Trilha = 80 simulados.
 */
export const MAX_EVENTS = 5000;
export const MAX_EVENTS_TRILHA = 2000;
export const MODOS_TRILHA = ['aptidao', 'case', 'entrevista'] as const satisfies readonly ModoEvento[];
export const ehEventoTrilha = (e: Pick<ProgressEvent, 'modo'>): boolean => (MODOS_TRILHA as readonly string[]).includes(e.modo);

export const emptyProgress = (): Progress => ({ records: {}, reviews: {}, placement: null, events: [], historias: {} });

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

/** `variante`: qual versão do item foi usada nesta revisão (de pickReviewVariant); 0 = original. */
export function recordReview(p: Progress, caseId: string, correct: boolean, now: Date, variante = 0): Progress {
  const item = p.reviews[caseId];
  if (!item || item.done) return p;
  const today = localDay(now), ts = now.toISOString();
  const base = { caseId, ultimaVariante: variante, revisadoEm: ts, updatedAt: ts };
  let next: ReviewItem;
  if (!correct) next = { ...base, step: 0, due: addDays(today, INTERVALOS[0]) };
  else if (item.step + 1 >= INTERVALOS.length) next = { ...item, ...base, step: item.step + 1, done: true };
  else next = { ...base, step: item.step + 1, due: addDays(today, INTERVALOS[item.step + 1]) };
  return { ...p, reviews: { ...p.reviews, [caseId]: next } };
}

/** Uma resposta dada na tela de caso. */
export interface Answer {
  caseId: string; correct: boolean; hintsUsed: number;
  /** Só na revisão: a variante usada e se já houve resposta nesta tela. */
  review?: { variante: number; jaRespondeu: boolean };
  /** Evento desta resposta (null: sem evento). */
  evento: ProgressEvent | null;
}

/**
 * O que uma resposta grava no progresso: o registro do caso (ou o item de revisão) e o evento.
 * Na revisão só a primeira resposta conta, para o item e para o evento: errar e acertar em seguida não vira
 * um acerto na Sessão de hoje nem conta duas vezes na calibração e no acerto por conceito.
 */
export function recordAnswer(p: Progress, a: Answer, now: Date): Progress {
  if (a.review?.jaRespondeu) return p;
  let n = a.review
    ? recordReview(p, a.caseId, a.correct, now, a.review.variante)
    : recordResult(p, a.caseId, { correct: a.correct, hintsUsed: a.hintsUsed }, now);
  if (a.evento) n = recordEvent(n, a.evento);
  return n;
}

export interface ReviewVariant { variante: number; semente: 1 | 2; antiDecoreba: boolean }

/**
 * Qual versão do caso usar numa revisão (função pura).
 * - investigacao e dados-sujos: a mesma pergunta, mas na base B (semente 2) e com anti-decoreba.
 * - prever-saida e logica: variante step % (nVariantes + 1), onde 0 é o item original. Se cair na mesma
 *   variante da revisão anterior (acontece depois de um erro, que volta o passo a 0), pula para a seguinte.
 * - demais tipos: o original.
 * Recebe só o número de variantes (e não o Case) de propósito: o campo `variantes` do schema é de outra etapa,
 * e assim esta regra não depende do formato delas. Quem chama passa `caso.variantes?.length ?? 0`.
 */
export function pickReviewVariant(item: Pick<ReviewItem, 'step' | 'ultimaVariante'>, tipo: Tipo, nVariantes: number): ReviewVariant {
  if (tipo === 'investigacao' || tipo === 'dados-sujos') return { variante: 0, semente: 2, antiDecoreba: true };
  if ((tipo === 'prever-saida' || tipo === 'logica') && nVariantes > 0) {
    const total = nVariantes + 1;
    let variante = item.step % total;
    if (variante === item.ultimaVariante) variante = (variante + 1) % total;
    return { variante, semente: 1, antiDecoreba: false };
  }
  return { variante: 0, semente: 1, antiDecoreba: false };
}

/**
 * Revisões vencidas, mais antigas primeiro, intercaladas: dois itens seguidos não são do mesmo conceito
 * quando houver outra opção. O conceito de um caso é o primeiro de `conceitos` (o principal).
 * Sem `cases`, a fila fica só na ordem de vencimento.
 */
export function dueReviews(p: Progress, today: string, cases?: Pick<Case, 'id' | 'conceitos'>[]): string[] {
  const due = Object.values(p.reviews).filter((r) => !r.done && r.due <= today).sort((a, b) => a.due.localeCompare(b.due)).map((r) => r.caseId);
  if (!cases) return due;
  const conceito = new Map(cases.map((c) => [c.id, c.conceitos[0] ?? c.id]));
  const key = (id: string) => conceito.get(id) ?? `caso:${id}`;
  const restantes = [...due];
  const count = new Map<string, number>();
  for (const id of restantes) count.set(key(id), (count.get(key(id)) ?? 0) + 1);
  // Dá para terminar sem repetir vizinhos se nenhum conceito passar da metade (contando o último já posto).
  const viavel = (ultimo: string, n: number) => [...count].every(([k, c]) => c <= (k === ultimo ? Math.floor(n / 2) : Math.ceil(n / 2)));
  const out: string[] = [];
  let ultimo: string | undefined;
  while (restantes.length) {
    const diferentes = restantes.map((id, i) => [id, i] as const).filter(([id]) => key(id) !== ultimo);
    const tenta = (i: number) => { const k = key(restantes[i]); count.set(k, count.get(k)! - 1); const ok = viavel(k, restantes.length - 1); count.set(k, count.get(k)! + 1); return ok; };
    const escolha = diferentes.find(([, i]) => tenta(i))?.[1] ?? diferentes[0]?.[1] ?? 0;
    const [id] = restantes.splice(escolha, 1);
    count.set(key(id), count.get(key(id))! - 1);
    ultimo = key(id);
    out.push(id);
  }
  return out;
}

/**
 * Que tela abre um item da fila de revisão: `apt:<categoria>` (Sala de Testes: questão nova da categoria),
 * `tec:<cartão>` (Sala de Entrevista: cartão técnico) ou, sem prefixo, um caso.
 */
export type TipoItemRevisao = 'apt' | 'tec' | 'caso';
export function tipoDoItemDeRevisao(id: string): TipoItemRevisao {
  if (id.startsWith('apt:')) return 'apt';
  if (id.startsWith('tec:')) return 'tec';
  return 'caso';
}

/**
 * Revisões de hoje. No celular, casos que exigem o editor ficam esperando o computador (sem contar como erro);
 * as revisões `apt:` e `tec:` não usam editor e ficam na fila. `primeiro`: se estiver na fila, vem antes dos outros
 * (o item da Trilha na Sessão de hoje abre a revisão nele).
 */
export function reviewQueue(
  p: Progress, today: string, light: boolean, cases: Case[], primeiro?: string,
): { fila: string[]; paraComputador: number } {
  const due = dueReviews(p, today, cases);
  const byId = new Map(cases.map((c) => [c.id, c]));
  const fila = light ? due.filter((id) => {
    if (tipoDoItemDeRevisao(id) !== 'caso') return true;
    const c = byId.get(id); return !!c && isMobileFriendly(c);
  }) : due;
  const ordenada = primeiro && fila.includes(primeiro) ? [primeiro, ...fila.filter((id) => id !== primeiro)] : fila;
  return { fila: ordenada, paraComputador: due.length - fila.length };
}

export function stars(r?: CaseRecord): 0 | 1 | 2 | 3 {
  if (!r?.solved) return 0;
  return (3 - Math.min(r.hintsUsed, 2)) as 1 | 2 | 3;
}

export interface PlacementAnswer { correto: boolean; confianca: Confianca }

/**
 * Conceitos que o nivelamento valida: todos os itens do conceito respondidos certo e nenhum com confiança "Chute" (0).
 * `respostas[i]` é a resposta do item `itens[i]`; item sem resposta conta como não validado.
 */
export function placementMastery(itens: Pick<PlacementItem, 'conceitos'>[], respostas: PlacementAnswer[]): string[] {
  const ok = new Map<string, boolean>();
  itens.forEach((it, i) => {
    const r = respostas[i];
    const valido = !!r && r.correto && r.confianca !== 0;
    for (const k of it.conceitos) ok.set(k, (ok.get(k) ?? true) && valido);
  });
  return [...ok].filter(([, v]) => v).map(([k]) => k);
}

/** Registra uma resposta do nivelamento como evento (modo 'nivelamento', com a confiança). Não mexe nos casos. */
export function recordPlacementAnswer(
  p: Progress, item: Pick<PlacementItem, 'id' | 'tipo' | 'conceitos' | 'resposta'>,
  r: { escolha: number; confianca: Confianca; segundos: number }, now: Date,
): Progress {
  return recordEvent(p, {
    at: now.toISOString(), caseId: item.id, tipo: item.tipo, conceitos: [...item.conceitos], modo: 'nivelamento',
    correto: r.escolha === item.resposta, dicas: 0, segundos: r.segundos, confianca: r.confianca,
  });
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

export const eventId = (e: Pick<ProgressEvent, 'at' | 'caseId'>): string => `${e.at}|${e.caseId}`;

/**
 * União de listas de eventos: sem duplicar (id = instante + caso), em ordem de data, só os mais recentes de cada
 * grupo (MAX_EVENTS dos casos e MAX_EVENTS_TRILHA da Trilha). O corte depende só do conjunto, então a mescla
 * continua comutativa.
 */
export function mergeEvents(...listas: ProgressEvent[][]): ProgressEvent[] {
  const porId = new Map<string, ProgressEvent>();
  for (const lista of listas) for (const e of lista) if (!porId.has(eventId(e))) porId.set(eventId(e), e);
  const todos = [...porId.values()].sort((a, b) => a.at.localeCompare(b.at) || a.caseId.localeCompare(b.caseId));
  let sobraTrilha = todos.filter(ehEventoTrilha).length - MAX_EVENTS_TRILHA;
  let sobraCasos = todos.length - (sobraTrilha + MAX_EVENTS_TRILHA) - MAX_EVENTS;
  if (sobraTrilha <= 0 && sobraCasos <= 0) return todos;
  return todos.filter((e) => (ehEventoTrilha(e) ? sobraTrilha-- <= 0 : sobraCasos-- <= 0));
}

export function recordEvent(p: Progress, e: ProgressEvent): Progress {
  return { ...p, events: mergeEvents(p.events, [e]) };
}

/** Evento que é resposta (caso, revisão, nivelamento), e não reflexão. */
export const isAnswerEvent = (e: ProgressEvent): boolean => e.modo !== 'reflexao';

/**
 * Grava a reflexão de quem joga como um segundo evento (modo 'reflexao'), ligado ao caso do acerto. O acerto já foi
 * gravado na hora; como a nuvem só insere eventos (id repetido é ignorado), a reflexão não pode completar o mesmo
 * evento depois. O instante é pelo menos 1 ms depois do acerto, para o id (instante + caso) ser outro.
 */
export function recordReflection(p: Progress, acerto: ProgressEvent, texto: string, now: Date): Progress {
  const t = Math.max(now.getTime(), new Date(acerto.at).getTime() + 1);
  return recordEvent(p, {
    at: new Date(t).toISOString(), caseId: acerto.caseId, tipo: acerto.tipo, conceitos: [...acerto.conceitos], modo: 'reflexao',
    correto: acerto.correto, dicas: acerto.dicas, segundos: 0, reflexao: texto,
  });
}

const CSV_COLUNAS = ['data', 'caso', 'tipo', 'conceitos', 'modo', 'correto', 'dicas', 'segundos', 'confianca', 'variante', 'reflexao'];
function csvCampo(v: string | number | undefined): string {
  if (v === undefined) return '';
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Histórico em CSV (RFC 4180: vírgula, aspas duplicadas, linhas separadas por CRLF). Datas em ISO (UTC),
 * conceitos separados por ";", correto como 1/0, campos opcionais vazios quando ausentes.
 * Linhas de modo "reflexao" não são respostas: correto, dicas, segundos, confiança e variante ficam vazios.
 */
export function exportEventsCsv(p: Progress): string {
  const linhas = p.events.map((e) => (isAnswerEvent(e)
    ? [e.at, e.caseId, e.tipo, e.conceitos.join(';'), e.modo, e.correto ? 1 : 0, e.dicas, e.segundos, e.confianca, e.variante, e.reflexao]
    : [e.at, e.caseId, e.tipo, e.conceitos.join(';'), e.modo, undefined, undefined, undefined, undefined, undefined, e.reflexao]
  ).map(csvCampo).join(','));
  return [CSV_COLUNAS.join(','), ...linhas].join('\r\n');
}

export const ROTULOS_CONFIANCA = ['Chute', 'Acho que sim', 'Tenho certeza'] as const;
export interface CalibrationRow { confianca: Confianca; rotulo: (typeof ROTULOS_CONFIANCA)[number]; respostas: number; acertos: number; taxa: number | null }

/** Para cada nível de confiança declarado, quantas respostas e a taxa de acerto (null se não houver respostas). */
export function calibration(p: Progress): CalibrationRow[] {
  return ([0, 1, 2] as const).map((confianca) => {
    const es = p.events.filter((e) => isAnswerEvent(e) && e.confianca === confianca);
    const acertos = es.filter((e) => e.correto).length;
    return { confianca, rotulo: ROTULOS_CONFIANCA[confianca], respostas: es.length, acertos, taxa: es.length ? acertos / es.length : null };
  });
}

/** Cria ou edita uma história. Uma história apagada não volta por aqui (o id fica encerrado). */
export function salvarHistoria(p: Progress, h: HistoriaNova, now: Date): Progress {
  if (p.historias[h.id]?.apagada) return p;
  const nova: Historia = {
    id: h.id, titulo: h.titulo, tema: h.tema, situacao: h.situacao, tarefa: h.tarefa, acao: h.acao, resultado: h.resultado,
    palavrasChave: [...h.palavrasChave], updatedAt: now.toISOString(),
  };
  return { ...p, historias: { ...p.historias, [h.id]: nova } };
}

/** Apaga uma história: marca `apagada` e limpa o texto, mas mantém o registro (lápide para a sincronização). */
export function apagarHistoria(p: Progress, id: string, now: Date): Progress {
  const h = p.historias[id];
  if (!h) return p;
  const lapide: Historia = {
    id, titulo: '', tema: h.tema, situacao: '', tarefa: '', acao: '', resultado: '', palavrasChave: [],
    updatedAt: now.toISOString(), apagada: true,
  };
  return { ...p, historias: { ...p.historias, [id]: lapide } };
}

/** Histórias não apagadas, a mais recente primeiro. */
export const historiasAtivas = (p: Progress): Historia[] =>
  Object.values(p.historias ?? {}).filter((h) => !h.apagada).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));

/** Id do item de revisão de um cartão técnico da Sala de Entrevista. */
export const tecId = (cartaoId: string): string => `tec:${cartaoId}`;

/**
 * Autoavaliação de um cartão técnico ("eu sabia" ou não). Na primeira vez o cartão entra na revisão espaçada para
 * amanhã; depois segue recordReview (acerto avança 3, 7, 14, 30 dias; erro volta para amanhã).
 */
export function registrarCartaoTecnico(p: Progress, cartaoId: string, sabia: boolean, now: Date): Progress {
  const id = tecId(cartaoId);
  if (p.reviews[id]) return recordReview(p, id, sabia, now);
  const item: ReviewItem = { caseId: id, step: 0, due: addDays(localDay(now), INTERVALOS[0]), updatedAt: now.toISOString() };
  return { ...p, reviews: { ...p.reviews, [id]: item } };
}

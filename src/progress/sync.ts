import type { SupabaseClient } from '@supabase/supabase-js';
import { ehListaDeTextos, emptyProgress, eventId, UPDATED_AT_MIGRACAO, MAX_EVENTS, MAX_EVENTS_TRILHA, mergeEvents, MODOS_TRILHA, REGRA_ATUAL, diaDoNivelamento, migrarRevisoes, type CaseRecord, type Nivelamento, type Historia, type Progress, type ProgressEvent, type ReviewItem } from './model';
import { rememberRoute } from '../app/router';
import { avisoDeDescartados, eventoValido, historiaValida, nivelamentoValido, registroValido, revisaoValida } from './validacao';

export { eventId };

export interface ProgressRow { user_id: string; item_id: string; data: unknown; updated_at: string }

function newest<T extends { updatedAt: string }>(a: T | undefined, b: T | undefined): T | undefined {
  if (!a) return b;
  if (!b) return a;
  return b.updatedAt > a.updatedAt ? b : a;
}

/**
 * Registro de caso: resolvido nunca volta a não resolvido (um aparelho desatualizado que erra depois não desfaz
 * o acerto do outro). solved = a || b; solvedAt = o mais antigo; dicas e erros = o maior; updatedAt = o mais
 * recente. Regra nova (ver CaseRecord): revelado e chute vêm de qualquer lado resolvido; errosTolerados = a maior
 * entre os lados resolvidos (sem nenhum resolvido, a menor), para a mescla nunca tirar estrela; revisaoLimpaEm = a
 * mais antiga;
 * versaoRegra = a maior. Um registro resolvido antes da regra nova (sem versaoRegra nem errosTolerados) continua
 * congelado na regra antiga, a não ser que o outro lado também esteja resolvido e seja da regra nova: assim um
 * aparelho com a versão antiga, que devolve o registro só com os campos antigos, não desfaz a regra nova.
 * Campo a campo, então a mescla é comutativa e idempotente.
 */
const daRegraNova = (r: CaseRecord): boolean => r.versaoRegra !== undefined || r.errosTolerados !== undefined;

export function mergeRecord(a: CaseRecord | undefined, b: CaseRecord | undefined): CaseRecord | undefined {
  if (!a) return b;
  if (!b) return a;
  const out: CaseRecord = {
    caseId: a.caseId, solved: a.solved || b.solved,
    hintsUsed: Math.max(a.hintsUsed, b.hintsUsed), wrongAttempts: Math.max(a.wrongAttempts, b.wrongAttempts),
    updatedAt: a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt,
  };
  const datas = [a.solved ? a.solvedAt : undefined, b.solved ? b.solvedAt : undefined].filter((x): x is string => !!x).sort();
  if (datas.length) out.solvedAt = datas[0];
  const resolvidoNovo = [a, b].some((r) => r.solved && daRegraNova(r));
  const congelado = !resolvidoNovo && [a, b].some((r) => r.solved && !daRegraNova(r));
  if (!congelado && [a, b].some(daRegraNova)) {
    // Com um lado resolvido, vale a tolerância dos resolvidos (a maior, para nada regredir: o celular tolera 0 no
    // achar-erro e o computador 2); sem nenhum resolvido, a menor, como antes.
    const resolvidos = [a, b].filter((r) => r.solved && r.errosTolerados !== undefined).map((r) => r.errosTolerados!);
    const tolerancias = [a.errosTolerados, b.errosTolerados].filter((x): x is number => x !== undefined);
    out.errosTolerados = resolvidos.length ? Math.max(...resolvidos) : tolerancias.length ? Math.min(...tolerancias) : 0;
    out.versaoRegra = Math.max(REGRA_ATUAL, ...[a.versaoRegra, b.versaoRegra].filter((x): x is number => x !== undefined));
  }
  if ([a, b].some((r) => r.solved && r.revelado)) out.revelado = true;
  if ([a, b].some((r) => r.solved && r.chute)) out.chute = true;
  const revisoes = [a.revisaoLimpaEm, b.revisaoLimpaEm].filter((x): x is string => !!x).sort();
  if (out.solved && revisoes.length) out.revisaoLimpaEm = revisoes[0];
  return out;
}

/**
 * Revisões: vence a mais recente; com a mesma data de atualização, nunca regride (encerrada vence aberta,
 * depois o passo maior, depois o vencimento mais distante). Assim a mescla dá o mesmo resultado nos dois sentidos.
 */
function newestReview(a: ReviewItem | undefined, b: ReviewItem | undefined): ReviewItem | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.updatedAt !== b.updatedAt) return b.updatedAt > a.updatedAt ? b : a;
  const score = (r: ReviewItem) => [r.done ? 1 : 0, r.step] as const;
  const [da, sa] = score(a), [db, sb] = score(b);
  if (da !== db) return db > da ? b : a;
  if (sa !== sb) return sb > sa ? b : a;
  return b.due > a.due ? b : a;
}

/**
 * Histórias: vence a versão mais recente (apagar também é uma versão, com a data em que se apagou). No empate,
 * apagada vence; entre duas edições do mesmo instante, a de maior texto serializado, para dar o mesmo resultado
 * nos dois sentidos.
 */
export function mergeHistoria(a: Historia | undefined, b: Historia | undefined): Historia | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.updatedAt !== b.updatedAt) return b.updatedAt > a.updatedAt ? b : a;
  if (!!a.apagada !== !!b.apagada) return b.apagada ? b : a;
  return JSON.stringify(b) > JSON.stringify(a) ? b : a;
}

/**
 * Nivelamento: os conceitos e o updatedAt são os do mais recente; o dia de cada conceito (`desde`) é o mais antigo
 * entre os dois lados que o validaram (diaDoNivelamento), então um aparelho com a versão antiga, que salva sem
 * `desde`, não puxa para hoje a data dos conceitos validados antes. Comutativo e idempotente.
 */
export function mergeNivelamento(a: Nivelamento | null | undefined, b: Nivelamento | null | undefined): Nivelamento | null {
  if (!a || !b) return a ?? b ?? null;
  // No empate de data, a lista de maior texto, para dar o mesmo resultado nos dois sentidos.
  const venc = a.updatedAt !== b.updatedAt ? newest(a, b)! : JSON.stringify(b.concepts) > JSON.stringify(a.concepts) ? b : a;
  const desde: Record<string, string> = {};
  for (const k of venc.concepts) {
    const dias = [diaDoNivelamento(a, k), diaDoNivelamento(b, k)].filter((x): x is string => !!x).sort();
    desde[k] = dias[0];
  }
  return { concepts: [...venc.concepts], updatedAt: venc.updatedAt, desde };
}

/**
 * Junta o progresso de dois aparelhos: registros de caso campo a campo (mergeRecord), revisões e nivelamento pelo
 * mais recente; eventos se somam (união); histórias pela versão mais recente (mergeHistoria); promoções vistas se
 * somam (união ordenada; o campo só aparece se um dos lados o tem). Nada se perde.
 */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const records: Record<string, CaseRecord> = {};
  for (const k of new Set([...Object.keys(a.records), ...Object.keys(b.records)])) records[k] = mergeRecord(a.records[k], b.records[k])!;
  const reviews: Record<string, ReviewItem> = {};
  for (const k of new Set([...Object.keys(a.reviews), ...Object.keys(b.reviews)])) reviews[k] = newestReview(a.reviews[k], b.reviews[k])!;
  const historias: Record<string, Historia> = {};
  const ha = a.historias ?? {}, hb = b.historias ?? {};
  for (const k of new Set([...Object.keys(ha), ...Object.keys(hb)])) historias[k] = mergeHistoria(ha[k], hb[k])!;
  const out: Progress = {
    records,
    reviews,
    placement: mergeNivelamento(a.placement, b.placement),
    events: mergeEvents(a.events ?? [], b.events ?? []),
    historias,
  };
  if (a.promocoesVistas || b.promocoesVistas) out.promocoesVistas = [...new Set([...a.promocoesVistas ?? [], ...b.promocoesVistas ?? []])].sort();
  return out;
}

/** Linha da tabela `eventos` (supabase/migrations/002_eventos.sql). Só se insere; nunca se altera nem apaga. */
export interface EventRow { user_id: string; id: string; data: ProgressEvent; at: string }

export const eventsToRows = (events: ProgressEvent[], userId: string): EventRow[] =>
  events.map((e) => ({ user_id: userId, id: eventId(e), data: e, at: e.at }));

/** Eventos das linhas da nuvem; os malformados (eventoValido) ficam de fora. */
export const eventsFromRows = (rows: Pick<EventRow, 'data'>[]): ProgressEvent[] => mergeEvents(eventosValidosDaNuvem(rows.map((r) => r.data)));

function eventosValidosDaNuvem(dados: unknown[]): ProgressEvent[] {
  const ok = dados.filter(eventoValido);
  const aviso = avisoDeDescartados(dados.length - ok.length);
  if (aviso) console.warn(`Eventos da nuvem: ${aviso}`);
  return ok;
}

/** Eventos locais que a nuvem ainda não tem. */
export const eventsToPush = (local: ProgressEvent[], remoteIds: Set<string>): ProgressEvent[] =>
  local.filter((e) => !remoteIds.has(eventId(e)));

export function toRows(p: Progress, userId: string): ProgressRow[] {
  const rows: ProgressRow[] = [];
  for (const r of Object.values(p.records)) rows.push({ user_id: userId, item_id: `rec:${r.caseId}`, data: r, updated_at: r.updatedAt });
  for (const r of Object.values(p.reviews)) rows.push({ user_id: userId, item_id: `rev:${r.caseId}`, data: r, updated_at: r.updatedAt });
  for (const h of Object.values(p.historias ?? {})) rows.push({ user_id: userId, item_id: `hist:${h.id}`, data: h, updated_at: h.updatedAt });
  if (p.placement) rows.push({ user_id: userId, item_id: 'placement', data: p.placement, updated_at: p.placement.updatedAt });
  // Promoções vistas: uma linha só, juntada por união no pull (mergeProgress), então a data não decide nada.
  // Um aparelho com a versão antiga não lê nem regrava essa linha (o upsert é por item).
  if (p.promocoesVistas?.length) rows.push({ user_id: userId, item_id: 'promocoes', data: [...p.promocoesVistas], updated_at: UPDATED_AT_MIGRACAO });
  return rows;
}

/** Progresso das linhas da nuvem; linha malformada (validacao.ts) fica de fora, com aviso no console. */
export function fromRows(rows: Pick<ProgressRow, 'item_id' | 'data'>[]): Progress {
  const p = emptyProgress();
  let descartados = 0;
  for (const row of rows) {
    const id = row.item_id;
    if (id.startsWith('rec:')) { if (registroValido(id.slice(4), row.data)) p.records[id.slice(4)] = row.data; else descartados++; }
    else if (id.startsWith('rev:')) { if (revisaoValida(id.slice(4), row.data)) p.reviews[id.slice(4)] = row.data; else descartados++; }
    else if (id.startsWith('hist:')) { if (historiaValida(id.slice(5), row.data)) p.historias[id.slice(5)] = row.data; else descartados++; }
    else if (id === 'placement') { if (nivelamentoValido(row.data)) p.placement = row.data; else descartados++; }
    else if (id === 'promocoes' && ehListaDeTextos(row.data)) p.promocoesVistas = [...row.data];
  }
  const aviso = avisoDeDescartados(descartados);
  if (aviso) console.warn(`Progresso da nuvem: ${aviso}`);
  return p;
}

type Env = Partial<Record<'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY', string>>;
const ENV: Env = import.meta.env;

export const supabaseEnabled = (env: Env = ENV): boolean => !!(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY);

/**
 * Fluxo PKCE: o supabase-js 2.120 usa por padrão o fluxo implícito, que devolve o token no "#" da URL e
 * colide com o roteador por hash. Com PKCE o link do e-mail volta com ?code= na query; o próprio cliente
 * troca o código pela sessão (detectSessionInUrl) e tira o ?code= da URL com history.replaceState.
 */
export const SUPABASE_AUTH_OPTIONS = { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } as const;

let client: Promise<SupabaseClient> | null = null;
/** Cliente Supabase carregado sob demanda (não pesa no celular quando desligado). */
export function getSupabase(): Promise<SupabaseClient> {
  if (!supabaseEnabled()) return Promise.reject(new Error('Supabase não configurado'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(ENV.VITE_SUPABASE_URL!, ENV.VITE_SUPABASE_ANON_KEY!, { auth: { ...SUPABASE_AUTH_OPTIONS } }));
  return client;
}

export async function currentUserId(): Promise<string | null> {
  if (!supabaseEnabled()) return null;
  const sb = await getSupabase();
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? null;
}

const PAGINA = 1000; // limite padrão de linhas por resposta da API do Supabase

/**
 * Os eventos mais recentes da nuvem, por grupo (em páginas): MAX_EVENTS dos casos e MAX_EVENTS_TRILHA da Trilha,
 * em consultas separadas, para os simulados não ocuparem as páginas dos eventos de caso.
 */
export async function pullEvents(sb: SupabaseClient): Promise<ProgressEvent[]> {
  const out: ProgressEvent[] = [];
  const trilha = `(${MODOS_TRILHA.join(',')})`;
  for (const [ehTrilha, teto] of [[false, MAX_EVENTS], [true, MAX_EVENTS_TRILHA]] as const) {
    for (let de = 0; de < teto; de += PAGINA) {
      const ate = Math.min(de + PAGINA, teto) - 1;
      const q = sb.from('eventos').select('data');
      const filtrada = ehTrilha ? q.in('data->>modo', [...MODOS_TRILHA]) : q.not('data->>modo', 'in', trilha);
      const { data, error } = await filtrada.order('at', { ascending: false }).range(de, ate);
      if (error) throw error;
      out.push(...eventosValidosDaNuvem((data ?? []).map((r) => r.data)));
      if ((data ?? []).length < ate - de + 1) break;
    }
  }
  return out;
}

/**
 * Baixa o progresso e os eventos da nuvem e junta com o local. `remoteEventIds` diz quais eventos a nuvem
 * já tem, para o push mandar só os novos.
 */
export async function pullAndMerge(local: Progress): Promise<{ progress: Progress; remoteEventIds: Set<string> }> {
  const sb = await getSupabase();
  const { data, error } = await sb.from('progresso').select('item_id, data');
  if (error) throw error;
  const remoto = fromRows(data ?? []);
  remoto.events = await pullEvents(sb);
  // Registros resolvidos vindos da nuvem também precisam de item de revisão (ver migrarRevisoes).
  return { progress: migrarRevisoes(mergeProgress(local, remoto), new Date()), remoteEventIds: new Set(remoto.events.map(eventId)) };
}

/** Envia o progresso (upsert por item) e os eventos novos (só insere; um id repetido é ignorado). */
export async function push(p: Progress, userId: string, remoteEventIds: Set<string> = new Set()): Promise<void> {
  const sb = await getSupabase();
  const rows = toRows(p, userId);
  if (rows.length > 0) {
    const { error } = await sb.from('progresso').upsert(rows, { onConflict: 'user_id,item_id' });
    if (error) throw error;
  }
  const novos = eventsToRows(eventsToPush(p.events, remoteEventIds), userId);
  for (let i = 0; i < novos.length; i += 500) {
    const { error } = await sb.from('eventos').upsert(novos.slice(i, i + 500), { onConflict: 'user_id,id', ignoreDuplicates: true });
    if (error) throw error;
  }
}

export async function sendMagicLink(email: string): Promise<void> {
  const sb = await getSupabase();
  rememberRoute(location.hash); // o link do e-mail volta sem o "#"; a rota é restaurada depois do login
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const sb = await getSupabase();
  await sb.auth.signOut();
}

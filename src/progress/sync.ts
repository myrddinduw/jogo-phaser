import type { SupabaseClient } from '@supabase/supabase-js';
import { emptyProgress, type Progress } from './model';

export interface ProgressRow { user_id: string; item_id: string; data: unknown; updated_at: string }

function newest<T extends { updatedAt: string }>(a: T | undefined, b: T | undefined): T | undefined {
  if (!a) return b;
  if (!b) return a;
  return b.updatedAt > a.updatedAt ? b : a;
}

function mergeMap<T extends { updatedAt: string }>(a: Record<string, T>, b: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = newest(a[k], b[k])!;
  return out;
}

/** Junta o progresso de dois aparelhos: por item, vence o mais recente. Nada se perde. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  return {
    records: mergeMap(a.records, b.records),
    reviews: mergeMap(a.reviews, b.reviews),
    placement: newest(a.placement ?? undefined, b.placement ?? undefined) ?? null,
  };
}

export function toRows(p: Progress, userId: string): ProgressRow[] {
  const rows: ProgressRow[] = [];
  for (const r of Object.values(p.records)) rows.push({ user_id: userId, item_id: `rec:${r.caseId}`, data: r, updated_at: r.updatedAt });
  for (const r of Object.values(p.reviews)) rows.push({ user_id: userId, item_id: `rev:${r.caseId}`, data: r, updated_at: r.updatedAt });
  if (p.placement) rows.push({ user_id: userId, item_id: 'placement', data: p.placement, updated_at: p.placement.updatedAt });
  return rows;
}

export function fromRows(rows: Pick<ProgressRow, 'item_id' | 'data'>[]): Progress {
  const p = emptyProgress();
  for (const row of rows) {
    if (row.item_id.startsWith('rec:')) p.records[row.item_id.slice(4)] = row.data as Progress['records'][string];
    else if (row.item_id.startsWith('rev:')) p.reviews[row.item_id.slice(4)] = row.data as Progress['reviews'][string];
    else if (row.item_id === 'placement') p.placement = row.data as Progress['placement'];
  }
  return p;
}

type Env = Partial<Record<'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY', string>>;
const ENV: Env = import.meta.env;

export const supabaseEnabled = (env: Env = ENV): boolean => !!(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY);

let client: Promise<SupabaseClient> | null = null;
/** Cliente Supabase carregado sob demanda (não pesa no celular quando desligado). */
export function getSupabase(): Promise<SupabaseClient> {
  if (!supabaseEnabled()) return Promise.reject(new Error('Supabase não configurado'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(ENV.VITE_SUPABASE_URL!, ENV.VITE_SUPABASE_ANON_KEY!));
  return client;
}

export async function currentUserId(): Promise<string | null> {
  if (!supabaseEnabled()) return null;
  const sb = await getSupabase();
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? null;
}

/** Baixa o progresso da nuvem, junta com o local e devolve o resultado. */
export async function pullAndMerge(local: Progress): Promise<Progress> {
  const sb = await getSupabase();
  const { data, error } = await sb.from('progresso').select('item_id, data');
  if (error) throw error;
  return mergeProgress(local, fromRows(data ?? []));
}

export async function push(p: Progress, userId: string): Promise<void> {
  const rows = toRows(p, userId);
  if (rows.length === 0) return;
  const sb = await getSupabase();
  const { error } = await sb.from('progresso').upsert(rows, { onConflict: 'user_id,item_id' });
  if (error) throw error;
}

export async function sendMagicLink(email: string): Promise<void> {
  const sb = await getSupabase();
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const sb = await getSupabase();
  await sb.auth.signOut();
}

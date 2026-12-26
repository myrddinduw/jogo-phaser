/**
 * PROTÓTIPO (spike desktop): levar o progresso entre aparelhos sem Supabase.
 * - Arquivo: JSON com envelope { formato, versao, exportadoEm, progresso } (o `progresso` é o mesmo de
 *   localStorage['detetive.progress.v1']).
 * - Código: "DD1." + base64url(gzip(JSON do envelope)), para copiar/colar (mensagem para si mesmo) ou QR.
 * Importar nunca sobrescreve: junta com mergeProgress (a mesma mescla da sincronização; comutativa, nada se perde).
 */
import { emptyProgress, type Progress } from './model';
import { loadLocal } from './store';
import { mergeProgress } from './sync';

export const FORMATO = 'detetive-progresso';
export const VERSAO = 1;
const PREFIXO = 'DD1.';

export interface Envelope { formato: typeof FORMATO; versao: number; exportadoEm: string; progresso: Progress }

export function envelope(p: Progress, now = new Date(), opcoes: { semEventos?: boolean } = {}): Envelope {
  const progresso = opcoes.semEventos ? { ...p, events: [] } : p;
  return { formato: FORMATO, versao: VERSAO, exportadoEm: now.toISOString(), progresso };
}

export const arquivoDeProgresso = (p: Progress, now = new Date()): string => JSON.stringify(envelope(p, now));
export const nomeDoArquivo = (now = new Date()): string => `detetive-progresso-${now.toISOString().slice(0, 10)}.json`;

async function transformar(bytes: Uint8Array, t: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const s = new Blob([bytes as BlobPart]).stream().pipeThrough(t);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const paraB64url = (b: Uint8Array): string => {
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const deB64url = (t: string): Uint8Array => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Código compacto. `semEventos` deixa só registros, revisões, nivelamento e histórias (cabe melhor num QR). */
export async function codigoDeProgresso(p: Progress, now = new Date(), opcoes: { semEventos?: boolean } = {}): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(envelope(p, now, opcoes)));
  return PREFIXO + paraB64url(await transformar(json, new CompressionStream('gzip')));
}

/** Lê arquivo (JSON) ou código (DD1.…) e devolve o progresso normalizado como o do localStorage, ou um erro em português. */
export async function lerProgresso(texto: string, now = new Date()): Promise<Progress> {
  const t = texto.trim();
  let bruto: unknown;
  try {
    if (t.startsWith(PREFIXO)) {
      const json = new TextDecoder().decode(await transformar(deB64url(t.slice(PREFIXO.length).replace(/\s+/g, '')), new DecompressionStream('gzip')));
      bruto = JSON.parse(json);
    } else bruto = JSON.parse(t);
  } catch { throw new Error('Não consegui ler: o código ou o arquivo está incompleto ou não é do Detetive de Dados.'); }
  const env = bruto as Partial<Envelope>;
  if (!env || env.formato !== FORMATO || typeof env.versao !== 'number') throw new Error('Este arquivo não é um progresso do Detetive de Dados.');
  if (env.versao > VERSAO) throw new Error('Este progresso veio de uma versão mais nova do jogo. Atualize o app e tente de novo.');
  const p = env.progresso as Partial<Progress> | undefined;
  if (!p || typeof p !== 'object' || typeof p.records !== 'object' || p.records === null) throw new Error('O arquivo não tem os registros de progresso.');
  // Mesma normalização do carregamento local (campos que faltam, migração das revisões).
  const memoria = new Map([['detetive.progress.v1', JSON.stringify(p)]]);
  return loadLocal({ getItem: (k) => memoria.get(k) ?? null, setItem: () => undefined }, now);
}

/** Importa juntando com o progresso deste aparelho (nunca apaga nada daqui). */
export async function importarProgresso(local: Progress, texto: string, now = new Date()): Promise<Progress> {
  return mergeProgress(local ?? emptyProgress(), await lerProgresso(texto, now));
}

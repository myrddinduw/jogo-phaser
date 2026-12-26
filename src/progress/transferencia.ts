/**
 * Levar o progresso entre aparelhos sem Supabase (veio do spike do app instalado).
 * - Arquivo: JSON com envelope { formato, versao, exportadoEm, progresso } (o `progresso` é o mesmo de
 *   localStorage['detetive.progress.v1']).
 * - Código: "DD1." + base64url(gzip(JSON do envelope)), para copiar e colar (mensagem para si mesmo) ou QR.
 *   Usa CompressionStream, nativo do navegador: funciona no modo leve, sem `.wasm`.
 * Importar nunca sobrescreve: junta com mergeProgress (a mesma mescla da sincronização) e não deixa um progresso
 * importado tirar estrela de um caso que este aparelho já resolveu.
 */
import { emptyProgress, eventId, stars, type CaseRecord, type Progress } from './model';
import { loadLocal } from './store';
import { mergeProgress } from './sync';

export const FORMATO = 'detetive-progresso';
export const VERSAO = 1;
const PREFIXO = 'DD1.';
/** Texto maior que isso não é lido (um progresso cheio, com 7.000 eventos, fica bem abaixo). */
export const LIMITE_TEXTO = 20 * 1024 * 1024;

export interface Envelope { formato: typeof FORMATO; versao: number; exportadoEm: string; progresso: Progress }

export function envelope(p: Progress, now = new Date(), opcoes: { semEventos?: boolean } = {}): Envelope {
  const progresso = opcoes.semEventos ? { ...p, events: [] } : p;
  return { formato: FORMATO, versao: VERSAO, exportadoEm: now.toISOString(), progresso };
}

export const arquivoDeProgresso = (p: Progress, now = new Date()): string => JSON.stringify(envelope(p, now));
export const nomeDoArquivo = (now = new Date()): string => `detetive-progresso-${now.toISOString().slice(0, 10)}.json`;

/** Um código não descomprime para mais que isso (um progresso cheio fica bem abaixo; acima é bomba de gzip). */
export const LIMITE_DESCOMPRIMIDO = 5 * 1024 * 1024;
const MSG_GRANDE = 'Este texto é grande demais para ser um progresso do Detetive de Dados.';
/** Erro que já tem a mensagem certa para quem joga (não vira "Não consegui ler"). */
class ErroDeLeitura extends Error {}

async function transformar(bytes: Uint8Array, t: CompressionStream | DecompressionStream, limite = Infinity): Promise<Uint8Array> {
  const leitor = new Blob([bytes as BlobPart]).stream().pipeThrough(t).getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > limite) { void leitor.cancel().catch(() => undefined); throw new ErroDeLeitura(MSG_GRANDE); }
    partes.push(value);
  }
  const out = new Uint8Array(total);
  let i = 0; for (const p of partes) { out.set(p, i); i += p.length; }
  return out;
}
const paraB64url = (b: Uint8Array): string => {
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const deB64url = (t: string): Uint8Array => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Quantas vezes tirar um pedaço do fim (assinatura como "Enviado do meu iPhone") antes de desistir. */
const MAX_PEDACOS_DESCARTADOS = 12;

/**
 * Depois de "DD1.": só o alfabeto base64url, com espaços e quebras de linha no meio; para no primeiro caractere
 * de fora (aspas, ponto, emoji, letra acentuada). Palavras soltas depois do código ("Enviado do meu iPhone") usam
 * o mesmo alfabeto, então tenta o trecho inteiro e vai tirando pedaços do fim: o gzip confere o próprio fim
 * (tamanho e CRC) e recusa bytes a mais, então só o código exato descomprime.
 */
async function jsonDoCodigo(depoisDoPrefixo: string): Promise<string> {
  const pedacos = (/^[A-Za-z0-9_\-\s]*/.exec(depoisDoPrefixo)?.[0] ?? '').split(/\s+/).filter(Boolean);
  let erro: unknown = new Error('código vazio');
  for (let n = pedacos.length; n >= 1 && n >= pedacos.length - MAX_PEDACOS_DESCARTADOS; n--) {
    try {
      return new TextDecoder().decode(await transformar(deB64url(pedacos.slice(0, n).join('')), new DecompressionStream('gzip'), LIMITE_DESCOMPRIMIDO));
    } catch (e) { if (e instanceof ErroDeLeitura) throw e; erro = e; }
  }
  throw erro;
}

/** Código compacto. `semEventos` deixa só registros, revisões, nivelamento e histórias (cabe melhor num QR). */
export async function codigoDeProgresso(p: Progress, now = new Date(), opcoes: { semEventos?: boolean } = {}): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(envelope(p, now, opcoes)));
  return PREFIXO + paraB64url(await transformar(json, new CompressionStream('gzip')));
}

/**
 * Lê arquivo (JSON, com ou sem BOM) ou código (DD1.…, mesmo no meio de uma mensagem e quebrado em linhas) e devolve
 * o progresso normalizado como o do localStorage, ou um erro em português.
 */
export async function lerProgresso(texto: string, now = new Date()): Promise<Progress> {
  if (texto.length > LIMITE_TEXTO) throw new Error(MSG_GRANDE);
  const t = texto.replace(/\uFEFF/g, '').trim();
  const inicio = t.indexOf(PREFIXO);
  let bruto: unknown;
  try {
    if (inicio >= 0) bruto = JSON.parse(await jsonDoCodigo(t.slice(inicio + PREFIXO.length)));
    else bruto = JSON.parse(t);
  } catch (e) {
    if (e instanceof ErroDeLeitura) throw new Error(e.message);
    throw new Error('Não consegui ler: o código ou o arquivo está incompleto ou não é do Detetive de Dados.');
  }
  const env = bruto as Partial<Envelope> | null;
  if (!env || typeof env !== 'object' || env.formato !== FORMATO) throw new Error('Este arquivo não é um progresso do Detetive de Dados.');
  if (!Number.isInteger(env.versao) || (env.versao as number) < 1) throw new Error('Este progresso tem uma versão inválida: o arquivo ou o código foi alterado ou está corrompido.');
  if ((env.versao as number) > VERSAO) throw new Error('Este progresso veio de uma versão mais nova do jogo. Atualize o app e tente de novo.');
  const p = env.progresso as Partial<Progress> | undefined;
  if (!p || typeof p !== 'object' || typeof p.records !== 'object' || p.records === null) throw new Error('O arquivo não tem os registros de progresso.');
  // Registros e revisões malformados saem antes da mescla (a sincronização grava updated_at, que não pode ser vazio).
  const records = soOsValidos(p.records, registroValido);
  const reviews = soOsValidos(p.reviews ?? {}, revisaoValida);
  const limpo = { ...p, records: records.validos, reviews: reviews.validos };
  // Mesma normalização do carregamento local (campos que faltam, migração das revisões).
  const memoria = new Map([['detetive.progress.v1', JSON.stringify(limpo)]]);
  const out = loadLocal({ getItem: (k) => memoria.get(k) ?? null, setItem: () => undefined }, now);
  const vazio = !Object.keys(out.records).length && !Object.keys(out.reviews).length && !out.events.length && !Object.keys(out.historias).length && !out.placement;
  if (vazio && (records.descartados || reviews.descartados)) throw new Error('Os registros deste progresso estão corrompidos: nada pôde ser aproveitado. Gere o código ou o arquivo de novo no outro aparelho.');
  return out;
}

const texto = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const numero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const opcional = (x: unknown, ok: (y: unknown) => boolean): boolean => x === undefined || ok(x);
const booleano = (x: unknown): boolean => typeof x === 'boolean';

function registroValido(id: string, r: unknown): boolean {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  const c = r as Record<string, unknown>;
  return c.caseId === id && booleano(c.solved) && numero(c.hintsUsed) && numero(c.wrongAttempts) && texto(c.updatedAt)
    && opcional(c.solvedAt, texto) && opcional(c.errosTolerados, numero) && opcional(c.versaoRegra, numero)
    && opcional(c.revelado, booleano) && opcional(c.chute, booleano);
}

function revisaoValida(id: string, r: unknown): boolean {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  const c = r as Record<string, unknown>;
  return c.caseId === id && numero(c.step) && texto(c.due) && texto(c.updatedAt);
}

/** Separa as entradas válidas; uma lista (em vez de objeto por id) conta como lixo inteiro. */
function soOsValidos<T>(mapa: unknown, ok: (id: string, v: unknown) => boolean): { validos: Record<string, T>; descartados: number } {
  if (!mapa || typeof mapa !== 'object') return { validos: {}, descartados: mapa === undefined || mapa === null ? 0 : 1 };
  if (Array.isArray(mapa)) return { validos: {}, descartados: Math.max(1, mapa.length) };
  const validos: Record<string, T> = {};
  let descartados = 0;
  for (const [id, v] of Object.entries(mapa)) if (ok(id, v)) validos[id] = v as T; else descartados++;
  return { validos, descartados };
}

/** Campos do registro que decidem as estrelas. */
const CAMPOS_ESTRELA = ['hintsUsed', 'wrongAttempts', 'errosTolerados', 'revelado', 'chute', 'versaoRegra'] as const;

/**
 * Importa juntando com o progresso deste aparelho (nunca apaga nada daqui). A mescla da sincronização guarda o
 * maior número de dicas e erros; ao importar, um caso já resolvido aqui mantém as estrelas daqui se a mescla
 * daria menos (quem joga não perde estrela por importar um progresso antigo). Importar de novo não muda nada.
 */
export async function importarProgresso(local: Progress, texto: string, now = new Date()): Promise<Progress> {
  return juntarImportado(local, await lerProgresso(texto, now));
}

/**
 * Parte síncrona da importação, para rodar dentro de update(p => …) com o progresso atual (o que outra janela ou
 * a sincronização gravou enquanto o código era lido não se perde).
 */
export function juntarImportado(local: Progress, importado: Progress): Progress {
  const base = local ?? emptyProgress();
  const junto = mergeProgress(base, importado);
  for (const [id, daqui] of Object.entries(base.records)) {
    const r = junto.records[id];
    if (!daqui.solved || !r || stars(r) >= stars(daqui)) continue;
    const novo: CaseRecord = { ...r };
    for (const k of CAMPOS_ESTRELA) delete novo[k];
    for (const k of CAMPOS_ESTRELA) if (daqui[k] !== undefined) (novo as unknown as Record<string, unknown>)[k] = daqui[k];
    junto.records[id] = novo;
  }
  return junto;
}

export interface ResumoImportacao { casos: number; revisoes: number; eventos: number; historias: number }

/**
 * O que a importação trouxe: casos que não existiam ou passaram a resolvidos, revisões e histórias que não
 * existiam (histórias apagadas não contam) e eventos (registros) que não estavam aqui.
 */
export function resumoDaImportacao(antes: Progress, depois: Progress): ResumoImportacao {
  const casos = Object.entries(depois.records).filter(([id, r]) => !antes.records[id] || (r.solved && !antes.records[id].solved)).length;
  const revisoes = Object.keys(depois.reviews).filter((id) => !antes.reviews[id]).length;
  const idsAntes = new Set((antes.events ?? []).map(eventId));
  const eventos = (depois.events ?? []).filter((e) => !idsAntes.has(eventId(e))).length;
  const ha = antes.historias ?? {};
  const historias = Object.entries(depois.historias ?? {}).filter(([id, h]) => !ha[id] && !h.apagada).length;
  return { casos, revisoes, eventos, historias };
}

/** Frase do resumo, como "Importado: 1 caso, 1 revisão e 20 registros novos.". */
export function textoDoResumo(r: ResumoImportacao): string {
  const partes: { n: number; um: string; varios: string; masc: boolean }[] = [
    { n: r.casos, um: 'caso', varios: 'casos', masc: true },
    { n: r.revisoes, um: 'revisão', varios: 'revisões', masc: false },
    { n: r.historias, um: 'história', varios: 'histórias', masc: false },
    { n: r.eventos, um: 'registro', varios: 'registros', masc: true },
  ].filter((x) => x.n > 0);
  if (partes.length === 0) return 'Nada novo: este progresso já estava neste aparelho.';
  const itens = partes.map((x) => `${x.n} ${x.n === 1 ? x.um : x.varios}`);
  const lista = itens.length === 1 ? itens[0] : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
  const plural = partes.length > 1 || partes[0].n > 1;
  const masc = partes.some((x) => x.masc);
  const novo = masc ? (plural ? 'novos' : 'novo') : (plural ? 'novas' : 'nova');
  return `Importado: ${lista} ${novo}.`;
}

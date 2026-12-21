import {
  localDay, recordEvent, registrarCartaoTecnico, salvarHistoria, tecId, type Historia, type HistoriaNova, type Progress, type ProgressEvent, type ReviewItem,
} from '../progress/model';
import { sortearPergunta, type AreaTecnica, type CartaoTecnico, type PerguntaComportamental } from './entrevista';

/** Lógica pura das telas da Sala de Entrevista (src/ui/selecao/entrevista/). */

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const pegar = (f: () => Storage): KV | undefined => { try { return f(); } catch { return undefined; } };
const sessao = (): KV | undefined => pegar(() => window.sessionStorage);
const local = (): KV | undefined => pegar(() => window.localStorage);

// ---------------------------------------------------------------- Cartões técnicos

/**
 * Fila de cartões: primeiro os vencidos (revisão `tec:<id>` com data até hoje, a mais antiga primeiro), depois os
 * que nunca foram vistos, na ordem do arquivo. Cartão com revisão terminada (`done`) ou ainda não vencida fica de fora.
 */
export function filaCartoes(
  cartoes: CartaoTecnico[], reviews: Record<string, ReviewItem>, hoje: string, area?: AreaTecnica,
): CartaoTecnico[] {
  const daArea = area ? cartoes.filter((c) => c.area === area) : cartoes;
  const vencidos = daArea
    .filter((c) => { const r = reviews[tecId(c.id)]; return r && !r.done && r.due <= hoje; })
    .sort((a, b) => reviews[tecId(a.id)].due.localeCompare(reviews[tecId(b.id)].due));
  const novos = daArea.filter((c) => !reviews[tecId(c.id)]);
  return [...vencidos, ...novos];
}

/**
 * "Eu sabia" / "Não sabia" num cartão: grava o evento (modo 'entrevista', caseId tec:<id>) e, se o cartão é novo
 * ou está vencido, avança a revisão espaçada. Estudar um cartão antes da data só grava o evento (não adianta a revisão).
 */
export function marcarCartao(p: Progress, cartaoId: string, sabia: boolean, segundos: number, agora: Date): Progress {
  const r = p.reviews[tecId(cartaoId)];
  const conta = !r || (!r.done && r.due <= localDay(agora));
  const comRevisao = conta ? registrarCartaoTecnico(p, cartaoId, sabia, agora) : p;
  return recordEvent(comRevisao, {
    at: agora.toISOString(), caseId: tecId(cartaoId), tipo: 'cartao-tecnico', conceitos: [], modo: 'entrevista',
    correto: sabia, dicas: 0, segundos,
  });
}

// ---------------------------------------------------------------- Autoavaliação

/** Tempo de resposta recomendado, em segundos. */
export const LIMITE_RESPOSTA = 120;

export interface Criterios { numero: boolean; tempo: boolean; respondeu: boolean }
export const ROTULOS_CRITERIOS: Record<keyof Criterios, string> = {
  numero: 'O resultado tem um número (%, horas, quantidade)?',
  tempo: 'Ficou em até 2 minutos?',
  respondeu: 'Respondeu exatamente o que foi perguntado?',
};

/** O critério do tempo vem preenchido pelo cronômetro; os outros, quem joga marca. */
export const criteriosIniciais = (segundos: number): Criterios => ({ numero: false, tempo: segundos <= LIMITE_RESPOSTA, respondeu: false });
export const todosMarcados = (c: Criterios): boolean => c.numero && c.tempo && c.respondeu;

/** O texto tem algum número (algarismo)? Usado para lembrar de quantificar o resultado da história. */
export const temNumero = (texto: string): boolean => /\d/.test(texto);

// ---------------------------------------------------------------- Pergunta do dia

/** Perguntas comportamentais já respondidas hoje (dia local), pelos eventos de modo 'entrevista'. */
export function perguntasFeitasHoje(events: ProgressEvent[], agora: Date): Set<string> {
  const hoje = localDay(agora);
  return new Set(events
    .filter((e) => e.modo === 'entrevista' && !e.caseId.startsWith('tec:') && localDay(new Date(e.at)) === hoje)
    .map((e) => e.caseId));
}

/** Semente estável para o dia e para quantas perguntas já saíram nele. */
export function sementeDoDia(dia: string, n: number): number {
  let h = 2166136261;
  for (const ch of `${dia}#${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Pergunta sorteada para agora: sem repetir as feitas hoje nem as puladas nesta visita. */
export function perguntaDoDia(
  agora: Date, events: ProgressEvent[], puladas: string[], perguntas?: PerguntaComportamental[],
): PerguntaComportamental {
  const fora = new Set([...perguntasFeitasHoje(events, agora), ...puladas]);
  return sortearPergunta(sementeDoDia(localDay(agora), fora.size), fora, perguntas);
}

// ---------------------------------------------------------------- Histórias

/** Id para uma história nova: nunca reaproveita um id que já existe (nem o de uma história apagada). */
export function novoIdHistoria(existentes: Record<string, Historia>, agora: Date, rand: () => number = Math.random): string {
  const base = `h-${agora.getTime().toString(36)}`;
  let sufixo = Math.floor(rand() * 36 ** 4);
  let id = `${base}-${sufixo.toString(36)}`;
  while (existentes[id]) { sufixo += 1; id = `${base}-${sufixo.toString(36)}`; }
  return id;
}

export const separarPalavras = (texto: string): string[] => texto.split(',').map((s) => s.trim()).filter(Boolean);

/** Formulário de história em edição. `id` null = história nova (o id é criado ao salvar). */
export interface Rascunho {
  id: string | null; tema: string; titulo: string;
  situacao: string; tarefa: string; acao: string; resultado: string; palavras: string;
}
const CAMPOS_TEXTO = ['tema', 'titulo', 'situacao', 'tarefa', 'acao', 'resultado', 'palavras'] as const;

export const rascunhoVazio = (tema: string): Rascunho =>
  ({ id: null, tema, titulo: '', situacao: '', tarefa: '', acao: '', resultado: '', palavras: '' });

export const rascunhoDeHistoria = (h: Historia): Rascunho => ({
  id: h.id, tema: h.tema, titulo: h.titulo, situacao: h.situacao, tarefa: h.tarefa, acao: h.acao,
  resultado: h.resultado, palavras: h.palavrasChave.join(', '),
});

/** Pode salvar: tem título e pelo menos uma das quatro partes escrita. */
export const rascunhoPronto = (r: Rascunho): boolean =>
  !!r.titulo.trim() && [r.situacao, r.tarefa, r.acao, r.resultado].some((t) => t.trim());

export const historiaDoRascunho = (r: Rascunho, id: string): HistoriaNova => ({
  id, titulo: r.titulo.trim(), tema: r.tema, situacao: r.situacao.trim(), tarefa: r.tarefa.trim(),
  acao: r.acao.trim(), resultado: r.resultado.trim(), palavrasChave: separarPalavras(r.palavras),
});

export const AVISO_HISTORIA_SALVA = 'História salva.';
export const AVISO_HISTORIA_APAGADA = 'Essa história tinha sido apagada (talvez em outro aparelho). O texto foi salvo como uma história nova.';

/**
 * Salva o rascunho: história nova ganha id novo; a editada fica com o mesmo id, salvo se ele já é uma lápide (a
 * história foi apagada, por exemplo em outro aparelho, enquanto era editada aqui). salvarHistoria não ressuscita
 * lápides, então aí o texto vai para um id novo, com um aviso, em vez de se perder.
 */
export function salvarRascunho(
  p: Progress, r: Rascunho, agora: Date, rand: () => number = Math.random,
): { progress: Progress; id: string; aviso: string } {
  const apagada = r.id !== null && !!p.historias[r.id]?.apagada;
  const id = r.id === null || apagada ? novoIdHistoria(p.historias, agora, rand) : r.id;
  return {
    progress: salvarHistoria(p, historiaDoRascunho(r, id), agora), id,
    aviso: apagada ? AVISO_HISTORIA_APAGADA : AVISO_HISTORIA_SALVA,
  };
}

const CHAVE_RASCUNHO = 'detetive.entrevista.rascunho';

/** Guarda o rascunho na aba (sessionStorage): não se perde se a página recarregar. Falha em silêncio. */
export function guardarRascunho(r: Rascunho, s: KV | undefined = sessao()): void {
  try { s?.setItem(CHAVE_RASCUNHO, JSON.stringify(r)); } catch { /* sem armazenamento */ }
}

export function lerRascunho(s: KV | undefined = sessao()): Rascunho | null {
  try {
    const o = JSON.parse(s?.getItem(CHAVE_RASCUNHO) ?? 'null') as Record<string, unknown> | null;
    if (!o || typeof o !== 'object') return null;
    if (!CAMPOS_TEXTO.every((k) => typeof o[k] === 'string')) return null;
    if (o.id !== null && typeof o.id !== 'string') return null;
    return o as unknown as Rascunho;
  } catch { return null; }
}

export function limparRascunho(s: KV | undefined = sessao()): void {
  try { s?.removeItem(CHAVE_RASCUNHO); } catch { /* sem armazenamento */ }
}

// ---------------------------------------------------------------- Idioma

export type Idioma = 'pt' | 'en';
const CHAVE_IDIOMA = 'detetive.entrevista.idioma';

export function lerIdioma(s: KV | undefined = local()): Idioma {
  try { return s?.getItem(CHAVE_IDIOMA) === 'en' ? 'en' : 'pt'; } catch { return 'pt'; }
}

export function guardarIdioma(i: Idioma, s: KV | undefined = local()): void {
  try { s?.setItem(CHAVE_IDIOMA, i); } catch { /* sem armazenamento */ }
}

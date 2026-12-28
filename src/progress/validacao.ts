/**
 * Validação do progresso que vem de fora da memória do jogo: o armazenamento local (loadLocal), a importação por
 * arquivo ou código (lerProgresso) e as linhas da nuvem (fromRows, eventsFromRows). Item malformado (editado à mão,
 * corrompido, de uma versão com bug) sai antes de chegar às telas, que contam com os tipos de model.ts: um evento sem
 * `conceitos` ou uma história sem `updatedAt` derrubava o app inteiro.
 */
import { planoValido } from './planoSelecao';
import { simuladoTecnicoValido, type SimuladoTecnicoRegistro } from '../selecao/historicoTecnico';
import { ehListaDeTextos, type CaseRecord, type Historia, type Nivelamento, type Progress, type ProgressEvent, type ResumoGestao, type ReviewItem } from './model';

const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const texto = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const textoLivre = (x: unknown): x is string => typeof x === 'string';
const numero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const finito = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const booleano = (x: unknown): x is boolean => typeof x === 'boolean';
const opcional = (x: unknown, ok: (y: unknown) => boolean): boolean => x === undefined || ok(x);

export function registroValido(id: string, r: unknown): r is CaseRecord {
  if (!objeto(r)) return false;
  return r.caseId === id && booleano(r.solved) && numero(r.hintsUsed) && numero(r.wrongAttempts) && texto(r.updatedAt)
    && opcional(r.solvedAt, texto) && opcional(r.errosTolerados, numero) && opcional(r.versaoRegra, numero)
    && opcional(r.revelado, booleano) && opcional(r.chute, booleano) && opcional(r.revisaoLimpaEm, texto);
}

export function revisaoValida(id: string, r: unknown): r is ReviewItem {
  if (!objeto(r)) return false;
  return r.caseId === id && numero(r.step) && texto(r.due) && texto(r.updatedAt)
    && opcional(r.done, booleano) && opcional(r.ultimaVariante, numero) && opcional(r.revisadoEm, texto) && opcional(r.armadilha, booleano);
}

export function eventoValido(e: unknown): e is ProgressEvent {
  if (!objeto(e)) return false;
  return texto(e.at) && texto(e.caseId) && textoLivre(e.tipo) && ehListaDeTextos(e.conceitos) && texto(e.modo)
    && booleano(e.correto) && finito(e.dicas) && finito(e.segundos)
    && opcional(e.confianca, numero) && opcional(e.variante, numero) && opcional(e.reflexao, textoLivre);
}

export function historiaValida(id: string, h: unknown): h is Historia {
  if (!objeto(h)) return false;
  return h.id === id && ['titulo', 'tema', 'situacao', 'tarefa', 'acao', 'resultado'].every((k) => textoLivre(h[k]))
    && ehListaDeTextos(h.palavrasChave) && texto(h.updatedAt) && opcional(h.apagada, booleano);
}

/** Resumo para a gestão (E4): texto livre, data e, opcional, a lista de conferência como booleanos. */
export function resumoValido(id: string, r: unknown): r is ResumoGestao {
  if (!objeto(r)) return false;
  return r.caseId === id && textoLivre(r.texto) && texto(r.updatedAt)
    && opcional(r.conferencia, (c) => Array.isArray(c) && c.every(booleano));
}

export function nivelamentoValido(n: unknown): n is Nivelamento {
  if (!objeto(n)) return false;
  return ehListaDeTextos(n.concepts) && texto(n.updatedAt)
    && opcional(n.desde, (d) => objeto(d) && Object.values(d).every(texto));
}

/** Separa as entradas válidas de um mapa por id; uma lista (em vez de objeto por id) conta como lixo inteiro. */
function soOsValidos<T>(mapa: unknown, ok: (id: string, v: unknown) => boolean): { validos: Record<string, T>; descartados: number } {
  if (mapa === undefined || mapa === null) return { validos: {}, descartados: 0 };
  if (Array.isArray(mapa)) return { validos: {}, descartados: Math.max(1, mapa.length) };
  if (typeof mapa !== 'object') return { validos: {}, descartados: 1 };
  const validos: Record<string, T> = {};
  let descartados = 0;
  for (const [id, v] of Object.entries(mapa)) if (ok(id, v)) validos[id] = v as T; else descartados++;
  return { validos, descartados };
}

export interface Saneado { progress: Progress; descartados: number }

/**
 * Progresso só com os itens válidos e quantos ficaram de fora. Campo ausente (progresso salvo antes dos eventos ou
 * das histórias) vira vazio sem contar como descartado. Não aplica a migração das revisões.
 */
export function sanearProgresso(bruto: unknown): Saneado {
  const p = objeto(bruto) ? bruto : {};
  const records = soOsValidos<CaseRecord>(p.records, registroValido);
  const reviews = soOsValidos<ReviewItem>(p.reviews, revisaoValida);
  const historias = soOsValidos<Historia>(p.historias, historiaValida);
  const resumos = soOsValidos<ResumoGestao>(p.resumos, resumoValido);
  const simulados = soOsValidos<SimuladoTecnicoRegistro>(p.simuladosTecnicos, simuladoTecnicoValido);
  const eventos = Array.isArray(p.events) ? p.events : [];
  const events = eventos.filter(eventoValido);
  const placementOk = p.placement === undefined || p.placement === null || nivelamentoValido(p.placement);
  const descartados = records.descartados + reviews.descartados + historias.descartados + resumos.descartados + simulados.descartados + (eventos.length - events.length)
    + (placementOk ? 0 : 1) + (p.events !== undefined && !Array.isArray(p.events) ? 1 : 0);
  const progress: Progress = {
    records: records.validos, reviews: reviews.validos,
    placement: placementOk && p.placement ? p.placement as Nivelamento : null,
    events, historias: historias.validos,
  };
  // promocoesVistas só entra quando é lista de textos (ausente = nenhuma; valor estranho é descartado).
  if (ehListaDeTextos(p.promocoesVistas)) progress.promocoesVistas = [...p.promocoesVistas];
  // Plano do modo Seleção: só entra inteiro e válido (valor estranho é descartado, como se nunca tivesse sido ligado).
  if (planoValido(p.planoSelecao)) progress.planoSelecao = { ...p.planoSelecao, dias: { ...p.planoSelecao.dias } };
  // resumos (E4) só entra quando o progresso traz o campo (ausente = nenhum resumo).
  if (p.resumos !== undefined && p.resumos !== null) progress.resumos = resumos.validos;
  // Simulados de entrevista técnica: só quando o progresso traz o campo (ausente = nenhum).
  if (p.simuladosTecnicos !== undefined && p.simuladosTecnicos !== null) progress.simuladosTecnicos = simulados.validos;
  return { progress, descartados };
}

/** Frase para quem joga quando itens ficaram de fora (null se nenhum). */
export function avisoDeDescartados(n: number): string | null {
  if (n <= 0) return null;
  return n === 1
    ? '1 item corrompido ficou de fora; o resto do progresso foi aproveitado.'
    : `${n} itens corrompidos ficaram de fora; o resto do progresso foi aproveitado.`;
}

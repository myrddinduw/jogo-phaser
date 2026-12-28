/**
 * Simulado, treino livre, ponto fraco e revisão `apt:` da Sala de Testes. Tudo puro (sem React nem armazenamento):
 * as telas guardam o EstadoSimulado no sessionStorage e chamam estas funções a cada ação.
 *
 * O estado só guarda números (categoria, semente e dificuldade de cada item; respostas; tempos em ms); as questões
 * são geradas de novo a partir da semente (questaoDoItem), então o JSON fica pequeno e sobrevive a recarregar.
 */
import { CATEGORIAS, gerarQuestao } from './index';
import { aptId, categoriaDeAptId } from './trilha';
import type { CategoriaAptidao, Dificuldade, Questao } from './types';
import { criarRng, embaralhar, inteiro } from './comum';
import {
  INTERVALOS, addDays, localDay, recordEvent, recordReview, revisadoEm,
  type Confianca, type Progress, type ProgressEvent, type ReviewItem,
} from '../progress/model';

export type TipoSimulado = 10 | 20;
export const CONFIG_SIMULADO: Record<TipoSimulado, { questoes: number; duracao: number }> = {
  10: { questoes: 12, duracao: 600 },
  20: { questoes: 25, duracao: 1200 },
};

export interface ItemSimulado { categoria: CategoriaAptidao; seed: number; dificuldade: Dificuldade }
export interface Simulado { tipo: TipoSimulado; seed: number; duracao: number; itens: ItemSimulado[] }

const SEMENTE_MAX = 999_999;
/** O que a pessoa vê: texto, opções e figuras (nas matrizes o texto é sempre o mesmo e muda só o SVG). */
const assinatura = (q: Questao) => [q.enunciado, q.opcoes.join('|'), q.figuraSvg ?? '', (q.opcoesSvg ?? []).join('|')].join('\n');
export const questaoDoItem = (it: ItemSimulado): Questao => gerarQuestao(it.categoria, it.seed, it.dificuldade);

/**
 * Ordem das categorias: todas (8) uma vez e o resto sorteado sem repetir além do necessário; depois arrumadas
 * para não haver duas iguais seguidas (escolha aleatória entre as que ainda deixam o resto arrumável).
 */
function ordemCategorias(n: number, r: () => number): CategoriaAptidao[] {
  const contagem = new Map<CategoriaAptidao, number>();
  let resto = n;
  while (resto > 0) {
    const rodada = embaralhar(r, CATEGORIAS).slice(0, Math.min(resto, CATEGORIAS.length));
    for (const c of rodada) contagem.set(c, (contagem.get(c) ?? 0) + 1);
    resto -= rodada.length;
  }
  const out: CategoriaAptidao[] = [];
  while (out.length < n) {
    const ultimo = out[out.length - 1];
    const restantes = n - out.length - 1;
    const viavel = (c: CategoriaAptidao) => [...contagem].every(([k, v]) => {
      const depois = k === c ? v - 1 : v;
      return depois <= (k === c ? Math.floor(restantes / 2) : Math.ceil(restantes / 2));
    });
    const candidatas = embaralhar(r, [...contagem].filter(([c, v]) => v > 0 && c !== ultimo).map(([c]) => c));
    const c = candidatas.find(viavel) ?? candidatas[0] ?? [...contagem].find(([, v]) => v > 0)![0];
    contagem.set(c, contagem.get(c)! - 1);
    out.push(c);
  }
  return out;
}

/** Dificuldade pela posição: primeiro terço 1, segundo 2, último 3 (crescente). */
const dificuldadeNa = (i: number, n: number): Dificuldade => (Math.min(3, 1 + Math.floor((3 * i) / n)) as Dificuldade);

/** Monta o simulado (determinístico pela semente): 12 ou 25 questões, categorias misturadas, dificuldade crescente. */
export function montarSimulado(tipo: TipoSimulado, seed: number): Simulado {
  const { questoes, duracao } = CONFIG_SIMULADO[tipo];
  const r = criarRng(seed, 13);
  const cats = ordemCategorias(questoes, r);
  const vistas = new Set<string>();
  const itens = cats.map((categoria, i) => {
    const dificuldade = dificuldadeNa(i, questoes);
    for (;;) {
      const it: ItemSimulado = { categoria, seed: inteiro(r, 1, SEMENTE_MAX), dificuldade };
      const a = assinatura(questaoDoItem(it));
      if (!vistas.has(a)) { vistas.add(a); return it; }
    }
  });
  return { tipo, seed, duracao, itens };
}

// ---------------------------------------------------------------- estado

export interface EstadoSimulado extends Simulado {
  v: 1;
  /** Instante (ms) em que o simulado começou; o tempo que sobra sai daqui, não de um contador. */
  inicio: number;
  atual: number;
  /** Instante (ms) em que a questão atual foi aberta. */
  entrouEm: number;
  respostas: (number | null)[];
  pulos: boolean[];
  /** Tempo gasto em cada questão, em ms (somado a cada visita). */
  tempos: number[];
  entregue: boolean;
  fim?: number;
  motivo?: 'tempo' | 'entrega';
  /** O resultado já foi gravado no progresso. */
  registrado?: boolean;
}

export function iniciarSimulado(tipo: TipoSimulado, seed: number, agora: number): EstadoSimulado {
  const s = montarSimulado(tipo, seed);
  const n = s.itens.length;
  return {
    v: 1, ...s, inicio: agora, atual: 0, entrouEm: agora,
    respostas: Array(n).fill(null), pulos: Array(n).fill(false), tempos: Array(n).fill(0), entregue: false,
  };
}

const limite = (e: EstadoSimulado) => e.inicio + e.duracao * 1000;

/** Segundos que faltam (inteiro, nunca negativo). */
export function tempoRestante(e: EstadoSimulado, agora: number): number {
  const ate = e.entregue && e.fim !== undefined ? e.fim : agora;
  return Math.max(0, Math.ceil((limite(e) - ate) / 1000));
}

/** Soma o tempo da questão atual até `ate` e abre a questão `proxima`. */
function sair(e: EstadoSimulado, ate: number, proxima: number): EstadoSimulado {
  const tempos = [...e.tempos];
  tempos[e.atual] += Math.max(0, ate - e.entrouEm);
  return { ...e, tempos, atual: proxima, entrouEm: ate };
}

export function entregar(e: EstadoSimulado, agora: number, motivo: 'tempo' | 'entrega' = 'entrega'): EstadoSimulado {
  if (e.entregue) return e;
  const fim = Math.min(agora, limite(e));
  return { ...sair(e, fim, e.atual), entregue: true, fim, motivo };
}

/** Se o tempo acabou, entrega sozinho. */
export function verificarTempo(e: EstadoSimulado, agora: number): EstadoSimulado {
  if (e.entregue || agora < limite(e)) return e;
  return entregar(e, agora, 'tempo');
}

/** Envolve uma ação: nada depois de entregue; tempo esgotado entrega em vez de agir. */
function acao(e: EstadoSimulado, agora: number, f: () => EstadoSimulado): EstadoSimulado {
  if (e.entregue) return e;
  const v = verificarTempo(e, agora);
  return v.entregue ? v : f();
}

/** Próxima questão sem resposta depois de `i` (dando a volta); sem nenhuma, fica em `i`. */
function proximaPendente(respostas: (number | null)[], i: number): number {
  const n = respostas.length;
  for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (respostas[j] === null) return j; }
  return i;
}

export function responder(e: EstadoSimulado, escolha: number, agora: number): EstadoSimulado {
  return acao(e, agora, () => {
    const respostas = [...e.respostas], pulos = [...e.pulos];
    respostas[e.atual] = escolha;
    pulos[e.atual] = false;
    const prox = e.atual + 1 < respostas.length && respostas[e.atual + 1] === null ? e.atual + 1 : proximaPendente(respostas, e.atual);
    return sair({ ...e, respostas, pulos }, agora, prox);
  });
}

export function pular(e: EstadoSimulado, agora: number): EstadoSimulado {
  return acao(e, agora, () => {
    const pulos = [...e.pulos];
    if (e.respostas[e.atual] === null) pulos[e.atual] = true;
    return sair({ ...e, pulos }, agora, (e.atual + 1) % e.itens.length);
  });
}

export function voltar(e: EstadoSimulado, agora: number): EstadoSimulado {
  return irPara(e, Math.max(0, e.atual - 1), agora);
}

export function irPara(e: EstadoSimulado, n: number, agora: number): EstadoSimulado {
  if (!Number.isInteger(n) || n < 0 || n >= e.itens.length) return e;
  return acao(e, agora, () => sair(e, agora, n));
}

/** Lê o estado salvo (JSON); qualquer coisa fora do formato vira null. */
export function lerEstado(json: string | null): EstadoSimulado | null {
  try {
    const e = JSON.parse(json ?? 'null') as EstadoSimulado | null;
    if (!e || typeof e !== 'object' || e.v !== 1) return null;
    if (e.tipo !== 10 && e.tipo !== 20) return null;
    const n = CONFIG_SIMULADO[e.tipo].questoes;
    const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
    if (!Array.isArray(e.itens) || e.itens.length !== n) return null;
    if (!e.itens.every((it) => CATEGORIAS.includes(it?.categoria) && num(it.seed) && [1, 2, 3].includes(it.dificuldade))) return null;
    if (![e.respostas, e.pulos, e.tempos].every((a) => Array.isArray(a) && a.length === n)) return null;
    if (!e.respostas.every((r) => r === null || (Number.isInteger(r) && r >= 0))) return null;
    if (!e.tempos.every(num) || !e.pulos.every((x) => typeof x === 'boolean')) return null;
    if (![e.inicio, e.entrouEm, e.duracao, e.seed].every(num) || !Number.isInteger(e.atual) || e.atual < 0 || e.atual >= n) return null;
    if (typeof e.entregue !== 'boolean') return null;
    return e;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- correção

export interface PlacarCategoria { total: number; acertos: number }
export interface Correcao {
  total: number; acertos: number; respondidas: number;
  /** De 0 a 1. */
  nota: number;
  porCategoria: Partial<Record<CategoriaAptidao, PlacarCategoria>>;
  /** Segundos por questão (tempo usado ÷ total de questões). */
  tempoMedio: number;
  /** Erradas e em branco (escolha null), na ordem do simulado. */
  erradas: { indice: number; questao: Questao; escolha: number | null }[];
}

export function corrigir(e: EstadoSimulado): Correcao {
  const porCategoria: Correcao['porCategoria'] = {};
  const erradas: Correcao['erradas'] = [];
  let acertos = 0;
  e.itens.forEach((it, i) => {
    const q = questaoDoItem(it);
    const escolha = e.respostas[i];
    const ok = escolha === q.resposta;
    const c = (porCategoria[it.categoria] ??= { total: 0, acertos: 0 });
    c.total++;
    if (ok) { c.acertos++; acertos++; } else erradas.push({ indice: i, questao: q, escolha });
  });
  const total = e.itens.length;
  const usado = e.tempos.reduce((a, b) => a + b, 0) / 1000;
  return {
    total, acertos, respondidas: e.respostas.filter((r) => r !== null).length,
    nota: acertos / total, porCategoria, tempoMedio: usado / total, erradas,
  };
}

// ---------------------------------------------------------------- eventos e revisão

/** Evento de uma resposta da Sala de Testes (simulado, treino ou revisão). */
export function eventoDaResposta(q: Questao, escolha: number, segundos: number, agora: Date, confianca?: Confianca): ProgressEvent {
  const ev: ProgressEvent = {
    at: agora.toISOString(), caseId: q.id, tipo: q.categoria, conceitos: [q.categoria], modo: 'aptidao',
    correto: escolha === q.resposta, dicas: 0, segundos: Math.round(segundos),
  };
  if (confianca !== undefined) ev.confianca = confianca;
  return ev;
}

/** Um evento por questão respondida (em branco não vira evento), 1 ms de diferença entre eles para manter a ordem. */
export function eventosDoSimulado(e: EstadoSimulado): ProgressEvent[] {
  const fim = e.fim ?? e.inicio;
  const out: ProgressEvent[] = [];
  e.itens.forEach((it, i) => {
    const escolha = e.respostas[i];
    if (escolha === null) return;
    out.push(eventoDaResposta(questaoDoItem(it), escolha, e.tempos[i] / 1000, new Date(fim + i)));
  });
  return out;
}

/**
 * Erro numa categoria: o item `apt:<categoria>` volta ao passo 0 (revisão amanhã); encerrado, reabre.
 * Item aberto é só reagendado, sem contar como revisão feita (não passa por recordReview, que gravaria revisadoEm):
 * fica o vencimento mais cedo, então uma revisão já vencida continua vencida. Sem mudança, o progresso volta igual
 * (registrar o mesmo simulado duas vezes não muda nada).
 */
export const agendarRevisaoApt = (p: Progress, c: CategoriaAptidao, agora: Date): Progress => agendarRevisaoDoItem(p, aptId(c), agora);

/**
 * O mesmo reagendamento para qualquer item da revisão espaçada (o Simulado de entrevista técnica usa para `tec:` e
 * para os casos): volta ao passo 0 com vencimento amanhã (ou o vencimento que já era mais cedo); encerrado, reabre.
 */
export function agendarRevisaoDoItem(p: Progress, id: string, agora: Date): Progress {
  const item = p.reviews[id];
  const amanha = addDays(localDay(agora), INTERVALOS[0]);
  if (item && !item.done) {
    const due = item.due < amanha ? item.due : amanha;
    if (item.step === 0 && item.due === due) return p;
    const visto = revisadoEm(item);
    const novo: ReviewItem = { ...item, step: 0, due, updatedAt: agora.toISOString() };
    if (visto !== undefined) novo.revisadoEm = visto;
    return { ...p, reviews: { ...p.reviews, [id]: novo } };
  }
  const novo: ReviewItem = { caseId: id, step: 0, due: amanha, updatedAt: agora.toISOString() };
  return { ...p, reviews: { ...p.reviews, [id]: novo } };
}

/** Grava o simulado entregue: os eventos e, para cada categoria com resposta errada, o item `apt:` na revisão. */
export function registrarSimulado(p: Progress, e: EstadoSimulado, agora: Date): Progress {
  const evs = eventosDoSimulado(e);
  let n = p;
  for (const ev of evs) n = recordEvent(n, ev);
  const comErro = new Set(evs.filter((ev) => !ev.correto).map((ev) => ev.tipo as CategoriaAptidao));
  for (const c of CATEGORIAS) if (comErro.has(c)) n = agendarRevisaoApt(n, c, agora);
  return n;
}

/** Ids `categoria:semente:dificuldade` já respondidos, de qualquer modo de evento. */
function idsVistos(p: Progress, c: CategoriaAptidao): { seed: number; dificuldade: Dificuldade }[] {
  const out: { seed: number; dificuldade: Dificuldade }[] = [];
  for (const ev of p.events) {
    const m = /^([a-z]+):(\d+):([123])$/.exec(ev.caseId);
    if (m && m[1] === c) out.push({ seed: Number(m[2]), dificuldade: Number(m[3]) as Dificuldade });
  }
  return out;
}

export const sementesVistas = (p: Progress, c: CategoriaAptidao): Set<number> => new Set(idsVistos(p, c).map((x) => x.seed));

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Quantas questões recentes da categoria entram na comparação de conteúdo visível em novaSemente. A semente é
 * conferida contra todo o histórico; o enunciado, só contra as RECENTES_POR_CONTEUDO últimas (gerar cada questão
 * de novo custa; com 5.000 eventos a escolha levava ~200 ms).
 */
export const RECENTES_POR_CONTEUDO = 200;

/** Impressão digital (assinatura) de cada questão já gerada, por id; a geração é determinística. */
const digitais = new Map<string, string>();
function digital(c: CategoriaAptidao, seed: number, d: Dificuldade): string {
  const id = `${c}:${seed}:${d}`;
  let a = digitais.get(id);
  if (a === undefined) {
    if (digitais.size >= 5000) digitais.clear();
    a = assinatura(gerarQuestao(c, seed, d));
    digitais.set(id, a);
  }
  return a;
}

/**
 * Semente nova para a categoria, que nunca foi respondida (nem gera um enunciado igual ao de uma das
 * RECENTES_POR_CONTEUDO questões mais recentes da categoria, de qualquer dificuldade).
 * Determinística por `base` e pelo histórico: a mesma tela, sem resposta nova, mostra a mesma questão.
 */
export function novaSemente(p: Progress, c: CategoriaAptidao, base: string, dificuldade: Dificuldade = 1): number {
  const vistos = idsVistos(p, c);
  const sementes = new Set(vistos.map((x) => x.seed));
  const textos = new Set(vistos.slice(-RECENTES_POR_CONTEUDO).map((x) => digital(c, x.seed, x.dificuldade)));
  let s = (hash(`${c}|${base}`) % SEMENTE_MAX) + 1;
  for (let k = 0; k < 10_000; k++) {
    if (!sementes.has(s) && !textos.has(digital(c, s, dificuldade))) return s;
    s = (s % SEMENTE_MAX) + 1 + (k % 7);
    if (s > SEMENTE_MAX) s = 1;
  }
  return s;
}

/** Dificuldade da revisão pelo passo do item: passo 0 → 1, passo 1 → 2, depois 3. */
const dificuldadeDaRevisao = (step: number): Dificuldade => (Math.min(3, step + 1) as Dificuldade);

/** Questão nova para uma revisão `apt:<categoria>` (null se o id não for desse tipo ou o item não existir). */
export function questaoDaRevisao(p: Progress, itemId: string): Questao | null {
  const c = categoriaDeAptId(itemId);
  const item = p.reviews[itemId];
  if (!c || !item) return null;
  const d = dificuldadeDaRevisao(item.step);
  return gerarQuestao(c, novaSemente(p, c, `${item.step}|${item.due}|${item.updatedAt}`, d), d);
}

/** Resposta de uma revisão `apt:`: avança (ou volta) o item como os outros e grava o evento aptidao. */
export function registrarRevisaoApt(
  p: Progress, itemId: string, q: Questao, escolha: number, segundos: number, agora: Date, confianca?: Confianca,
): Progress {
  return recordEvent(recordReview(p, itemId, escolha === q.resposta, agora), eventoDaResposta(q, escolha, segundos, agora, confianca));
}

// ---------------------------------------------------------------- ponto fraco e estatísticas

// Ponto fraco, estatísticas e item da Trilha ficam em ./trilha (sem geradores, para o pacote principal).
export {
  MIN_RESPOSTAS_PONTO_FRACO, acertoRecente, aptId, categoriaDeAptId, estatisticaSemanal, itemDaTrilha, pontoFraco,
  type AcertoCategoria, type ItemTrilha, type SemanaCategoria,
} from './trilha';

// ---------------------------------------------------------------- treino livre

/** sequencia > 0: acertos seguidos; < 0: erros seguidos. */
export interface EstadoTreino { dificuldade: Dificuldade; sequencia: number }
export const treinoInicial = (dificuldade: Dificuldade = 1): EstadoTreino => ({ dificuldade, sequencia: 0 });

/** Sobe a dificuldade depois de 2 acertos seguidos e desce depois de 2 erros (entre 1 e 3); a contagem recomeça. */
export function ajustarTreino(t: EstadoTreino, correto: boolean): EstadoTreino {
  const seq = correto ? Math.max(0, t.sequencia) + 1 : Math.min(0, t.sequencia) - 1;
  if (seq >= 2 && t.dificuldade < 3) return { dificuldade: (t.dificuldade + 1) as Dificuldade, sequencia: 0 };
  if (seq <= -2 && t.dificuldade > 1) return { dificuldade: (t.dificuldade - 1) as Dificuldade, sequencia: 0 };
  return { dificuldade: t.dificuldade, sequencia: seq };
}

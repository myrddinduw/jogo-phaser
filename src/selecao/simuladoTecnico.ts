/**
 * Simulado de entrevista técnica (Centro de Seleção, `#/selecao/entrevista-tecnica`): 30 minutos, opcional, o único
 * lugar com cronômetro fora do simulado de raciocínio (src/aptidao/simulado.ts, que este segue). Tudo puro: a tela
 * guarda o EstadoTecnico no sessionStorage e chama estas funções a cada ação, sempre com o instante (`agora`, em ms)
 * vindo de fora — o relógio é injetável, e os testes e o e2e não esperam 30 minutos.
 *
 * Composição (montarSimuladoTecnico, determinística pela semente):
 * - 2 questões de SQL: casos do D1–D3 já resolvidos (sem etapas), jogados na base B, ou casos da trilha expressa
 *   (x-NN). No celular (sem `.wasm`) viram escolhas: "prever a saída" ou lógica dos casos resolvidos (com as
 *   variantes; sem 2 resolvidos, entram os de prever a saída do D1 pelas variantes).
 * - 1 conceito de estatística: cartão técnico de estatística (`tec:`) ou questão de escolha de métricas (`apt:`).
 * - 1 case curto: a etapa "pedido" ou "estrutura" (escolha) de um case da Sala de Cases.
 * Nada repete o simulado anterior quando há alternativa.
 *
 * Tempo esgotado: o que ficou sem resposta conta como não respondido, não como erro. Pausar congela o relógio e
 * esconde o item; o relatório diz que houve pausa.
 */
import type { Case } from '../content/schema';
import { criarRng, embaralhar, inteiro, type Rng } from '../aptidao/comum';
import { agendarRevisaoDoItem, agendarRevisaoApt } from '../aptidao/simulado';
import type { Dificuldade } from '../aptidao/types';
import { recordEvent, tecId, type Progress, type ProgressEvent } from '../progress/model';
import {
  simuladosTecnicosRecentes, type ResultadoItemTecnico, type SimuladoTecnicoRegistro, type TipoItemTecnico,
} from './historicoTecnico';

export const DURACAO_TECNICO = 1800;

export type ItemTecnico =
  | { tipo: 'sql'; caseId: string }
  | { tipo: 'escolha'; caseId: string; variante: number }
  | { tipo: 'tec'; cartaoId: string }
  | { tipo: 'apt'; categoria: 'metricas'; seed: number; dificuldade: Dificuldade }
  | { tipo: 'case'; caseId: string; etapa: number; setor: string; tipoEtapa: 'pedido' | 'estrutura' };

export interface FontesTecnico {
  /** Casos jogáveis com SQL (vazio no celular). */
  sql: string[];
  /** Casos de escolha (prever a saída, lógica) e as variantes permitidas (0 = original). */
  escolhas: { caseId: string; variantes: number[] }[];
  cartoesEstatistica: string[];
  /** Cases da Sala de Cases e as etapas de escolha curtas (pedido, estrutura). */
  cases: { id: string; setor: string; etapas: { indice: number; tipo: 'pedido' | 'estrutura' }[] }[];
}

const DISTRITOS_SQL = [1, 2, 3];
const ehSqlSemEtapas = (c: Case) => (c.tipo === 'investigacao' || c.tipo === 'dados-sujos') && !c.etapas?.length;
const ehEscolha = (c: Case) => c.tipo === 'prever-saida' || c.tipo === 'logica';
const intervalo = (de: number, ate: number) => Array.from({ length: Math.max(0, ate - de + 1) }, (_, i) => de + i);

/** De onde vêm os itens (função pura sobre o progresso e o conteúdo). */
export function fontesDoSimulado(
  p: Progress, casos: Case[], expressa: Case[], cartoes: { id: string; area: string }[],
  selecao: { id: string; setor: string; etapas: readonly { tipo: string }[] }[], light: boolean,
): FontesTecnico {
  const resolvido = (id: string) => !!p.records[id]?.solved;
  const doD1aD3 = casos.filter((c) => DISTRITOS_SQL.includes(c.distrito));
  const sql = light ? [] : [
    ...doD1aD3.filter((c) => ehSqlSemEtapas(c) && resolvido(c.id)).map((c) => c.id),
    ...expressa.filter(ehSqlSemEtapas).map((c) => c.id),
  ];
  const escolhas = doD1aD3.filter((c) => ehEscolha(c) && resolvido(c.id))
    .map((c) => ({ caseId: c.id, variantes: intervalo(0, c.variantes.length) }));
  if (escolhas.length < 2) {
    for (const c of casos.filter((x) => x.distrito === 1 && x.tipo === 'prever-saida' && !resolvido(x.id))) {
      escolhas.push({ caseId: c.id, variantes: c.variantes.length ? intervalo(1, c.variantes.length) : [0] });
    }
  }
  return {
    sql,
    escolhas,
    cartoesEstatistica: cartoes.filter((c) => c.area === 'estatistica').map((c) => c.id),
    cases: selecao.map((c) => ({
      id: c.id, setor: c.setor,
      etapas: c.etapas.flatMap((e, indice) => (e.tipo === 'pedido' || e.tipo === 'estrutura' ? [{ indice, tipo: e.tipo as 'pedido' | 'estrutura' }] : [])),
    })).filter((c) => c.etapas.length > 0),
  };
}

/** Identidade do item para não repetir: o mesmo caso em SQL ou em escolha conta como o mesmo. */
export function chaveDoItem(it: ItemTecnico): string {
  switch (it.tipo) {
    case 'sql': case 'escolha': return `caso:${it.caseId}`;
    case 'tec': return tecId(it.cartaoId);
    case 'apt': return `apt:${it.categoria}:${it.seed}:${it.dificuldade}`;
    case 'case': return `case:${it.caseId}#${it.etapa + 1}`;
  }
}

/** Sorteia n itens distintos, primeiro entre os que não estão em `evitar`; se faltar, completa com os outros. */
function sortear<T>(r: Rng, lista: T[], n: number, chave: (x: T) => string, evitar: Set<string>): T[] {
  const novos = embaralhar(r, lista.filter((x) => !evitar.has(chave(x))));
  const velhos = embaralhar(r, lista.filter((x) => evitar.has(chave(x))));
  return [...novos, ...velhos].slice(0, n);
}

const SEMENTE_MAX = 999_999;

/** Os 4 itens (2 SQL, estatística, case), determinísticos pela semente; `anterior` = chaves do último simulado. */
export function montarSimuladoTecnico(seed: number, f: FontesTecnico, anterior: string[] = []): ItemTecnico[] {
  const r = criarRng(seed, 15);
  const evitar = new Set(anterior);
  const sqlItens: ItemTecnico[] = f.sql.map((caseId) => ({ tipo: 'sql', caseId }));
  const escolhaItens: ItemTecnico[] = f.escolhas.map((e) => ({ tipo: 'escolha', caseId: e.caseId, variante: e.variantes[0] }));
  let duas = sortear(r, sqlItens, 2, chaveDoItem, evitar);
  if (duas.length < 2) duas = [...duas, ...sortear(r, escolhaItens, 2 - duas.length, chaveDoItem, evitar)];
  // Variante sorteada depois da escolha do caso (o sorteio dos casos não depende de quantas variantes há).
  duas = duas.map((it) => {
    if (it.tipo !== 'escolha') return it;
    const vs = f.escolhas.find((e) => e.caseId === it.caseId)!.variantes;
    return { ...it, variante: vs[inteiro(r, 0, vs.length - 1)] };
  });

  const cartoes: ItemTecnico[] = f.cartoesEstatistica.map((cartaoId) => ({ tipo: 'tec', cartaoId }));
  const querCartao = r() < 0.5;
  const cartao = sortear(r, cartoes, 1, chaveDoItem, evitar)[0];
  const estatistica: ItemTecnico = querCartao && cartao
    ? cartao
    : { tipo: 'apt', categoria: 'metricas', seed: inteiro(r, 1, SEMENTE_MAX), dificuldade: inteiro(r, 1, 3) as Dificuldade };

  const etapas: ItemTecnico[] = f.cases.flatMap((c) => c.etapas.map((e) => ({
    tipo: 'case' as const, caseId: c.id, etapa: e.indice, setor: c.setor, tipoEtapa: e.tipo,
  })));
  const caseCurto = sortear(r, etapas, 1, chaveDoItem, evitar);
  return [...duas, estatistica, ...caseCurto];
}

/** Chaves dos itens do último simulado entregue (para o próximo não repetir). */
export const ultimoSimuladoTecnico = (p: Progress): string[] =>
  simuladosTecnicosRecentes(p.simuladosTecnicos)[0]?.itens.map((i) => i.chave) ?? [];

// ---------------------------------------------------------------- estado

/** tentativas 0 = sem resposta. `correto` é decidido pela tela (que tem o conteúdo) no momento da resposta. */
export interface RespostaTecnica { escolha?: number; correto?: boolean; tentativas: number }

export interface EstadoTecnico {
  v: 1;
  seed: number;
  duracao: number;
  light: boolean;
  itens: ItemTecnico[];
  inicio: number;
  atual: number;
  entrouEm: number;
  respostas: RespostaTecnica[];
  /** ms em cada item, somados a cada visita (o tempo pausado não conta). */
  tempos: number[];
  /** Instante da pausa em curso. */
  pausadoEm?: number;
  pausas: number;
  /** Total de ms pausados (pausas já encerradas). */
  pausadoMs: number;
  entregue: boolean;
  fim?: number;
  motivo?: 'tempo' | 'entrega';
  registrado?: boolean;
}

export function iniciarTecnico(seed: number, f: FontesTecnico, anterior: string[], agora: number, light: boolean): EstadoTecnico {
  const itens = montarSimuladoTecnico(seed, f, anterior);
  return {
    v: 1, seed, duracao: DURACAO_TECNICO, light, itens, inicio: agora, atual: 0, entrouEm: agora,
    respostas: itens.map(() => ({ tentativas: 0 })), tempos: itens.map(() => 0), pausas: 0, pausadoMs: 0, entregue: false,
  };
}

/** ms de prova corridos até `agora` (sem as pausas). */
function usado(e: EstadoTecnico, agora: number): number {
  const ate = e.entregue && e.fim !== undefined ? e.fim : agora;
  const pausaAtual = e.pausadoEm !== undefined ? Math.max(0, ate - e.pausadoEm) : 0;
  return Math.max(0, ate - e.inicio - e.pausadoMs - pausaAtual);
}

/** Segundos que faltam (inteiro, nunca negativo). */
export const tempoRestanteTecnico = (e: EstadoTecnico, agora: number): number =>
  Math.max(0, Math.ceil((e.duracao * 1000 - usado(e, agora)) / 1000));

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O tempo restante em texto (para leitores de tela e para quem prefere ler a ver o relógio). */
export function textoDoTempo(s: number): string {
  if (s <= 0) return 'Tempo esgotado';
  const m = Math.floor(s / 60), r = s % 60;
  const partes = [m > 0 ? plural(m, 'minuto', 'minutos') : '', r > 0 ? plural(r, 'segundo', 'segundos') : ''].filter(Boolean);
  return `${s === 1 || (m === 1 && r === 0) || (m === 0 && r === 1) ? 'Falta' : 'Faltam'} ${partes.join(' e ')}`;
}

/** Aviso falado (região viva) só nas marcas: a cada 5 minutos (menos no começo) e no último minuto. */
export function avisoDeTempo(s: number): string | null {
  if (s >= DURACAO_TECNICO || s <= 0) return null;
  if (s === 60 || (s % 300 === 0)) return textoDoTempo(s);
  return null;
}

const limiteAlcancado = (e: EstadoTecnico, agora: number) => usado(e, agora) >= e.duracao * 1000;

/** Soma o tempo do item atual até `ate` e abre o item `proximo`. */
function sair(e: EstadoTecnico, ate: number, proximo: number): EstadoTecnico {
  const tempos = [...e.tempos];
  tempos[e.atual] += Math.max(0, ate - e.entrouEm);
  return { ...e, tempos, atual: proximo, entrouEm: ate };
}

export function entregarTecnico(e: EstadoTecnico, agora: number, motivo: 'tempo' | 'entrega' = 'entrega'): EstadoTecnico {
  if (e.entregue) return e;
  if (e.pausadoEm !== undefined) {
    // Pausado: o tempo parado não conta (nem no item, que já foi somado ao pausar).
    const pausadoMs = e.pausadoMs + Math.max(0, agora - e.pausadoEm);
    const { pausadoEm: _, ...resto } = e;
    return { ...resto, pausadoMs, entregue: true, fim: agora, motivo };
  }
  // O fim nunca passa do limite (quem volta à aba depois de 40 minutos entrega com 30).
  const fim = Math.min(agora, e.inicio + e.pausadoMs + e.duracao * 1000);
  return { ...sair(e, fim, e.atual), entregue: true, fim, motivo };
}

/** Tempo acabou: entrega sozinho. Pausado, o relógio está parado. */
export function verificarTempoTecnico(e: EstadoTecnico, agora: number): EstadoTecnico {
  if (e.entregue || e.pausadoEm !== undefined || !limiteAlcancado(e, agora)) return e;
  return entregarTecnico(e, agora, 'tempo');
}

/** Nada depois de entregue nem durante a pausa; tempo esgotado entrega em vez de agir. */
function acao(e: EstadoTecnico, agora: number, f: () => EstadoTecnico): EstadoTecnico {
  if (e.entregue || e.pausadoEm !== undefined) return e;
  const v = verificarTempoTecnico(e, agora);
  return v.entregue ? v : f();
}

export function pausarTecnico(e: EstadoTecnico, agora: number): EstadoTecnico {
  return acao(e, agora, () => ({ ...sair(e, agora, e.atual), pausadoEm: agora, pausas: e.pausas + 1 }));
}

export function retomarTecnico(e: EstadoTecnico, agora: number): EstadoTecnico {
  if (e.entregue || e.pausadoEm === undefined) return e;
  const { pausadoEm, ...resto } = e;
  return { ...resto, pausadoMs: e.pausadoMs + Math.max(0, agora - pausadoEm), entrouEm: agora };
}

export function irParaItem(e: EstadoTecnico, i: number, agora: number): EstadoTecnico {
  if (!Number.isInteger(i) || i < 0 || i >= e.itens.length || i === e.atual) return e;
  return acao(e, agora, () => sair(e, agora, i));
}

function comResposta(e: EstadoTecnico, r: RespostaTecnica): EstadoTecnico {
  const respostas = [...e.respostas];
  respostas[e.atual] = r;
  return { ...e, respostas };
}

/** Escolha (prever a saída, métricas, case): pode ser trocada até entregar. */
export function responderEscolha(e: EstadoTecnico, escolha: number, correto: boolean, agora: number): EstadoTecnico {
  return acao(e, agora, () => comResposta(e, { escolha, correto, tentativas: e.respostas[e.atual].tentativas + 1 }));
}

/** Entrega de SQL: cada entrega conta; depois do acerto, o item fica certo. */
export function entregaSql(e: EstadoTecnico, correto: boolean, agora: number): EstadoTecnico {
  const r = e.respostas[e.atual];
  if (r.correto === true) return e;
  return acao(e, agora, () => comResposta(e, { correto, tentativas: r.tentativas + 1 }));
}

/** Cartão técnico: "Eu sabia" / "Não sabia". */
export function autoavaliar(e: EstadoTecnico, sabia: boolean, agora: number): EstadoTecnico {
  return acao(e, agora, () => comResposta(e, { correto: sabia, tentativas: e.respostas[e.atual].tentativas + 1 }));
}

export const resultadoDoItem = (r: RespostaTecnica): ResultadoItemTecnico =>
  r.tentativas === 0 ? 'sem-resposta' : r.correto ? 'certo' : 'errado';

/** Lê o estado salvo (JSON); qualquer coisa fora do formato vira null. */
export function lerEstadoTecnico(json: string | null): EstadoTecnico | null {
  try {
    const e = JSON.parse(json ?? 'null') as EstadoTecnico | null;
    if (!e || typeof e !== 'object' || e.v !== 1 || !Array.isArray(e.itens) || e.itens.length === 0) return null;
    const n = e.itens.length;
    const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
    const texto = (x: unknown) => typeof x === 'string' && x.length > 0;
    const itemOk = (it: ItemTecnico) => {
      switch (it?.tipo) {
        case 'sql': return texto(it.caseId);
        case 'escolha': return texto(it.caseId) && Number.isInteger(it.variante) && it.variante >= 0;
        case 'tec': return texto(it.cartaoId);
        case 'apt': return it.categoria === 'metricas' && num(it.seed) && [1, 2, 3].includes(it.dificuldade);
        case 'case': return texto(it.caseId) && Number.isInteger(it.etapa) && texto(it.setor) && ['pedido', 'estrutura'].includes(it.tipoEtapa);
        default: return false;
      }
    };
    if (!e.itens.every(itemOk)) return null;
    if (!Array.isArray(e.respostas) || e.respostas.length !== n || !Array.isArray(e.tempos) || e.tempos.length !== n) return null;
    if (!e.respostas.every((r) => r && Number.isInteger(r.tentativas) && r.tentativas >= 0
      && (r.correto === undefined || typeof r.correto === 'boolean') && (r.escolha === undefined || Number.isInteger(r.escolha)))) return null;
    if (!e.tempos.every(num)) return null;
    if (![e.seed, e.duracao, e.inicio, e.entrouEm, e.pausas, e.pausadoMs].every(num)) return null;
    if (!Number.isInteger(e.atual) || e.atual < 0 || e.atual >= n) return null;
    if (typeof e.entregue !== 'boolean' || typeof e.light !== 'boolean') return null;
    if (e.pausadoEm !== undefined && !num(e.pausadoEm)) return null;
    return e;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- relatório

export interface LinhaRelatorio { indice: number; item: ItemTecnico; resultado: ResultadoItemTecnico; segundos: number }
export interface RelatorioTecnico {
  total: number; acertos: number; erros: number; semResposta: number;
  /** Segundos de prova usados (sem as pausas). */
  tempoUsado: number;
  motivo: 'tempo' | 'entrega';
  houvePausa: boolean; pausas: number;
  itens: LinhaRelatorio[];
  /** Errados e não respondidos, na ordem do simulado. */
  revisar: LinhaRelatorio[];
}

export function relatorioTecnico(e: EstadoTecnico): RelatorioTecnico {
  const itens = e.itens.map((item, indice) => ({
    indice, item, resultado: resultadoDoItem(e.respostas[indice]), segundos: Math.round(e.tempos[indice] / 1000),
  }));
  const conta = (r: ResultadoItemTecnico) => itens.filter((i) => i.resultado === r).length;
  return {
    total: itens.length, acertos: conta('certo'), erros: conta('errado'), semResposta: conta('sem-resposta'),
    tempoUsado: Math.round(usado(e, e.fim ?? e.inicio) / 1000), motivo: e.motivo ?? 'entrega',
    houvePausa: e.pausas > 0, pausas: e.pausas, itens, revisar: itens.filter((i) => i.resultado !== 'certo'),
  };
}

// ---------------------------------------------------------------- progresso

const ehCasoDaRevisao = (id: string) => /^d\d+-\d{2}$/.test(id);

/** Evento de um item respondido, no modo em que o tipo já é gravado hoje. */
function eventoDoItem(it: ItemTecnico, r: RespostaTecnica, segundos: number, at: string): ProgressEvent {
  const base = { at, correto: !!r.correto, dicas: 0, segundos };
  switch (it.tipo) {
    case 'apt': return { ...base, caseId: `${it.categoria}:${it.seed}:${it.dificuldade}`, tipo: it.categoria, conceitos: [it.categoria], modo: 'aptidao' };
    case 'tec': return { ...base, caseId: tecId(it.cartaoId), tipo: 'cartao-tecnico', conceitos: [], modo: 'entrevista' };
    case 'case': return { ...base, caseId: `${it.caseId}#${it.etapa + 1}`, tipo: it.tipoEtapa, conceitos: [it.setor], modo: 'case' };
    // Caso do D1–D3 ou da trilha expressa: modo 'entrevista' (fora da Sessão de hoje e do domínio, que contam 'caso' e 'revisao').
    case 'sql': case 'escolha': return { ...base, caseId: it.caseId, tipo: it.tipo === 'sql' ? 'sql' : 'prever-saida', conceitos: [], modo: 'entrevista' };
  }
}

/**
 * Grava o simulado entregue: o registro no histórico, um evento por item respondido (1 ms entre eles) e, para cada
 * item errado (não os sem resposta), a revisão do jeito de cada tipo: `apt:` e `tec:` voltam amanhã; caso do D1–D3
 * resolvido volta amanhã (encerrado reabre); trilha expressa e Sala de Cases ficam fora da revisão espaçada, como hoje.
 * Registrar duas vezes não muda nada.
 */
export function registrarSimuladoTecnico(p: Progress, e: EstadoTecnico, agora: Date): Progress {
  const id = `st-${e.inicio}-${e.seed}`;
  if (!e.entregue || p.simuladosTecnicos?.[id]) return p;
  const fim = e.fim ?? agora.getTime();
  const rel = relatorioTecnico(e);
  let n = p;
  rel.itens.forEach((l) => {
    if (l.resultado === 'sem-resposta') return;
    n = recordEvent(n, eventoDoItem(l.item, e.respostas[l.indice], l.segundos, new Date(fim + l.indice).toISOString()));
  });
  for (const l of rel.itens) {
    if (l.resultado !== 'errado') continue;
    const it = l.item;
    if (it.tipo === 'apt') n = agendarRevisaoApt(n, it.categoria, agora);
    else if (it.tipo === 'tec') n = agendarRevisaoDoItem(n, tecId(it.cartaoId), agora);
    else if ((it.tipo === 'sql' || it.tipo === 'escolha') && ehCasoDaRevisao(it.caseId) && (n.reviews[it.caseId] || n.records[it.caseId]?.solved)) {
      n = agendarRevisaoDoItem(n, it.caseId, agora);
    }
  }
  const tipo = (t: ItemTecnico['tipo']): TipoItemTecnico => t;
  const registro: SimuladoTecnicoRegistro = {
    id, seed: e.seed, inicio: new Date(e.inicio).toISOString(), fim: new Date(fim).toISOString(), updatedAt: new Date(fim).toISOString(),
    motivo: rel.motivo, pausas: e.pausas, leve: e.light,
    itens: rel.itens.map((l) => ({ chave: chaveDoItem(l.item), tipo: tipo(l.item.tipo), resultado: l.resultado, segundos: l.segundos })),
  };
  return { ...n, simuladosTecnicos: { ...n.simuladosTecnicos, [id]: registro } };
}

// ---------------------------------------------------------------- textos do relatório

export function rotuloDoTipo(it: ItemTecnico): string {
  switch (it.tipo) {
    case 'sql': return 'SQL';
    case 'escolha': return 'SQL (escolha)';
    case 'tec': return 'Estatística (cartão técnico)';
    case 'apt': return 'Estatística (métricas)';
    case 'case': return `Case curto (${it.tipoEtapa})`;
  }
}

/**
 * Para onde ir com um item errado ou sem resposta, e se ele volta na revisão espaçada (só os errados voltam, e só os
 * tipos que já entram nela; `casoResolvido` = falso para um caso do D1 ainda não resolvido, que não tem revisão).
 */
export function ondeRevisar(it: ItemTecnico, resultado: ResultadoItemTecnico, casoResolvido = true): { href: string; texto: string } {
  const errado = resultado === 'errado';
  switch (it.tipo) {
    case 'sql': case 'escolha': {
      const href = `#/caso/${it.caseId}`;
      if (!ehCasoDaRevisao(it.caseId)) return { href, texto: 'A trilha expressa não entra na revisão: refaça o caso quando puder.' };
      if (!errado || !casoResolvido) return { href, texto: `${errado ? 'Você errou' : 'Ficou sem resposta'}: refaça o caso quando puder.` };
      return { href, texto: it.tipo === 'sql' ? 'Volta na sua Revisão amanhã, na base B.' : 'Volta na sua Revisão amanhã.' };
    }
    case 'tec': return { href: '#/selecao/entrevista', texto: errado ? 'O cartão volta na sua Revisão amanhã.' : 'Ficou sem resposta: estude o cartão na Sala de Entrevista.' };
    case 'apt': return { href: '#/selecao/treino/metricas', texto: errado ? 'Métricas de modelo volta na sua Revisão amanhã, com uma questão nova.' : 'Ficou sem resposta: treine Métricas de modelo na Sala de Testes.' };
    case 'case': return { href: `#/selecao/case/${it.caseId}`, texto: 'Refaça o case na Sala de Cases (os cases não entram na revisão).' };
  }
}

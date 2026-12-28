/**
 * Modo "Seleção" da Sessão de hoje: um plano opcional de 14 dias de treino para processos seletivos. Cada dia do
 * plano mistura, intercalados, 1 questão da Sala de Testes (`apt:<categoria>`), 1 cartão técnico (`tec:<id>`), 1 caso
 * de SQL do D1–D3 já resolvido em revisão (o id do caso, revisado em variante/base B) e 1 pergunta de entrevista para
 * responder com uma história STAR (`star:<pergunta>`).
 *
 * O que fica no progresso (`planoSelecao`) é só: quando foi ligado, os itens sorteados em cada dia do plano (o dia
 * sorteado não muda mais) e as datas de pausa e de retomada. "Dia N de 14" conta os dias em que a Sessão de hoje foi
 * aberta com o plano ligado: dia sem abrir ou com o plano pausado não conta, então pausar não perde nada.
 * Mescla (dois aparelhos, nuvem, importação): união dos dias, `ligadoEm` mais antigo, pausa e retomada pela data
 * mais nova de cada uma. Nada regride.
 */
import { isMobileFriendly, type Case } from '../content/schema';
import { CATEGORIAS } from '../aptidao/categorias';
import { categoriaDeAptId } from '../aptidao/trilha';
import { routeToHash } from '../app/router';
import { ehListaDeTextos, localDay, revisadoEm, tipoDoItemDeRevisao, type Progress, type ProgressEvent, type ReviewItem } from './model';

export const DIAS_DO_PLANO = 14;
/** Distritos de onde saem os casos de SQL do plano. */
export const DISTRITOS_DO_PLANO = [1, 2, 3];
/** Revisões de caso vencidas (fora do plano) que entram antes dos itens do dia. */
export const MAX_REVISOES_COM_PLANO = 2;

export interface PlanoSelecao {
  /** Instante em que o plano foi ligado pela primeira vez. */
  ligadoEm: string;
  /** Dia local → ids sorteados para esse dia do plano, na ordem da tela. */
  dias: Record<string, string[]>;
  pausadoEm?: string;
  retomadoEm?: string;
}

export type CategoriaPlano = 'apt' | 'tec' | 'sql' | 'star';
export const CATEGORIAS_PLANO: CategoriaPlano[] = ['apt', 'tec', 'sql', 'star'];
export const ROTULOS_PLANO: Record<CategoriaPlano, string> = {
  apt: 'Sala de Testes', tec: 'Cartões técnicos', sql: 'SQL (casos do D1 ao D3)', star: 'Entrevista (STAR)',
};

/** O que existe para sortear (lido da Sala de Entrevista sob demanda): ids dos cartões técnicos e das perguntas. */
export interface CatalogoPlano { tec: string[]; perguntas: string[] }

export function categoriaDoItemPlano(id: string): CategoriaPlano {
  if (id.startsWith('apt:')) return 'apt';
  if (id.startsWith('tec:')) return 'tec';
  if (id.startsWith('star:')) return 'star';
  return 'sql';
}

// ---------------------------------------------------------------- estado

const pausado = (pl: PlanoSelecao): boolean => !!pl.pausadoEm && (!pl.retomadoEm || pl.pausadoEm > pl.retomadoEm);
/** Os dias do plano, em ordem; só os 14 primeiros contam (a mescla pode juntar mais). */
const diasDoPlano = (pl: PlanoSelecao): string[] => Object.keys(pl.dias).sort().slice(0, DIAS_DO_PLANO);

export type SituacaoPlano = 'desligado' | 'ativo' | 'pausado' | 'concluido';
export interface EstadoPlano {
  situacao: SituacaoPlano;
  /** Dia do plano: o de hoje (ativo) ou o último feito (pausado, concluído). 0 se ainda nenhum. */
  dia: number;
  /** Hoje já tem itens sorteados. */
  registrado: boolean;
  itens?: string[];
}

export function estadoDoPlano(p: Progress, hoje: string): EstadoPlano {
  const pl = p.planoSelecao;
  if (!pl) return { situacao: 'desligado', dia: 0, registrado: false };
  const dias = diasDoPlano(pl);
  const i = dias.indexOf(hoje);
  if (pausado(pl)) return { situacao: 'pausado', dia: dias.filter((x) => x <= hoje).length, registrado: i >= 0 };
  if (i >= 0) return { situacao: 'ativo', dia: i + 1, registrado: true, itens: [...pl.dias[hoje]] };
  if (dias.length >= DIAS_DO_PLANO) return { situacao: 'concluido', dia: DIAS_DO_PLANO, registrado: false };
  return { situacao: 'ativo', dia: dias.length + 1, registrado: false };
}

/** Liga o plano; se já existe (pausado), retoma sem recomeçar. */
export function ligarPlano(p: Progress, agora: Date): Progress {
  if (p.planoSelecao) return retomarPlano(p, agora);
  return { ...p, planoSelecao: { ligadoEm: agora.toISOString(), dias: {} } };
}
export function pausarPlano(p: Progress, agora: Date): Progress {
  const pl = p.planoSelecao;
  if (!pl || pausado(pl)) return p;
  return { ...p, planoSelecao: { ...pl, pausadoEm: agora.toISOString() } };
}
export function retomarPlano(p: Progress, agora: Date): Progress {
  const pl = p.planoSelecao;
  if (!pl || !pausado(pl)) return p;
  return { ...p, planoSelecao: { ...pl, retomadoEm: agora.toISOString() } };
}

/** Grava os itens sorteados de hoje. Não faz nada se o dia já foi registrado, o plano está pausado ou terminou. */
export function registrarDiaDoPlano(p: Progress, hoje: string, itens: string[]): Progress {
  const e = estadoDoPlano(p, hoje);
  if (e.situacao !== 'ativo' || e.registrado || itens.length === 0) return p;
  const pl = p.planoSelecao!;
  return { ...p, planoSelecao: { ...pl, dias: { ...pl.dias, [hoje]: [...itens] } } };
}

// ---------------------------------------------------------------- sorteio

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
const vencida = (r: ReviewItem | undefined, hoje: string): boolean => !!r && !r.done && r.due <= hoje;
interface Pool { vencidos: string[]; outros: string[] }

/** Itens possíveis de cada categoria: os de revisão vencida (mais antiga primeiro) e os demais. */
function pools(p: Progress, hoje: string, light: boolean, cases: Case[], cat: CatalogoPlano): Record<CategoriaPlano, Pool> {
  const porVencimento = (ids: string[]) => ids.filter((id) => vencida(p.reviews[id], hoje))
    .sort((a, b) => p.reviews[a].due.localeCompare(p.reviews[b].due) || a.localeCompare(b));
  const apt = CATEGORIAS.map((c) => `apt:${c}`);
  const tecIds = cat.tec.map((t) => `tec:${t}`);
  const tecVencidos = porVencimento(tecIds);
  // Cartão técnico disponível: vencido ou nunca visto (estudar antes da data não adianta a revisão).
  const tecNovos = tecIds.filter((id) => !p.reviews[id]);
  const resolvidos = cases.filter((c) => DISTRITOS_DO_PLANO.includes(c.distrito) && p.records[c.id]?.solved && p.reviews[c.id] && !p.reviews[c.id].done);
  // No celular, só os que rodam nele; sem nenhum, o caso fica 📌 para o computador.
  const noCelular = resolvidos.filter(isMobileFriendly);
  const sql = (light && noCelular.length ? noCelular : resolvidos).map((c) => c.id);
  const sqlVencidos = porVencimento(sql);
  const aptVencidos = porVencimento(apt);
  return {
    apt: { vencidos: aptVencidos, outros: apt.filter((x) => !aptVencidos.includes(x)) },
    tec: { vencidos: tecVencidos, outros: tecNovos },
    sql: { vencidos: sqlVencidos, outros: sql.filter((x) => !sqlVencidos.includes(x)) },
    star: { vencidos: [], outros: cat.perguntas.map((q) => `star:${q}`) },
  };
}

/**
 * Os itens de hoje (função pura do progresso, do dia e do que existe). Em cada categoria: a revisão vencida mais
 * antiga; senão um item sorteado pelo dia. Nenhum item dos 2 dias anteriores do plano volta (nada repete em 3 dias
 * seguidos). Categoria sem item disponível (sem cartão técnico, sem caso resolvido do D1–D3) cai para outra: Sala de
 * Testes, depois Entrevista. A ordem das categorias gira a cada dia (intercalado), com as revisões vencidas na frente.
 */
export function sortearDiaDoPlano(p: Progress, hoje: string, light: boolean, cases: Case[], catalogo: CatalogoPlano): string[] {
  const pl = p.planoSelecao;
  const anteriores = pl ? Object.keys(pl.dias).filter((x) => x < hoje).sort().slice(-2) : [];
  const recentes = new Set(anteriores.flatMap((x) => pl!.dias[x]));
  const n = pl ? diasDoPlano(pl).filter((x) => x < hoje).length : 0;
  const todos = pools(p, hoje, light, cases, catalogo);
  const escolhidos: { id: string; vencido: boolean }[] = [];
  const usado = (id: string) => recentes.has(id) || escolhidos.some((e) => e.id === id);
  const tirar = (c: CategoriaPlano, k: number): boolean => {
    const venc = todos[c].vencidos.find((id) => !usado(id));
    if (venc) { escolhidos.push({ id: venc, vencido: true }); return true; }
    const livres = todos[c].outros.filter((id) => !usado(id));
    if (!livres.length) return false;
    escolhidos.push({ id: livres[hash(`${hoje}|${c}|${k}`) % livres.length], vencido: false });
    return true;
  };
  const ordem = CATEGORIAS_PLANO.map((_, i) => CATEGORIAS_PLANO[(i + n) % CATEGORIAS_PLANO.length]);
  for (const c of ordem) {
    if (tirar(c, 0)) continue;
    for (const [k, outra] of (['apt', 'star'] as const).entries()) if (outra !== c && tirar(outra, k + 1)) break;
  }
  return [...escolhidos.filter((e) => e.vencido), ...escolhidos.filter((e) => !e.vencido)].map((e) => e.id);
}

// ---------------------------------------------------------------- itens na tela

const dayOf = (iso: string | undefined) => (iso ? localDay(new Date(iso)) : undefined);
const doDia = (p: Progress, dia: string, ok: (e: ProgressEvent) => boolean) => p.events.filter((e) => dayOf(e.at) === dia && ok(e));

/** Respostas de um item do plano num dia (para "feito" e para o resumo). */
function respostasDoItem(p: Progress, dia: string, id: string): ProgressEvent[] {
  switch (categoriaDoItemPlano(id)) {
    case 'apt': return doDia(p, dia, (e) => e.modo === 'aptidao' && e.tipo === id.slice(4));
    case 'tec': return doDia(p, dia, (e) => e.modo === 'entrevista' && e.caseId === id);
    case 'star': return doDia(p, dia, (e) => e.modo === 'entrevista' && e.caseId === id.slice(5));
    case 'sql': return doDia(p, dia, (e) => (e.modo === 'revisao' || e.modo === 'caso') && e.caseId === id);
  }
}

export interface ItemPlano {
  id: string; categoria: CategoriaPlano; href: string; done: boolean; correct: boolean | null;
  /** Caso de SQL aberto no celular: fica 📌 para o computador (não conta como pendente). */
  paraComputador: boolean;
  /** É uma revisão vencida (a data dela chegou). */
  revisao: boolean;
}

export function itemDoPlano(p: Progress, hoje: string, id: string, light: boolean, cases: Case[]): ItemPlano {
  const categoria = categoriaDoItemPlano(id);
  const revisao = vencida(p.reviews[id], hoje);
  const es = respostasDoItem(p, hoje, id);
  let done = es.length > 0;
  let correct: boolean | null = done ? es[0].correto : null;
  let href: string;
  let paraComputador = false;
  if (categoria === 'apt') {
    const c = categoriaDeAptId(id);
    href = revisao || !c ? routeToHash({ name: 'revisao', item: id }) : `#/selecao/treino/${c}/selecao`;
  } else if (categoria === 'star') {
    href = `#/selecao/entrevista/treinar/${encodeURIComponent(id.slice(5))}`;
  } else {
    href = routeToHash({ name: 'revisao', item: id });
    if (categoria === 'sql') {
      const c = cases.find((x) => x.id === id);
      paraComputador = light && !!c && !isMobileFriendly(c);
      const r = p.reviews[id];
      if (!done && r && dayOf(revisadoEm(r)) === hoje) { done = true; correct = !!r.done || r.step > 0; }
    }
  }
  return { id, categoria, href, done, correct, paraComputador, revisao };
}

/**
 * Fila da Revisão aberta por um item do plano (`#/revisao/<item>`): o item vem primeiro mesmo antes de vencer, se for
 * um caso do D1–D3 já resolvido com revisão em andamento (revisão antecipada, em variante; no celular só se roda nele)
 * ou um cartão técnico ainda não visto ou em revisão. Os outros itens continuam como estavam.
 */
export function filaComAntecipada(fila: string[], item: string | undefined, p: Progress, light: boolean, cases: Case[]): string[] {
  if (!item || fila.includes(item)) return fila;
  const tipo = tipoDoItemDeRevisao(item);
  const r = p.reviews[item];
  let entra = false;
  if (tipo === 'tec') entra = !r || !r.done;
  else if (tipo === 'caso') {
    const c = cases.find((x) => x.id === item);
    entra = !!c && DISTRITOS_DO_PLANO.includes(c.distrito) && !!p.records[item]?.solved && !!r && !r.done && (!light || isMobileFriendly(c));
  }
  return entra ? [item, ...fila] : fila;
}

// ---------------------------------------------------------------- resumo dos 14 dias

export interface EvolucaoCategoria { categoria: CategoriaPlano; antes: number; depois: number }
export interface ResumoPlano {
  dias: number; feitos: number; total: number;
  /** Categorias com acerto maior na segunda metade do plano que na primeira (as duas com respostas). */
  melhorou: EvolucaoCategoria[];
  piorou: EvolucaoCategoria[];
  /** Itens cuja última resposta no plano foi errada (até 6), para revisar. */
  revisar: string[];
}

/** Resumo do plano: dias feitos, itens feitos, o que melhorou (1ª metade × 2ª) e o que revisar. */
export function resumoDoPlano(p: Progress): ResumoPlano {
  const pl = p.planoSelecao;
  const dias = pl ? diasDoPlano(pl) : [];
  const metade = Math.ceil(DIAS_DO_PLANO / 2);
  const acc = new Map<string, { r: number; a: number }>();
  const ultima = new Map<string, boolean>();
  let feitos = 0, total = 0;
  dias.forEach((dia, i) => {
    for (const id of pl!.dias[dia]) {
      total++;
      const es = respostasDoItem(p, dia, id);
      if (es.length) feitos++;
      const k = `${categoriaDoItemPlano(id)}|${i < metade ? 0 : 1}`;
      const v = acc.get(k) ?? { r: 0, a: 0 };
      for (const e of es) { v.r++; if (e.correto) v.a++; }
      acc.set(k, v);
      if (es.length) ultima.set(id, es[es.length - 1].correto);
    }
  });
  const taxa = (c: CategoriaPlano, m: 0 | 1) => { const v = acc.get(`${c}|${m}`); return v && v.r ? v.a / v.r : null; };
  const evol = CATEGORIAS_PLANO.map((categoria) => ({ categoria, antes: taxa(categoria, 0), depois: taxa(categoria, 1) }))
    .filter((x): x is EvolucaoCategoria => x.antes !== null && x.depois !== null);
  return {
    dias: dias.length, feitos, total,
    melhorou: evol.filter((x) => x.depois > x.antes),
    piorou: evol.filter((x) => x.depois < x.antes),
    revisar: [...ultima].filter(([, ok]) => !ok).map(([id]) => id).slice(0, 6),
  };
}

// ---------------------------------------------------------------- mescla e validação

const maior = (a?: string, b?: string) => (a === undefined ? b : b === undefined ? a : a > b ? a : b);

/** União dos dias (mesmo dia com sorteios diferentes: o de menor texto, igual nos dois sentidos). */
export function mergePlano(a: PlanoSelecao | undefined, b: PlanoSelecao | undefined): PlanoSelecao | undefined {
  if (!a || !b) { const x = a ?? b; return x ? { ...x, dias: { ...x.dias } } : undefined; }
  const dias: Record<string, string[]> = {};
  for (const k of new Set([...Object.keys(a.dias), ...Object.keys(b.dias)])) {
    const x = a.dias[k], y = b.dias[k];
    dias[k] = [...(!x ? y : !y ? x : JSON.stringify(x) <= JSON.stringify(y) ? x : y)];
  }
  const out: PlanoSelecao = { ligadoEm: a.ligadoEm < b.ligadoEm ? a.ligadoEm : b.ligadoEm, dias };
  const pausadoEm = maior(a.pausadoEm, b.pausadoEm), retomadoEm = maior(a.retomadoEm, b.retomadoEm);
  if (pausadoEm) out.pausadoEm = pausadoEm;
  if (retomadoEm) out.retomadoEm = retomadoEm;
  return out;
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;
export function planoValido(x: unknown): x is PlanoSelecao {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  const texto = (v: unknown) => typeof v === 'string' && v.length > 0;
  if (!texto(o.ligadoEm) || (o.pausadoEm !== undefined && !texto(o.pausadoEm)) || (o.retomadoEm !== undefined && !texto(o.retomadoEm))) return false;
  if (!o.dias || typeof o.dias !== 'object' || Array.isArray(o.dias)) return false;
  return Object.entries(o.dias).every(([k, v]) => DIA.test(k) && ehListaDeTextos(v));
}

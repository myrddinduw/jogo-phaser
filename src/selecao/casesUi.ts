import type { ProgressEvent } from '../progress/model';
import type { SelecaoCase, Setor, TipoEtapa } from './cases';

/**
 * Lógica das telas da Sala de Cases: andar entre as etapas, ler o número digitado na estimativa e o estado
 * guardado no sessionStorage (para sobreviver a recarregar a página).
 */

/** O que já foi respondido numa etapa (o que faz sentido para o tipo dela). */
export interface RespostaEtapa {
  /** Opções erradas já tentadas (pedido, estrutura) ou, no gráfico, "item:opção". */
  erradas?: (number | string)[];
  /** Estimativa digitada, recomendação escrita ou consulta do editor. */
  texto?: string;
  /** Indicadores marcados. */
  escolhidos?: number[];
  /** Gráfico: itens já acertados. */
  itensCertos?: number[];
  /** Recomendação: critérios marcados na autoavaliação. */
  avaliacao?: boolean[];
  /** Dicas vistas (etapa SQL). */
  dicas?: number;
}

export interface EstadoCase {
  caseId: string;
  /** Índice da etapa na tela; -1 = fim (resolvido, ou no modo leve só falta a SQL). */
  atual: number;
  feitas: boolean[];
  respostas: Record<number, RespostaEtapa>;
  inicio: string;
  /** O evento do resultado final já foi gravado. */
  finalRegistrado: boolean;
  /** Quem joga pediu para recomeçar: as etapas feitas antes (pelos eventos) não voltam a contar. */
  recomecado?: boolean;
}

export type Situacao = 'andamento' | 'falta-computador' | 'resolvido';

/** Etapas que pedem o computador (editor + DuckDB). */
export const pedeComputador = (c: SelecaoCase, i: number): boolean => c.etapas[i]?.tipo === 'sql';

export function novoEstado(c: SelecaoCase, agora: Date): EstadoCase {
  return { caseId: c.id, atual: 0, feitas: c.etapas.map(() => false), respostas: {}, inicio: agora.toISOString(), finalRegistrado: false };
}

export function concluirEtapa(e: EstadoCase, i: number): EstadoCase {
  return { ...e, feitas: e.feitas.map((f, j) => f || j === i) };
}

export function responder(e: EstadoCase, i: number, patch: RespostaEtapa): EstadoCase {
  return { ...e, respostas: { ...e.respostas, [i]: { ...e.respostas[i], ...patch } } };
}

/** Primeira etapa por fazer (no modo leve, sem as que pedem computador); -1 se não há. */
function primeiraQueFalta(c: SelecaoCase, e: EstadoCase, light: boolean): number {
  return e.feitas.findIndex((f, i) => !f && !(light && pedeComputador(c, i)));
}

/**
 * Próxima etapa depois da atual: a seguinte não feita, na ordem (no modo leve inclusive a SQL, que aparece pedindo o
 * computador); se não há nenhuma depois, volta à primeira que falta (aí o modo leve pula a SQL); -1 = fim.
 */
export function avancar(c: SelecaoCase, e: EstadoCase, light: boolean): EstadoCase {
  const depois = e.feitas.findIndex((f, i) => i > e.atual && !f);
  return { ...e, atual: depois >= 0 ? depois : primeiraQueFalta(c, e, light) };
}

/** Etapa a mostrar ao abrir o case: a salva, se ainda falta; senão a primeira que falta. */
export function etapaInicial(c: SelecaoCase, e: EstadoCase, light: boolean): number {
  if (e.atual >= 0 && e.atual < c.etapas.length && !e.feitas[e.atual]) return e.atual;
  return primeiraQueFalta(c, e, light);
}

export function situacao(c: SelecaoCase, e: EstadoCase): Situacao {
  const faltam = e.feitas.map((f, i) => (f ? -1 : i)).filter((i) => i >= 0);
  if (faltam.length === 0) return 'resolvido';
  return faltam.every((i) => pedeComputador(c, i)) ? 'falta-computador' : 'andamento';
}

/**
 * Lê o número digitado: vírgula ou ponto como decimal; ponto como separador de milhar no jeito brasileiro
 * ("1.500" = 1500, "1.500,75"); espaço entre grupos; ignora símbolo ou unidade em volta ("R$ 600", "25%").
 */
export function lerNumero(texto: string): number | null {
  const m = /^[^\d-]*?(-?\d[\d.,\s]*)([^\d]*)$/.exec(texto.trim());
  if (!m) return null;
  let s = m[1].trim();
  if (/\s/.test(s) && !/^-?\d{1,3}(\s\d{3})+([.,]\d+)?$/.test(s)) return null;
  s = s.replace(/\s/g, '');
  const pontos = (s.match(/\./g) ?? []).length;
  const virgulas = (s.match(/,/g) ?? []).length;
  if (pontos && virgulas) {
    const dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    const mil = dec === ',' ? '.' : ',';
    if ((dec === ',' ? virgulas : pontos) !== 1) return null;
    const [int, frac] = s.split(dec);
    const grupos = new RegExp(`^-?\\d{1,3}(\\${mil}\\d{3})+$`);
    if (!grupos.test(int)) return null;
    s = `${int.split(mil).join('')}.${frac}`;
  } else if (virgulas) {
    if (virgulas > 1) return null;
    s = s.replace(',', '.');
  } else if (pontos > 1 || /^-?[1-9]\d{0,2}\.\d{3}$/.test(s)) {
    if (!/^-?\d{1,3}(\.\d{3})+$/.test(s)) return null;
    s = s.replace(/\./g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// ---- Os dados que você achou ----

/** Consulta oficial da etapa SQL do case (o resultado dela fica à vista nas etapas seguintes); null se não há SQL. */
export function consultaAchada(c: SelecaoCase): string | null {
  const e = c.etapas.find((x) => x.tipo === 'sql');
  return e?.tipo === 'sql' ? e.consultaOficial : null;
}

/** Indicadores e recomendação pedem números da consulta: o painel "Os dados que você achou" fica à vista nelas. */
export const mostraDadosAchados = (c: SelecaoCase, i: number): boolean =>
  consultaAchada(c) !== null && (c.etapas[i]?.tipo === 'indicadores' || c.etapas[i]?.tipo === 'recomendacao');

// ---- Autoavaliação da recomendação ----

const CRITERIO_NUMERO = 'Tem pelo menos um número?';
/** Critério conferido pelo próprio texto (não se marca à mão). */
export const criterioAutomatico = (criterio: string): boolean => criterio === CRITERIO_NUMERO;

/** Marcas da autoavaliação com os critérios automáticos preenchidos pelo texto (há algarismo?). */
export function marcasComAutomaticos(criterios: readonly string[], marcas: boolean[], texto: string): boolean[] {
  return criterios.map((k, i) => (criterioAutomatico(k) ? /\d/.test(texto) : !!marcas[i]));
}

// ---- Estado salvo ----

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const chaveEstado = (caseId: string): string => `detetive.selecao.case.${caseId}`;

/** sessionStorage, se o navegador deixar usar. */
export function sessao(): KV | undefined {
  try { const s = window.sessionStorage; s.getItem('x'); return s; } catch { return undefined; }
}

export function salvarEstado(store: KV | undefined, e: EstadoCase): void {
  try { store?.setItem(chaveEstado(e.caseId), JSON.stringify(e)); } catch { /* sem armazenamento: segue sem salvar */ }
}

export function apagarEstado(store: KV | undefined, caseId: string): void {
  try { store?.removeItem(chaveEstado(caseId)); } catch { /* ignora */ }
}

/** Estado salvo deste case, ou null (nada salvo, salvo quebrado ou de outro formato). */
export function carregarEstado(store: KV | undefined, c: SelecaoCase): EstadoCase | null {
  try {
    const raw = store?.getItem(chaveEstado(c.id));
    if (!raw) return null;
    const e = JSON.parse(raw) as Partial<EstadoCase>;
    const ok = e && e.caseId === c.id && typeof e.atual === 'number' && typeof e.inicio === 'string'
      && Array.isArray(e.feitas) && e.feitas.length === c.etapas.length && e.feitas.every((f) => typeof f === 'boolean')
      && !!e.respostas && typeof e.respostas === 'object' && typeof e.finalRegistrado === 'boolean';
    return ok ? (e as EstadoCase) : null;
  } catch { return null; }
}

// ---- Progresso pelos eventos ----

/** caseId do evento de uma etapa: `<case>#<n>`, com n a partir de 1. */
export const caseIdEtapa = (c: SelecaoCase, i: number): string => `${c.id}#${i + 1}`;

/** Etapas já resolvidas alguma vez (algum evento certo do modo 'case' naquela etapa). */
export function etapasFeitasPorEventos(c: SelecaoCase, eventos: ProgressEvent[]): boolean[] {
  const certos = new Set(eventos.filter((e) => e.modo === 'case' && e.correto).map((e) => e.caseId));
  return c.etapas.map((_, i) => certos.has(caseIdEtapa(c, i)));
}

/** O evento do resultado final do case já existe (caseId do próprio case, certo). */
const temEventoFinal = (c: SelecaoCase, eventos: ProgressEvent[]): boolean =>
  eventos.some((e) => e.modo === 'case' && e.correto && e.caseId === c.id);

/** Estado de quem pediu para recomeçar o case: tudo por fazer, sem puxar as etapas dos eventos. */
export const recomecado = (c: SelecaoCase, agora: Date): EstadoCase => ({ ...novoEstado(c, agora), recomecado: true });

/**
 * Junta ao estado as etapas resolvidas segundo os eventos do progresso (que vêm de qualquer aparelho, também os que
 * chegam depois pela sincronização). As respostas de texto ficam como estão (vazias, se a etapa foi feita em outro
 * aparelho). Se tudo ficou feito e o evento final já existe, ele não é gravado de novo. Depois de recomeçar, não
 * junta nada. Sem mudança, devolve o mesmo objeto.
 */
export function juntarEventos(c: SelecaoCase, e: EstadoCase, eventos: ProgressEvent[]): EstadoCase {
  if (e.recomecado) return e;
  const porEventos = etapasFeitasPorEventos(c, eventos);
  if (porEventos.every((f, i) => !f || e.feitas[i])) return e;
  const feitas = e.feitas.map((f, i) => f || porEventos[i]);
  const finalRegistrado = e.finalRegistrado || (feitas.every(Boolean) && temEventoFinal(c, eventos));
  return { ...e, feitas, finalRegistrado };
}

/**
 * Estado ao abrir o case: o salvo nesta aba (sessionStorage) ou um novo, mais as etapas já resolvidas segundo os
 * eventos (juntarEventos). Assim etapas feitas no celular continuam no computador. Abre na etapa salva, se ainda
 * falta, senão na primeira que falta.
 */
export function estadoAoAbrir(c: SelecaoCase, store: KV | undefined, eventos: ProgressEvent[], light: boolean, agora: Date): EstadoCase {
  const e = juntarEventos(c, carregarEstado(store, c) ?? novoEstado(c, agora), eventos);
  return { ...e, atual: etapaInicial(c, e, light) };
}

// ---- Nomes na tela ----

export const NOMES_SETOR: Record<Setor, string> = {
  telecom: 'Telecom', banco: 'Banco', seguros: 'Seguros', locacao: 'Locação de carros', varejo: 'Varejo',
  cimento: 'Cimento', energia: 'Energia', bi: 'BI',
};
export const NOMES_ETAPA: Record<TipoEtapa, string> = {
  pedido: 'Pedido', estrutura: 'Estrutura', estimativa: 'Estimativa', sql: 'SQL', grafico: 'Gráficos',
  indicadores: 'Indicadores', recomendacao: 'Recomendação',
};

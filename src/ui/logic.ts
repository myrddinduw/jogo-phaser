/** Regras puras das telas de caso (testadas em tests/uiLogic.test.ts). Sem React e sem imports pesados. */
import { isMobileFriendly, type Case } from '../content/schema';
import { pickReviewVariant, ROTULOS_CONFIANCA, type Confianca, type ReviewItem, type ReviewVariant } from '../progress/model';

/** Hash de texto (FNV-1a) para semente determinística. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Gerador pseudoaleatório mulberry32. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ordem embaralhada (determinística pela semente) dos índices 0..n-1. Se `evitar` for dado (a resposta),
 * a ordem não começa com a resposta já montada.
 */
export function shuffleOrder(n: number, semente: string, evitar?: number[]): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  const r = rng(hash(semente));
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  const comecaComResposta = () => !!evitar && evitar.length > 1 && evitar.every((v, i) => out[i] === v);
  if (comecaComResposta()) out.push(out.shift()!);
  if (comecaComResposta()) [out[0], out[1]] = [out[1], out[0]];
  return out;
}

/** Quantas posições têm a peça certa (comparando o texto, então peças repetidas valem igual). */
export function piecesInPlace(escolhidas: number[], resposta: number[], pecas: string[]): number {
  return escolhidas.filter((p, i) => i < resposta.length && pecas[p] === pecas[resposta[i]]).length;
}

export function piecesFeedback(n: number): string {
  if (n === 0) return 'Nenhuma peça está no lugar certo.';
  return n === 1 ? '1 peça está no lugar certo.' : `${n} peças estão no lugar certo.`;
}

/** O caso com a variante escolhida (0 = original) no lugar da pergunta, consulta, tabela, opções e por_que. */
export function applyVariant(c: Case, variante: number): Case {
  const v = variante > 0 ? c.variantes[variante - 1] : undefined;
  if (!v) return c;
  return {
    ...c, pergunta: v.pergunta, consulta: v.consulta ?? c.consulta, tabela: v.tabela ?? c.tabela,
    opcoes: v.opcoes, resposta: v.resposta, porQue: v.porQue,
  };
}

/**
 * Como revisar o caso. Usa pickReviewVariant; no modo leve, só o que funciona sem DuckDB
 * (as variantes de escolha não usam banco; a base B exige o DuckDB, então fica a base de treino).
 */
export function reviewPlan(c: Case, item: Pick<ReviewItem, 'step' | 'ultimaVariante'> | undefined, light: boolean): ReviewVariant {
  const plano = pickReviewVariant(item ?? { step: 0 }, c.tipo, c.variantes.length);
  return light ? { ...plano, semente: 1, antiDecoreba: false } : plano;
}

/**
 * Conceitos novos do caso: os que têm cartão, que você ainda não viu e de que você não jogou nenhum caso (o registro
 * pode ter vindo de outro aparelho). Na ordem do caso.
 */
function newConcepts(
  c: Pick<Case, 'conceitos'>, cardIds: string[], vistos: Set<string>,
  cases: Pick<Case, 'id' | 'conceitos'>[], records: Record<string, unknown>,
): string[] {
  return c.conceitos.filter((k) => cardIds.includes(k) && !vistos.has(k)
    && !cases.some((x) => x.conceitos.includes(k) && records[x.id]));
}

/**
 * Qual cartão de conceito abrir antes do caso (PRIMM): o primeiro conceito novo do caso. Os de `adiar` (dominados no
 * nivelamento ou em que você escolheu "Tentar sem o cartão") não abrem antes: ficam para cardOnStruggle.
 */
export function conceptToShow(
  c: Pick<Case, 'conceitos'>, cardIds: string[], vistos: Set<string>,
  cases: Pick<Case, 'id' | 'conceitos'>[], records: Record<string, unknown>, adiar: Set<string> = new Set(),
): string | null {
  return newConcepts(c, cardIds, vistos, cases, records).find((k) => !adiar.has(k)) ?? null;
}

/** Conceitos novos do caso que ficaram para depois (tentar primeiro). */
export function deferredConcepts(
  c: Pick<Case, 'conceitos'>, cardIds: string[], vistos: Set<string>,
  cases: Pick<Case, 'id' | 'conceitos'>[], records: Record<string, unknown>, adiar: Set<string>,
): string[] {
  return newConcepts(c, cardIds, vistos, cases, records).filter((k) => adiar.has(k));
}

/** O cartão adiado que abre sozinho quando você tropeça: no primeiro erro ou ao pedir a dica 2. */
export function cardOnStruggle(adiados: string[], s: { erros: number; dicas: number }): string | null {
  return adiados.length > 0 && (s.erros >= 1 || s.dicas >= 2) ? adiados[0] : null;
}

/** Retorno de calibração depois de responder com confiança declarada. */
export function calibrationMessage(confianca: Confianca | undefined, correto: boolean): string | null {
  if (confianca === undefined) return null;
  const disse = `Você disse '${ROTULOS_CONFIANCA[confianca]}'`;
  if (confianca === 2 && !correto) return `${disse} e errou: vale rever este ponto.`;
  if (confianca === 0 && correto) return `${disse} e acertou: leia a explicação para que da próxima vez não seja chute.`;
  if (confianca === 1 && !correto) return `${disse} e errou: releia a pergunta com calma antes de tentar de novo.`;
  if (confianca === 2 && correto) return `${disse} e acertou: boa calibração.`;
  return null;
}

const milhar = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** "1 linha", "42 linhas" ou "mostrando 500 de 6.123 linhas". */
export function resultSummary(mostradas: number, total: number): string {
  if (mostradas < total) return `mostrando ${milhar(mostradas)} de ${milhar(total)} linhas`;
  return `${milhar(total)} ${total === 1 ? 'linha' : 'linhas'}`;
}

/** Linha com o erro e a versão corrigida, para mostrar depois do acerto em achar-erro. */
export function correctedLines(errada: string, oficial: string, linha: number): { antes: string; depois: string[] } {
  const e = errada.trimEnd().split('\n');
  const o = oficial.trimEnd().split('\n');
  const antes = (e[linha - 1] ?? '').trim();
  if (e.length === o.length) return { antes, depois: [o[linha - 1].trim()] };
  const existentes = new Set(e.map((l) => l.trim()));
  return { antes, depois: o.map((l) => l.trim()).filter((l) => l && !existentes.has(l)) };
}

export const remainingSeconds = (inicioMs: number, agoraMs: number, limite: number): number =>
  Math.max(0, limite - Math.floor((agoraMs - inicioMs) / 1000));

export const formatClock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** O caso seguinte da lista; no modo leve, o seguinte que dá para jogar no celular. */
export function nextPlayableCase(c: Pick<Case, 'id'>, all: Case[], light: boolean): Case | undefined {
  return all.slice(all.findIndex((x) => x.id === c.id) + 1).find((x) => !light || isMobileFriendly(x));
}

/** true se o SQL tem texto entre aspas simples depois de um WHERE (ignorando comentários, strings e "identificadores"). */
function whereComTexto(sql: string): boolean {
  let i = 0;
  let depoisDoWhere = false;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === '-' && sql[i + 1] === '-') { const f = sql.indexOf('\n', i); i = f < 0 ? sql.length : f + 1; continue; }
    if (ch === '/' && sql[i + 1] === '*') { const f = sql.indexOf('*/', i + 2); i = f < 0 ? sql.length : f + 2; continue; }
    if (ch === "'" || ch === '"') {
      if (ch === "'" && depoisDoWhere) return true;
      // Fim do literal: a próxima aspa igual que não esteja dobrada ('' ou "").
      let j = i + 1;
      while (j < sql.length) { if (sql[j] === ch) { if (sql[j + 1] === ch) { j += 2; continue; } break; } j++; }
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < sql.length && /[A-Za-z0-9_]/.test(sql[j])) j++;
      if (sql.slice(i, j).toUpperCase() === 'WHERE') depoisDoWhere = true;
      i = j;
      continue;
    }
    i++;
  }
  return false;
}

/** Dica para resultado vazio quando o filtro compara com um texto (erro comum: maiúsculas, acentos). */
export function emptyResultHint(sql: string, linhas: number): string | null {
  if (linhas !== 0 || !whereComTexto(sql)) return null;
  return 'Resultado vazio: confira se o texto está escrito igual ao da base (maiúsculas, acentos).';
}

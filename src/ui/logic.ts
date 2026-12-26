/** Regras puras das telas de caso (testadas em tests/uiLogic.test.ts). Sem React e sem imports pesados. */
import { isMobileFriendly, type Case } from '../content/schema';
import { ENTREGAS_ERRADAS_TOLERADAS, pickReviewVariant, ROTULOS_CONFIANCA, type Confianca, type ReviewItem, type ReviewVariant } from '../progress/model';
import { maskNonCode } from '../engine/portability';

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

/**
 * Sal da semente das opções. tests/embaralhamento.test.ts exige, em cada conjunto (nivelamento, lacunas, casos de
 * escolha, cases), no máximo metade das respostas certas na mesma posição exibida. Se um conteúdo novo quebrar isso,
 * mude a ordem das opções no YAML desse item (a semente inclui o texto das opções), não o sal: o sal muda tudo.
 */
const SAL_OPCOES = 'a1';
/**
 * Ordem de exibição das opções de uma escolha: índices originais na ordem em que aparecem na tela. A semente é o id
 * do item mais o texto das opções, então a ordem é a mesma a cada visita e muda entre itens (e entre variantes).
 * A escolha continua guardada pelo índice original (resposta, por_que, eventos).
 */
export const ordemDasOpcoes = (id: string, opcoes: string[]): number[] => shuffleOrder(opcoes.length, `${SAL_OPCOES}|${id}|${opcoes.join('\u241f')}`);
/** Posição (0 = primeira) em que o índice original aparece na ordem de exibição. */
export const posicaoExibida = (ordem: number[], original: number): number => ordem.indexOf(original);

/** Quantas posições têm a peça certa (comparando o texto, então peças repetidas valem igual). */
export function piecesInPlace(escolhidas: number[], resposta: number[], pecas: string[]): number {
  return escolhidas.filter((p, i) => i < resposta.length && pecas[p] === pecas[resposta[i]]).length;
}

/** Ordem lógica de escrita das cláusulas. JOIN e ON fazem parte do FROM e podem se repetir. */
const CLAUSULAS = ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT'] as const;
const DO_FROM = /^(?:(?:LEFT|RIGHT|INNER|FULL|CROSS)(?:\s+OUTER)?\s+)?JOIN\b|^ON\b/i;

/** A cláusula que a peça abre (pela palavra-chave do começo), ou null (colunas, condições, AND…). */
function clausulaDaPeca(texto: string): { nome: string; ordem: number; repete: boolean } | null {
  const t = texto.trim().replace(/\s+/g, ' ');
  if (DO_FROM.test(t)) return { nome: 'FROM', ordem: 1, repete: true };
  const i = CLAUSULAS.findIndex((k) => new RegExp(`^${k}\\b`, 'i').test(t));
  return i < 0 ? null : { nome: CLAUSULAS[i], ordem: i, repete: false };
}

/**
 * Retorno das peças sem contagem: nunca diz quantas peças nem quais posições estão certas (isso deixaria acertar
 * testando posições). Aponta, nesta ordem: cláusula fora da ordem lógica, cláusula repetida, cláusula que falta ou
 * que sobra; senão, manda olhar o conteúdo de cada cláusula.
 */
export function piecesFeedback(escolhidas: number[], resposta: number[], pecas: string[]): string {
  const minhas = escolhidas.map((i) => clausulaDaPeca(pecas[i])).filter((x) => !!x);
  let maior: { nome: string; ordem: number } | null = null;
  for (const k of minhas) {
    if (maior && k.ordem < maior.ordem) {
      return `Ainda não. Olhe a ordem lógica das cláusulas: ${k.nome} vem antes de ${maior.nome} (${CLAUSULAS.join(' → ')}).`;
    }
    if (!maior || k.ordem > maior.ordem) maior = k;
  }
  const nomes = (ks: { nome: string; repete: boolean }[]) => new Set(ks.filter((k) => !k.repete).map((k) => k.nome));
  const vistos = new Set<string>();
  for (const k of minhas) {
    if (k.repete) continue;
    if (vistos.has(k.nome)) return `Ainda não. Há mais de uma peça de ${k.nome}: a consulta usa uma só. Escolha a que está escrita do jeito certo.`;
    vistos.add(k.nome);
  }
  const certas = nomes(resposta.map((i) => clausulaDaPeca(pecas[i])).filter((x) => !!x));
  if ([...certas].some((n) => !vistos.has(n))) return 'Ainda não. Falta alguma cláusula: releia a pergunta e veja tudo o que ela pede (filtro, ordem, limite…).';
  if ([...vistos].some((n) => !certas.has(n))) return 'Ainda não. Sobrou uma cláusula que a pergunta não pede. Lembre que pode sobrar peça.';
  if (escolhidas.length < resposta.length) return 'Ainda não. Falta alguma parte da consulta: confira as colunas e as condições.';
  return 'Ainda não. A ordem das cláusulas está boa; confira o que vai dentro de cada uma: colunas, operadores e a escrita de cada peça. Lembre que pode sobrar peça.';
}

/** Múltipla escolha (prever-saida e logica): tentativas antes de mostrar a resposta com a explicação. */
export const MAX_TENTATIVAS_ESCOLHA = 2;

/**
 * Entregas erradas que ainda valem a estrela máxima e o domínio: só no editor de SQL (investigação, dados sujos e
 * achar-erro no computador), onde errar faz parte. Escolhas, peças e achar-erro tocando na linha: 0.
 * Investigação em etapas: um total de 2 por etapa SQL, somado no caso, e não uma cota de cada etapa (cada etapa é uma
 * consulta nova para escrever). Etapas de escolha (missões) não somam: missão só de escolha tolera 0.
 */
export function errosToleradosDoDesafio(c: Pick<Case, 'tipo'> & Partial<Pick<Case, 'etapas'>>, light: boolean): number {
  if (c.tipo === 'investigacao') {
    if (!c.etapas || c.etapas.length === 0) return ENTREGAS_ERRADAS_TOLERADAS;
    return ENTREGAS_ERRADAS_TOLERADAS * c.etapas.filter((e) => e.tipo === 'sql').length;
  }
  if (c.tipo === 'dados-sujos') return ENTREGAS_ERRADAS_TOLERADAS;
  if (c.tipo === 'achar-erro' && !light) return ENTREGAS_ERRADAS_TOLERADAS;
  return 0;
}

/**
 * Tolerância gravada numa entrega de missão com etapas de escolha: o erro de escolha conta à parte, sem comer a sobra
 * das etapas SQL. Com `tolSql` (errosToleradosDoDesafio), `errosTotais` (todos os erros do registro) e `errosEscolha`
 * (os das etapas de escolha), as estrelas veem erros além = escolhas erradas + SQL além da tolerância. Sem erro de
 * escolha (e nos casos dos distritos, que não têm escolha) a tolerância fica como está.
 */
export function errosToleradosDaEntrega(tolSql: number, errosTotais: number, errosEscolha: number): number {
  if (errosEscolha <= 0) return tolSql;
  return Math.max(0, Math.min(tolSql, errosTotais - errosEscolha));
}

/** O caso com a variante escolhida (0 = original) no lugar da pergunta, consulta, tabelas, opções e por_que. */
export function applyVariant(c: Case, variante: number): Case {
  const v = variante > 0 ? c.variantes[variante - 1] : undefined;
  if (!v) return c;
  return {
    ...c, pergunta: v.pergunta, consulta: v.consulta ?? c.consulta, tabela: v.tabela ?? c.tabela, tabela2: v.tabela2 ?? c.tabela2,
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
  if (confianca === 2 && !correto) return `${disse} e errou: vale rever este ponto. Ele volta na revisão amanhã e de novo em 3 dias.`;
  if (confianca === 0 && correto) return `${disse} e acertou: leia a explicação para que da próxima vez não seja chute. Este caso volta na revisão amanhã.`;
  if (confianca === 1 && !correto) return `${disse} e errou: releia a pergunta com calma antes de tentar de novo.`;
  if (confianca === 0 && !correto) return `${disse} e errou: tudo bem. Leia o porquê e pense na regra antes de responder de novo.`;
  if (confianca === 1 && correto) return `${disse} e acertou: confira na explicação se o seu motivo era esse, para responder com certeza da próxima vez.`;
  return `${disse} e acertou: boa calibração.`;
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

/** `= NULL`, `<> NULL` ou `!= NULL` (dos dois lados) fora de strings e comentários. */
function comparaComNull(sql: string): boolean {
  const codigo = maskNonCode(sql);
  return /(=|<>|!=)\s*NULL\b/i.test(codigo) || /\bNULL\s*(=|<>|!=)/i.test(codigo);
}

/**
 * Dica para resultado vazio: comparação com NULL (nunca verdadeira; use IS NULL) ou filtro que compara com um
 * texto (erro comum: maiúsculas, acentos). A do NULL vem antes, porque explica o vazio com certeza.
 */
export function emptyResultHint(sql: string, linhas: number): string | null {
  if (linhas !== 0) return null;
  if (comparaComNull(sql)) {
    return 'Resultado vazio: comparar com = NULL (ou <> NULL) nunca é verdadeiro, porque o resultado é NULL. Use IS NULL (ou IS NOT NULL).';
  }
  if (!whereComTexto(sql)) return null;
  return 'Resultado vazio: confira se o texto está escrito igual ao da base (maiúsculas, acentos).';
}

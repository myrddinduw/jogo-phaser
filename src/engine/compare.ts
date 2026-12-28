import type { CompareRules, QueryResult, Verdict } from './types';

type Cell = string | null;

// Chaves de linha montadas com JSON.stringify, sem separador de controle: '\u0001' no código vira byte de controle
// no .js minificado, e a hospedagem da página do claude.ai recusa o arquivo.

function asNumber(v: Cell): number | null {
  if (v === null) return null;
  const t = v.trim();
  return t !== '' && !isNaN(Number(t)) ? Number(t) : null;
}

/** Chave exata (números normalizados: 10.50 = 10.5); serve para o caminho rápido, sem tolerância. */
function cellKey(v: Cell): string {
  if (v === null) return 'n';
  const n = asNumber(v);
  return n !== null ? `#${n.toString()}` : `s${v}`;
}

/** |x − y| ≤ tolerância, com folga para o erro de ponto flutuante (0.305 − 0.3 = 0.00500000000000000444). */
const numEq = (x: number, y: number, tol: number) => Math.abs(x - y) <= tol + 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));

/** Números: diferença dentro da tolerância. Texto e NULL: iguais de fato. */
function cellEq(a: Cell, b: Cell, tol: number): boolean {
  const x = asNumber(a);
  const y = asNumber(b);
  if (x !== null && y !== null) return numEq(x, y, tol);
  if (x !== null || y !== null) return false;
  return a === b;
}

const rowKey = (r: Cell[]) => JSON.stringify(r.map(cellKey));
const rowEq = (a: Cell[], b: Cell[], tol: number) => a.every((c, i) => cellEq(c, b[i], tol));
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

/** Compara o resultado de quem joga com o esperado. Nunca revela a resposta, só o que está diferente. */
export function compareResults(user: QueryResult, expected: QueryResult, rules: CompareRules): Verdict {
  const problemas: string[] = [];
  if (user.columns.length !== expected.columns.length) {
    problemas.push(`Seu resultado tem ${plural(user.columns.length, 'coluna', 'colunas')}; o esperado tem ${expected.columns.length}.`);
    return { ok: false, problemas };
  }
  if (rules.nomesColunas) {
    const want = expected.columns.map((c) => c.toLowerCase());
    if (user.columns.some((c, i) => c.toLowerCase() !== want[i])) {
      problemas.push(`Os nomes das colunas devem ser: ${expected.columns.join(', ')}.`);
    }
  }
  const tol = rules.tolerancia;
  const diag = diagnose(user.rows, expected.rows, tol);
  if (user.rows.length !== expected.rows.length) {
    problemas.push(`Seu resultado tem ${plural(user.rows.length, 'linha', 'linhas')}; o esperado tem ${expected.rows.length}.`);
    pushDiag(problemas, diag);
    return { ok: false, problemas, ...diag };
  }
  const sameSet = diag.extras.total === 0;
  if (!sameSet) {
    problemas.push('Há linhas diferentes do esperado.');
    pushDiag(problemas, diag);
    const colunaSuspeita = suspectColumn(user, expected, tol);
    if (colunaSuspeita !== undefined) problemas.push(`A ${colunaSuspeita + 1}ª coluna tem valores diferentes do esperado.`);
    return { ok: false, problemas, ...diag, colunaSuspeita };
  }
  if (rules.ordem && user.rows.some((r, i) => !rowEq(r, expected.rows[i], tol))) problemas.push('A ordem das linhas importa neste caso.');
  return { ok: problemas.length === 0, problemas, ...diag };
}

/**
 * Diferença de multiconjuntos: extras (linhas de quem joga) e quantas linhas esperadas faltam.
 * Primeiro casa as linhas iguais de fato (rápido); as que sobram casam com tolerância num pareamento máximo
 * (parearComTolerancia), para não recusar um resultado certo só porque a primeira linha que servia era a errada.
 */
function diagnose(user: Cell[][], expected: Cell[][], tol: number) {
  const { userSemPar, esperadasSemPar } = diferenca(user, expected, tol);
  const extras = userSemPar.map((i) => user[i]);
  return { extras: { total: extras.length, amostra: extras.slice(0, 5) }, faltando: esperadasSemPar.length };
}

/** Índices (em ordem crescente) das linhas de quem joga e das esperadas que ficaram sem par, com tolerância. */
function diferenca(user: Cell[][], expected: Cell[][], tol: number): { userSemPar: number[]; esperadasSemPar: number[] } {
  const restantes = new Map<string, number[]>();
  expected.forEach((r, i) => {
    const k = rowKey(r);
    const l = restantes.get(k);
    if (l) l.push(i); else restantes.set(k, [i]);
  });
  const semPar: number[] = [];
  user.forEach((r, i) => {
    const l = restantes.get(rowKey(r));
    if (l && l.length > 0) l.pop(); else semPar.push(i);
  });
  const sobras = [...restantes.values()].flat().sort((a, b) => a - b);
  const { userPareado, esperadaPareada } = parearComTolerancia(semPar.map((i) => user[i]), sobras.map((i) => expected[i]), tol);
  return { userSemPar: semPar.filter((_, k) => !userPareado[k]), esperadasSemPar: sobras.filter((_, k) => !esperadaPareada[k]) };
}

/** Quantas linhas de cada lado entram na amostra da diferença mostrada no erro. */
export const MAX_AMOSTRA_DIFF = 3;
/** Com a oficial até este tamanho, a amostra entregaria a resposta: fica desligada. */
export const LINHAS_SEM_DIFF = 3;

export interface AmostraDiferenca {
  /** Linhas da resposta de quem joga sem par na oficial (na ordem dela, até MAX_AMOSTRA_DIFF). */
  sobrando: Cell[][];
  /** Linhas da oficial sem par na resposta (na ordem da oficial, até MAX_AMOSTRA_DIFF). */
  faltando: Cell[][];
  totalSobrando: number;
  totalFaltando: number;
  /** Só quando a ordem importa e as linhas são as mesmas: a primeira posição (1 = primeira) que diverge. */
  foraDeOrdem?: { linha: number; sua: Cell[]; oficial: Cell[] };
}

/**
 * Amostra da diferença entre a resposta de quem joga e a oficial, pelas regras da correção: linhas comparadas por
 * posição de coluna (os nomes não entram; nomes_colunas tem mensagem própria), números com a tolerância, multiconjunto
 * (a repetida conta). Na ordem importante, se as linhas são as mesmas, aponta a primeira posição fora do lugar.
 * null quando o número de colunas difere (as linhas não se comparam). Quem chama decide se mostra (diffLigado).
 */
export function amostraDaDiferenca(oficial: QueryResult, sua: QueryResult, correcao: CompareRules): AmostraDiferenca | null {
  if (oficial.columns.length !== sua.columns.length) return null;
  const tol = correcao.tolerancia;
  const { userSemPar, esperadasSemPar } = diferenca(sua.rows, oficial.rows, tol);
  const amostra: AmostraDiferenca = {
    sobrando: userSemPar.slice(0, MAX_AMOSTRA_DIFF).map((i) => sua.rows[i]),
    faltando: esperadasSemPar.slice(0, MAX_AMOSTRA_DIFF).map((i) => oficial.rows[i]),
    totalSobrando: userSemPar.length,
    totalFaltando: esperadasSemPar.length,
  };
  if (correcao.ordem && userSemPar.length === 0 && esperadasSemPar.length === 0) {
    const i = sua.rows.findIndex((r, k) => !rowEq(r, oficial.rows[k], tol));
    if (i >= 0) amostra.foraDeOrdem = { linha: i + 1, sua: sua.rows[i], oficial: oficial.rows[i] };
  }
  return amostra;
}

/**
 * Mostrar a amostra da diferença? Só na base de treino (na base B, a anti-decoreba, nunca), sem `sem_diff` no
 * caso ou na etapa e com a oficial de mais de LINHAS_SEM_DIFF linhas (com poucas, a amostra seria a resposta).
 */
export function diffLigado({ semente, semDiff, linhasOficiais }: { semente: 1 | 2; semDiff: boolean; linhasOficiais: number }): boolean {
  return semente === 1 && !semDiff && linhasOficiais > LINHAS_SEM_DIFF;
}

/**
 * O que a tela de erro mostra como amostra: nada no acerto, com o diff desligado (diffLigado) ou sem nenhuma linha
 * de diferença (só o nome de coluna errado, número de colunas diferente); senão, amostraDaDiferenca.
 */
export function amostraNoErro(v: Verdict, oficial: QueryResult, sua: QueryResult, correcao: CompareRules,
  { semente, semDiff }: { semente: 1 | 2; semDiff: boolean }): AmostraDiferenca | null {
  if (v.ok || !diffLigado({ semente, semDiff, linhasOficiais: oficial.rows.length })) return null;
  const a = amostraDaDiferenca(oficial, sua, correcao);
  if (!a || (a.totalSobrando === 0 && a.totalFaltando === 0 && !a.foraDeOrdem)) return null;
  return a;
}

/** Forma da linha: texto e NULL exatos, número vira '#'. Só linhas da mesma forma podem casar com tolerância. */
const forma = (r: Cell[]) => JSON.stringify(r.map((c) => (asNumber(c) !== null ? '#' : cellKey(c))));

/** Acima disto (pares candidatos num grupo), o pareamento máximo vira guloso em ordem, para não travar a tela. */
const LIMITE_ARESTAS = 2_000_000;

/**
 * Pareamento máximo entre linhas de quem joga e esperadas, com tolerância. Por grupo de mesma forma: com uma
 * coluna numérica, ordena os dois lados e pareia em ordem (ótimo em uma dimensão); com mais, caminhos aumentantes
 * (Kuhn) sobre os candidatos vizinhos na primeira coluna numérica.
 */
function parearComTolerancia(user: Cell[][], expected: Cell[][], tol: number): { userPareado: boolean[]; esperadaPareada: boolean[] } {
  const userPareado = new Array<boolean>(user.length).fill(false);
  const esperadaPareada = new Array<boolean>(expected.length).fill(false);
  if (user.length === 0 || expected.length === 0) return { userPareado, esperadaPareada };
  const grupos = new Map<string, { u: number[]; e: number[] }>();
  const grupo = (k: string) => { let g = grupos.get(k); if (!g) { g = { u: [], e: [] }; grupos.set(k, g); } return g; };
  user.forEach((r, i) => grupo(forma(r)).u.push(i));
  expected.forEach((r, i) => grupo(forma(r)).e.push(i));
  for (const g of grupos.values()) {
    if (!g.u.length || !g.e.length) continue;
    const cols = user[g.u[0]].map((c, k) => (asNumber(c) !== null ? k : -1)).filter((k) => k >= 0);
    const c0 = cols[0];
    const val = (r: Cell[]) => (c0 === undefined ? 0 : asNumber(r[c0])!);
    const us = [...g.u].sort((a, b) => val(user[a]) - val(user[b]));
    const es = [...g.e].sort((a, b) => val(expected[a]) - val(expected[b]));
    if (cols.length <= 1) {
      // Uma dimensão: dois ponteiros nas listas ordenadas dá o pareamento máximo.
      let i = 0, j = 0;
      while (i < us.length && j < es.length) {
        const x = val(user[us[i]]), y = val(expected[es[j]]);
        if (rowEq(user[us[i]], expected[es[j]], tol)) { userPareado[us[i]] = true; esperadaPareada[es[j]] = true; i++; j++; }
        else if (x < y) i++; else j++;
      }
      continue;
    }
    // Candidatos: esperadas cuja primeira coluna numérica fica na janela da tolerância (com folga), conferidas com rowEq.
    const ev = es.map((e) => val(expected[e]));
    const primeiro = (v: number) => { let lo = 0, hi = ev.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ev[m] < v) lo = m + 1; else hi = m; } return lo; };
    const adj: number[][] = [];
    let arestas = 0;
    for (const u of us) {
      const x = val(user[u]);
      const folga = tol + 1e-6 * Math.max(1, Math.abs(x));
      const lista: number[] = [];
      for (let k = primeiro(x - folga); k < ev.length && ev[k] <= x + folga; k++) if (rowEq(user[u], expected[es[k]], tol)) lista.push(k);
      adj.push(lista);
      arestas += lista.length;
    }
    const donoDe = new Array<number>(es.length).fill(-1); // esperada (posição em es) → posição em us
    if (arestas > LIMITE_ARESTAS) {
      adj.forEach((lista, a) => { const k = lista.find((b) => donoDe[b] < 0); if (k !== undefined) { donoDe[k] = a; userPareado[us[a]] = true; esperadaPareada[es[k]] = true; } });
      continue;
    }
    const visto = new Array<number>(es.length).fill(-1);
    const aumenta = (a: number, rodada: number): boolean => {
      for (const b of adj[a]) {
        if (visto[b] === rodada) continue;
        visto[b] = rodada;
        if (donoDe[b] < 0 || aumenta(donoDe[b], rodada)) { donoDe[b] = a; return true; }
      }
      return false;
    };
    for (let a = 0; a < us.length; a++) {
      if (adj[a].length && aumenta(a, a)) userPareado[us[a]] = true;
    }
    donoDe.forEach((a, b) => { if (a >= 0) esperadaPareada[es[b]] = true; });
  }
  return { userPareado, esperadaPareada };
}

function pushDiag(problemas: string[], d: ReturnType<typeof diagnose>): void {
  if (d.extras.total > 0) {
    problemas.push(d.extras.total === 1 ? '1 linha do seu resultado não deveria estar aí.'
      : `${d.extras.total} linhas do seu resultado não deveriam estar aí.`);
  }
  if (d.faltando > 0) problemas.push(d.faltando === 1 ? 'Falta 1 linha.' : `Faltam ${d.faltando} linhas.`);
}

function suspectColumn(user: QueryResult, expected: QueryResult, tol: number): number | undefined {
  for (let c = 0; c < expected.columns.length; c++) {
    if (!sameColumn(user.rows.map((r) => r[c]), expected.rows.map((r) => r[c]), tol)) return c;
  }
  return undefined;
}

/** Mesmos valores numa coluna, como multiconjunto: números em ordem, um a um, com tolerância; o resto exato. */
function sameColumn(a: Cell[], b: Cell[], tol: number): boolean {
  const split = (xs: Cell[]) => {
    const nums: number[] = [];
    const outros: string[] = [];
    for (const x of xs) { const n = asNumber(x); if (n !== null) nums.push(n); else outros.push(cellKey(x)); }
    return { nums: nums.sort((p, q) => p - q), outros: JSON.stringify(outros.sort()) };
  };
  const x = split(a);
  const y = split(b);
  return x.outros === y.outros && x.nums.length === y.nums.length
    && x.nums.every((n, i) => numEq(n, y.nums[i], tol));
}

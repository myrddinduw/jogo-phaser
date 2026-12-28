/**
 * Métricas de um modelo de score de crédito, em funções puras (Central de Modelos).
 *
 * Convenções: o score vai de 0 a 1000 (inteiro) e quanto maior, melhor o cliente. A classe positiva é o mau pagador
 * (`mau = 1`). Com um limiar L, o banco recusa quem tem score abaixo de L e aprova quem tem score ≥ L; "recusar" é
 * prever "mau". Assim: VP = mau recusado, FP = bom recusado, VN = bom aprovado, FN = mau aprovado (empréstimo a quem
 * não paga). L vai de 0 (aprova todo mundo) a LIMIAR_MAX = 1001 (recusa todo mundo).
 *
 * Fontes conferidas em 28/12/2026:
 * - Matriz de confusão, precisão e recall: scikit-learn, "Model evaluation", seções Confusion matrix e "Precision,
 *   recall and F-measures" (https://scikit-learn.org/stable/modules/model_evaluation.html#confusion-matrix);
 *   precisão = VP ÷ (VP + FP), recall = VP ÷ (VP + FN), na mesma convenção de `tn, fp, fn, tp`.
 * - ROC e AUC: scikit-learn, `roc_curve` e `roc_auc_score` (https://scikit-learn.org/stable/modules/generated/
 *   sklearn.metrics.roc_auc_score.html e a seção "Receiver operating characteristic (ROC)" do mesmo guia): a ROC é a
 *   taxa de verdadeiros positivos (TPR) contra a de falsos positivos (FPR) em cada limiar, e a AUC é a área sob ela.
 * - AUC = U ÷ (m × n), em que U é a estatística de Mann-Whitney (pares concordantes, empate vale meio): SciPy,
 *   `scipy.stats.mannwhitneyu` (https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.mannwhitneyu.html)
 *   para U, e Fawcett (2006), "An introduction to ROC analysis", Pattern Recognition Letters
 *   (https://doi.org/10.1016/j.patrec.2005.10.010) para a equivalência com a área da ROC. O teste confere as duas
 *   contas (pares e trapézios) e, à parte, os números do score sintético bateram com `roc_auc_score` e `ks_2samp`.
 * - KS: estatística de Kolmogorov-Smirnov de duas amostras, "maximum absolute difference between the empirical
 *   distribution functions of the samples": SciPy, `scipy.stats.ks_2samp`
 *   (https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.ks_2samp.html). Usar o KS como nota do modelo
 *   e ler faixas de "bom" é costume do mercado de crédito, regra de bolso.
 * - PSI: Σ (atual − desenv.) × ln(atual ÷ desenv.) por faixa. Não há documentação oficial de biblioteca; a fórmula e
 *   as faixas de leitura (0,1 e 0,25) são regra de bolso do mercado, como no cartão `credito-psi` de
 *   content/entrevista/tecnicas.yaml (fonte: arXiv:2303.01227).
 */

export interface ClienteScore { score: number; mau: 0 | 1 }
export interface Matriz { vp: number; fp: number; vn: number; fn: number }
export interface Custos { fn: number; fp: number }

/** Limiar que recusa todo mundo (score máximo 1000 + 1). */
export const LIMIAR_MAX = 1001;

/** Quantos maus e bons têm cada score (índice 0 a 1000). */
function contagens(cs: readonly ClienteScore[]): { maus: number[]; bons: number[]; totalMaus: number; totalBons: number } {
  const maus = new Array<number>(LIMIAR_MAX).fill(0);
  const bons = new Array<number>(LIMIAR_MAX).fill(0);
  for (const c of cs) {
    if (!Number.isInteger(c.score) || c.score < 0 || c.score > 1000) throw new Error(`score fora de 0 a 1000: ${c.score}`);
    if (c.mau) maus[c.score]++; else bons[c.score]++;
  }
  const soma = (a: number[]) => a.reduce((s, x) => s + x, 0);
  return { maus, bons, totalMaus: soma(maus), totalBons: soma(bons) };
}

/**
 * Maus e bons recusados em cada limiar L (score < L), para L de 0 a LIMIAR_MAX: tudo o que depende do limiar sai
 * daqui sem percorrer a carteira de novo.
 */
export function recusadosPorLimiar(cs: readonly ClienteScore[]): { maus: number[]; bons: number[]; totalMaus: number; totalBons: number } {
  const c = contagens(cs);
  const maus = [0], bons = [0];
  for (let s = 0; s <= 1000; s++) { maus.push(maus[s] + c.maus[s]); bons.push(bons[s] + c.bons[s]); }
  return { maus, bons, totalMaus: c.totalMaus, totalBons: c.totalBons };
}

function matrizDe(r: ReturnType<typeof recusadosPorLimiar>, limiar: number): Matriz {
  const l = Math.max(0, Math.min(LIMIAR_MAX, Math.round(limiar)));
  const vp = r.maus[l], fp = r.bons[l];
  return { vp, fp, vn: r.totalBons - fp, fn: r.totalMaus - vp };
}

/** Matriz de confusão no limiar: recusa (prevê mau) quem tem score abaixo dele. */
export function matrizDeConfusao(cs: readonly ClienteScore[], limiar: number): Matriz {
  return matrizDe(recusadosPorLimiar(cs), limiar);
}

/** Dos recusados, quantos eram maus de fato. null sem nenhum recusado. */
export const precisao = (m: Matriz): number | null => (m.vp + m.fp === 0 ? null : m.vp / (m.vp + m.fp));
/** Dos maus, quantos o limiar pegou. null sem nenhum mau. */
export const recall = (m: Matriz): number | null => (m.vp + m.fn === 0 ? null : m.vp / (m.vp + m.fn));
export const acuracia = (m: Matriz): number => (m.vp + m.vn) / (m.vp + m.fp + m.vn + m.fn);

/** Perda: cada FN (mau aprovado) custa `custos.fn`, cada FP (bom recusado) custa `custos.fp`. */
export const perda = (m: Matriz, custos: Custos): number => m.fn * custos.fn + m.fp * custos.fp;

/** Perda em cada limiar de 0 a LIMIAR_MAX (índice = limiar). */
export function perdaPorLimiar(cs: readonly ClienteScore[], custos: Custos): number[] {
  const r = recusadosPorLimiar(cs);
  return Array.from({ length: LIMIAR_MAX + 1 }, (_, l) => perda(matrizDe(r, l), custos));
}

/** Limiar de menor perda; no empate, o menor limiar (aprova mais gente com a mesma perda). */
export function limiarOtimo(cs: readonly ClienteScore[], custos: Custos): { limiar: number; perda: number } {
  const curva = perdaPorLimiar(cs, custos);
  let melhor = 0;
  for (let l = 1; l < curva.length; l++) if (curva[l] < curva[melhor]) melhor = l;
  return { limiar: melhor, perda: curva[melhor] };
}

/** Pares (mau, bom): concordante quando o mau tem score menor; empate quando os scores são iguais. Conta par a par. */
export function paresConcordantes(cs: readonly ClienteScore[]): { concordantes: number; empates: number; total: number } {
  const maus = cs.filter((c) => c.mau).map((c) => c.score);
  const bons = cs.filter((c) => !c.mau).map((c) => c.score);
  let concordantes = 0, empates = 0;
  for (const m of maus) for (const b of bons) { if (m < b) concordantes++; else if (m === b) empates++; }
  return { concordantes, empates, total: maus.length * bons.length };
}

/**
 * AUC pela estatística de Mann-Whitney: chance de, sorteando um mau e um bom, o mau ter score menor (empate vale
 * meio). Conta pelos scores acumulados, sem percorrer os pares (a carteira tem milhões deles).
 */
export function auc(cs: readonly ClienteScore[]): number {
  const c = contagens(cs);
  if (c.totalMaus === 0 || c.totalBons === 0) throw new Error('AUC pede ao menos um mau e um bom');
  let bonsAcima = c.totalBons, u = 0;
  for (let s = 0; s <= 1000; s++) {
    bonsAcima -= c.bons[s];
    u += c.maus[s] * (bonsAcima + 0.5 * c.bons[s]);
  }
  return u / (c.totalMaus * c.totalBons);
}

export interface PontoRoc { fpr: number; tpr: number }

/** ROC: para cada limiar de 0 a LIMIAR_MAX, FPR = bons recusados ÷ bons e TPR (recall) = maus recusados ÷ maus. */
export function curvaRoc(cs: readonly ClienteScore[]): PontoRoc[] {
  const r = recusadosPorLimiar(cs);
  const pontos: PontoRoc[] = [];
  for (let l = 0; l <= LIMIAR_MAX; l++) {
    const p = { fpr: r.bons[l] / r.totalBons, tpr: r.maus[l] / r.totalMaus };
    const ult = pontos[pontos.length - 1];
    if (!ult || ult.fpr !== p.fpr || ult.tpr !== p.tpr) pontos.push(p);
  }
  return pontos;
}

/** Área sob uma ROC pela regra dos trapézios. */
export function aucPorTrapezios(roc: readonly PontoRoc[]): number {
  let a = 0;
  for (let i = 1; i < roc.length; i++) a += (roc[i].fpr - roc[i - 1].fpr) * (roc[i].tpr + roc[i - 1].tpr) / 2;
  return a;
}

export interface PontoKs { score: number; maus: number; bons: number }

/** Distribuições acumuladas (fração com score ≤ s) de maus e de bons, em cada score que aparece na carteira. */
export function curvaKs(cs: readonly ClienteScore[]): PontoKs[] {
  const c = contagens(cs);
  const pontos: PontoKs[] = [];
  let m = 0, b = 0;
  for (let s = 0; s <= 1000; s++) {
    if (c.maus[s] + c.bons[s] === 0) continue;
    m += c.maus[s]; b += c.bons[s];
    pontos.push({ score: s, maus: m / c.totalMaus, bons: b / c.totalBons });
  }
  return pontos;
}

/** KS: maior distância entre as acumuladas de maus e de bons, e o primeiro score em que ela acontece. */
export function ks(cs: readonly ClienteScore[]): { ks: number; score: number } {
  let melhor = { ks: -1, score: 0 };
  for (const p of curvaKs(cs)) {
    const d = Math.abs(p.maus - p.bons);
    if (d > melhor.ks + 1e-12) melhor = { ks: d, score: p.score };
  }
  return melhor;
}

/**
 * Bordas das faixas por quantis de uma base (a de desenvolvimento): k faixas com a mesma fração de clientes. A faixa i
 * vai de bordas[i − 1] (inclusive) até bordas[i] (exclusive); a primeira começa em 0 e a última vai até 1000.
 */
export function faixasPorQuantis(scores: readonly number[], k: number): number[] {
  const ord = [...scores].sort((a, b) => a - b);
  const bordas: number[] = [];
  for (let i = 1; i < k; i++) {
    const b = ord[Math.floor((i * ord.length) / k)];
    if (bordas.length === 0 || b > bordas[bordas.length - 1]) bordas.push(b);
  }
  return bordas;
}

/** Fração dos scores em cada faixa (bordas de faixasPorQuantis). */
export function distribuicaoNasFaixas(scores: readonly number[], bordas: readonly number[]): number[] {
  const n = new Array<number>(bordas.length + 1).fill(0);
  for (const s of scores) {
    let i = 0;
    while (i < bordas.length && s >= bordas[i]) i++;
    n[i]++;
  }
  return n.map((x) => x / scores.length);
}

/**
 * PSI entre a distribuição da base de desenvolvimento e a atual (frações por faixa, mesmas faixas): soma de
 * (atual − desenv.) × ln(atual ÷ desenv.). Faixa vazia quebra o ln: junte faixas antes.
 */
export function psi(desenv: readonly number[], atual: readonly number[]): { total: number; faixas: number[] } {
  if (desenv.length !== atual.length) throw new Error('PSI pede as mesmas faixas nas duas bases');
  if ([...desenv, ...atual].some((x) => x <= 0)) throw new Error('PSI com faixa vazia: junte faixas antes de calcular');
  const faixas = desenv.map((d, i) => (atual[i] - d) * Math.log(atual[i] / d));
  return { total: faixas.reduce((s, x) => s + x, 0), faixas };
}

/**
 * AUC para valores quaisquer (não só scores inteiros), pela soma dos postos de Mann-Whitney: com os valores em ordem
 * crescente e empates no posto médio, U = soma dos postos dos bons − nBons × (nBons + 1) ÷ 2 conta os pares (mau, bom)
 * com o mau no valor menor; AUC = U ÷ (nMaus × nBons). Valor menor = mais risco, como no score.
 */
export function aucDeValores(valores: readonly number[], maus: readonly number[]): number {
  const idx = valores.map((v, i) => ({ v, mau: maus[i] })).sort((a, b) => a.v - b.v);
  let somaPostosBons = 0, nBons = 0;
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j < idx.length && idx[j].v === idx[i].v) j++;
    const posto = (i + 1 + j) / 2; // média dos postos i+1 … j
    for (let k = i; k < j; k++) if (!idx[k].mau) { somaPostosBons += posto; nBons++; }
    i = j;
  }
  const nMaus = idx.length - nBons;
  if (nMaus === 0 || nBons === 0) throw new Error('AUC pede ao menos um mau e um bom');
  return (somaPostosBons - (nBons * (nBons + 1)) / 2) / (nMaus * nBons);
}

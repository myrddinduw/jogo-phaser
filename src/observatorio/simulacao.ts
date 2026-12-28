/**
 * Lógica pura do Observatório: simulações com semente (mesma semente, mesmo resultado) e os testes de hipótese.
 * Fontes conferidas:
 * - Teste z de duas proporções com a proporção agrupada: NIST/SEMATECH e-Handbook of Statistical Methods, seção 7.3.3
 *   ("How can we determine whether two processes produce the same proportion of defectives?").
 * - Teste por embaralhamento dos rótulos (randomização): OpenIntro Statistics, 4ª edição, seção 2.3 (estudo de caso
 *   com randomização); variabilidade da proporção amostral e teorema central do limite: seção 5.1.
 */
import { criarRng, type Rng } from '../aptidao/comum';
import { pBilateral } from './normal';

/** Sal de cada sorteio, para os experimentos não repetirem a mesma sequência com a mesma semente. */
const SAL = { falsos: 0x0b5e1, estimativas: 0x0b5e2, populacao: 0x0b5e3, medias: 0x0b5e4, permutacao: 0x0b5e5 } as const;

/** Quantos sucessos em n tentativas com chance `taxa` (soma de n sorteios). */
function binomial(r: Rng, n: number, taxa: number): number {
  let x = 0;
  for (let i = 0; i < n; i++) if (r() < taxa) x++;
  return x;
}

export interface ResultadoTesteZ { p1: number; p2: number; diferenca: number; pAgrupada: number; erroPadrao: number; z: number; pValor: number }

/** z = (p̂1 − p̂2) / √(p̂(1 − p̂)(1/n1 + 1/n2)), com p̂ = (x1 + x2)/(n1 + n2); p-valor bilateral pela normal. */
export function testeZDuasProporcoes(x1: number, n1: number, x2: number, n2: number): ResultadoTesteZ {
  const p1 = x1 / n1, p2 = x2 / n2, pAgrupada = (x1 + x2) / (n1 + n2);
  const erroPadrao = Math.sqrt(pAgrupada * (1 - pAgrupada) * (1 / n1 + 1 / n2));
  const diferenca = p1 - p2;
  const z = erroPadrao === 0 ? 0 : diferenca / erroPadrao;
  return { p1, p2, diferenca, pAgrupada, erroPadrao, z, pValor: erroPadrao === 0 ? 1 : pBilateral(z) };
}

export interface ResultadoFalsos { pValores: number[]; positivos: number; fracao: number }

/** `repeticoes` campanhas em que os dois grupos (n clientes cada) têm a mesma taxa: toda "vitória" é acaso. */
export function simularFalsosPositivos(seed: number, o: { repeticoes: number; n: number; taxa: number }): ResultadoFalsos {
  const r = criarRng(seed, SAL.falsos);
  const pValores: number[] = [];
  for (let k = 0; k < o.repeticoes; k++) {
    pValores.push(testeZDuasProporcoes(binomial(r, o.n, o.taxa), o.n, binomial(r, o.n, o.taxa), o.n).pValor);
  }
  const positivos = pValores.filter((p) => p < 0.05).length;
  return { pValores, positivos, fracao: positivos / o.repeticoes };
}

/** Taxa de aceite estimada em `repeticoes` amostras de n clientes, com taxa verdadeira `taxa`. */
export function simularEstimativas(seed: number, o: { n: number; repeticoes: number; taxa: number }): number[] {
  const r = criarRng(seed * 7919 + o.n, SAL.estimativas);
  return Array.from({ length: o.repeticoes }, () => binomial(r, o.n, o.taxa) / o.n);
}

/** Quantil pela posição arredondada na lista ordenada. */
function quantil(ordenados: readonly number[], q: number): number {
  return ordenados[Math.min(ordenados.length - 1, Math.max(0, Math.round(q * (ordenados.length - 1))))];
}

/** Faixa que deixa (1 − nivel)/2 dos valores de cada lado. */
export function faixaCentral(xs: readonly number[], nivel: number): [number, number] {
  const o = [...xs].sort((a, b) => a - b);
  const cauda = (1 - nivel) / 2;
  return [quantil(o, cauda), quantil(o, 1 - cauda)];
}

/**
 * Valores de compra simulados, assimétricos como os de verdade (muitas compras pequenas, poucas grandes):
 * log-normal com mediana de R$ 80 (e^ln80) e σ = 0,8, em centavos inteiros.
 */
export function populacaoAssimetrica(seed: number, tamanho: number): number[] {
  const r = criarRng(seed, SAL.populacao);
  const xs: number[] = [];
  for (let i = 0; i < tamanho; i++) {
    const z = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); // Box-Muller
    xs.push(Math.max(0.01, Math.round(Math.exp(Math.log(80) + 0.8 * z) * 100) / 100));
  }
  return xs;
}

/** Média de `repeticoes` amostras de tamanho n, sorteadas da população com reposição. */
export function mediasDeAmostras(seed: number, pop: readonly number[], n: number, repeticoes: number): number[] {
  const r = criarRng(seed * 104729 + n, SAL.medias);
  return Array.from({ length: repeticoes }, () => {
    let s = 0;
    for (let i = 0; i < n; i++) s += pop[Math.floor(r() * pop.length)];
    return s / n;
  });
}

export const media = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Coeficiente de assimetria g1 = m3 / m2^(3/2): 0 no sino simétrico, positivo com cauda à direita. */
export function assimetria(xs: readonly number[]): number {
  const m = media(xs);
  let m2 = 0, m3 = 0;
  for (const x of xs) { const d = x - m; m2 += d * d; m3 += d * d * d; }
  m2 /= xs.length; m3 /= xs.length;
  return m2 === 0 ? 0 : m3 / m2 ** 1.5;
}

export interface Histograma { limites: number[]; contagens: number[] }

/** `faixas` faixas iguais entre min e max; valor fora entra na faixa da ponta, o máximo entra na última. */
export function histograma(xs: readonly number[], faixas: number, min: number, max: number): Histograma {
  const passo = (max - min) / faixas;
  const contagens = new Array<number>(faixas).fill(0);
  for (const x of xs) contagens[Math.min(faixas - 1, Math.max(0, Math.floor((x - min) / passo)))]++;
  const limites = Array.from({ length: faixas + 1 }, (_, i) => (i === faixas ? max : min + i * passo));
  return { limites, contagens };
}

export interface ResultadoPermutacao { diferencaObservada: number; diferencas: number[]; extremos: number; pValor: number }

/**
 * Teste por permutação: junta os n1 + n2 clientes, embaralha os rótulos de campanha `repeticoes` vezes e vê com que
 * frequência a diferença de taxas sorteada é tão grande quanto a observada (nos dois sentidos).
 */
export function testePermutacao(seed: number, x1: number, n1: number, x2: number, n2: number, repeticoes: number): ResultadoPermutacao {
  const r = criarRng(seed, SAL.permutacao);
  const total = n1 + n2, aceites = x1 + x2;
  const clientes = Array.from({ length: total }, (_, i) => (i < aceites ? 1 : 0));
  const diferencaObservada = x1 / n1 - x2 / n2;
  const limite = Math.abs(diferencaObservada) - 1e-12;
  const diferencas: number[] = [];
  let extremos = 0;
  for (let k = 0; k < repeticoes; k++) {
    let a = 0;
    // Fisher-Yates só nas n1 primeiras posições: elas viram o "grupo 1" desta rodada.
    for (let i = 0; i < n1; i++) {
      const j = i + Math.floor(r() * (total - i));
      const t = clientes[i]; clientes[i] = clientes[j]; clientes[j] = t;
      a += clientes[i];
    }
    const d = a / n1 - (aceites - a) / n2;
    diferencas.push(d);
    if (Math.abs(d) >= limite) extremos++;
  }
  return { diferencaObservada, diferencas, extremos, pValor: extremos / repeticoes };
}

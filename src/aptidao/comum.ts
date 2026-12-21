/** Utilidades compartilhadas pelos geradores da Sala de Testes. */
import { mulberry32 } from '../data/rng';
import type { CategoriaAptidao, Dificuldade, GraficoBarras, Questao, TabelaDados } from './types';

export type Rng = () => number;

/** Rng por categoria: a mesma semente dá sequências diferentes em categorias diferentes. */
export function criarRng(seed: number, sal: number): Rng {
  return mulberry32((Math.imul(seed | 0, 0x9e3779b1) ^ sal) >>> 0);
}

/** Inteiro em [min, max]. */
export const inteiro = (r: Rng, min: number, max: number) => min + Math.floor(r() * (max - min + 1));
export const escolher = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

export function embaralhar<T>(r: Rng, xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Arredonda para evitar lixo de ponto flutuante (1,1 × 1,1 = 1,2100000000000002). */
export const arred = (n: number, casas = 6) => Math.round(n * 10 ** casas) / 10 ** casas;

/** Número em pt-BR: ponto nos milhares, vírgula decimal; `fixo` mantém os zeros das casas decimais. */
export function fmtNum(n: number, casas = 2, fixo = false): string {
  const s = Math.abs(n).toFixed(casas);
  let [int, dec = ''] = s.split('.');
  if (!fixo) dec = dec.replace(/0+$/, '');
  const zero = /^[0.]*$/.test(s);
  int = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 && !zero ? '-' : '') + int + (dec ? `,${dec}` : '');
}

export const fmtReais = (n: number) => `R$ ${fmtNum(n, 2, true)}`;
export const fmtPct = (n: number, casas = 2) => `${fmtNum(n, casas)}%`;

export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** O que cada construtor de questão produz antes de embaralhar as opções. */
export interface Rascunho {
  enunciado: string;
  certa: string;
  /** Em ordem de prioridade: os erros mais típicos primeiro. */
  distratores: string[];
  explicacao: string;
  tabela?: TabelaDados;
  grafico?: GraficoBarras;
  /** Distratores de reserva, se os típicos coincidirem entre si ou com a certa. */
  reserva?: (i: number) => string;
}

/** Monta a Questão: opções distintas (4 ou 5), certa incluída, ordem embaralhada pela semente. */
export function montar(
  categoria: CategoriaAptidao, seed: number, dificuldade: Dificuldade, r: Rng, rasc: Rascunho, n: 4 | 5 = 5,
): Questao {
  const opcoes = [rasc.certa];
  for (const d of rasc.distratores) if (opcoes.length < n && d && !opcoes.includes(d)) opcoes.push(d);
  for (let i = 0; opcoes.length < n; i++) {
    if (!rasc.reserva || i > 500) throw new Error(`${categoria}:${seed}:${dificuldade}: distratores insuficientes`);
    const d = rasc.reserva(i);
    if (d && !opcoes.includes(d)) opcoes.push(d);
  }
  const emb = embaralhar(r, opcoes);
  const q: Questao = {
    id: `${categoria}:${seed}:${dificuldade}`,
    categoria,
    dificuldade,
    enunciado: rasc.enunciado,
    opcoes: emb,
    resposta: emb.indexOf(rasc.certa),
    explicacao: rasc.explicacao,
  };
  if (rasc.tabela) q.tabela = rasc.tabela;
  if (rasc.grafico) q.grafico = rasc.grafico;
  return q;
}

/** Reserva numérica: certa ± 1, ± 2, … formatada. */
export const reservaNumerica = (certa: number, fmt: (n: number) => string, passo = 1) =>
  (i: number) => fmt(certa + (i % 2 === 0 ? 1 : -1) * passo * (Math.floor(i / 2) + 1));

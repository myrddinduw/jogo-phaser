/** Atenção e velocidade: comparar duas listas de códigos e achar as linhas diferentes. */
import { criarRng, embaralhar, escolher, inteiro, montar, type Rascunho, type Rng } from './comum';
import type { Dificuldade, Gerador, TabelaDados } from './types';

/** Números (1 = primeira) das linhas em que as listas diferem. */
export function diferencas(a: string[], b: string[]): number[] {
  return a.map((x, i) => (x === b[i] ? 0 : i + 1)).filter((i) => i > 0);
}

const COLUNAS_COMPARACAO = ['Linha', 'Sistema', 'Planilha'];
/** Tabela de comparação Sistema × Planilha (no celular a tela empilha as duas colunas em cada linha). */
export const ehComparacao = (t: TabelaDados): boolean =>
  t.colunas.length === COLUNAS_COMPARACAO.length && t.colunas.every((c, i) => c === COLUNAS_COMPARACAO[i]);

const tabelaDe = (a: string[], b: string[]): TabelaDados =>
  ({ colunas: [...COLUNAS_COMPARACAO], linhas: a.map((x, i) => [i + 1, x, b[i]]) });

const linhasTxt = (k: number) => (k === 0 ? 'Nenhuma' : k === 1 ? '1 linha' : `${k} linhas`);
const quaisTxt = (s: number[]) => {
  const o = [...s].sort((x, y) => x - y);
  if (o.length === 0) return 'Nenhuma';
  if (o.length === 1) return `Só a linha ${o[0]}`;
  return `Linhas ${o.slice(0, -1).join(', ')} e ${o[o.length - 1]}`;
};
const detalhe = (a: string[], b: string[], dif: number[]) =>
  dif.length ? dif.map((i) => `linha ${i} (${a[i - 1]} × ${b[i - 1]})`).join(', ') : 'nenhuma linha';

export function rascContagem(a: string[], b: string[]): Rascunho {
  const dif = diferencas(a, b);
  const k = dif.length;
  const certa = linhasTxt(k);
  return {
    enunciado: 'Compare o sistema com a planilha. Quantas linhas têm valores diferentes?',
    certa,
    distratores: [k + 1, k - 1, k + 2, k - 2, k + 3, k + 4].filter((x) => x >= 0).map(linhasTxt),
    explicacao: `Diferem: ${detalhe(a, b, dif)}. Resposta: ${certa}.`,
    tabela: tabelaDe(a, b),
  };
}

export function rascQuais(r: Rng, a: string[], b: string[]): Rascunho {
  const dif = diferencas(a, b);
  const iguais = a.map((_, i) => i + 1).filter((i) => !dif.includes(i));
  const certa = quaisTxt(dif);
  const vizinha = (i: number) => (i < a.length ? i + 1 : i - 1);
  const distr: number[][] = [
    dif.slice(0, -1), // deixou passar uma
    [...dif, escolher(r, iguais)], // marcou uma igual
    [...dif.slice(1), vizinha(dif[0])].filter((x, i, xs) => xs.indexOf(x) === i), // errou a linha
    [...dif.slice(0, -1), escolher(r, iguais)],
    dif.slice(1),
  ];
  return {
    enunciado: 'Compare o sistema com a planilha. Quais linhas têm valores diferentes?',
    certa,
    distratores: distr.map(quaisTxt),
    explicacao: `Diferem: ${detalhe(a, b, dif)}. Resposta: ${certa}.`,
    reserva: (i) => quaisTxt([...dif, iguais[i % iguais.length], iguais[(i + 1) % iguais.length]].filter((x, j, xs) => xs.indexOf(x) === j)),
    tabela: tabelaDe(a, b),
  };
}

const PARECIDOS: Record<string, string> = { 0: '8', 1: '7', 2: '5', 3: '8', 4: '9', 5: '6', 6: '5', 7: '1', 8: '3', 9: '4' };
const dig = (r: Rng, k: number) => Array.from({ length: k }, () => String(inteiro(r, 0, 9))).join('');

/** Muda um dígito do código: troca por qualquer outro (fácil), por um parecido ou inverte dois vizinhos (difícil). */
function mutar(r: Rng, s: string, d: Dificuldade): string {
  const pos = s.split('').map((c, i) => (/\d/.test(c) ? i : -1)).filter((i) => i >= 0);
  for (;;) {
    const i = escolher(r, pos);
    let novo: string;
    if (d === 3 && r() < 0.5) {
      const j = i + 1;
      if (!pos.includes(j) || s[i] === s[j]) continue;
      novo = s.slice(0, i) + s[j] + s[i] + s.slice(j + 1);
    } else {
      const c = d === 1 ? String((Number(s[i]) + inteiro(r, 1, 9)) % 10) : PARECIDOS[s[i]];
      novo = s.slice(0, i) + c + s.slice(i + 1);
    }
    if (novo !== s) return novo;
  }
}

function codigo(r: Rng, d: Dificuldade, formato: number): string {
  if (d === 1) return `${escolher(r, ['AG', 'CC', 'PX', 'TR'])}-${dig(r, 4)}`;
  if (formato === 0) return `***.${dig(r, 3)}.${dig(r, 3)}-**`; // CPF mascarado
  if (formato === 1) return `${dig(r, 4)} / ${dig(r, 5)}-${dig(r, 1)}`; // agência / conta
  return `R$ ${inteiro(r, 1, 99)}.${dig(r, 3)},${dig(r, 2)}`; // valor
}

function sortear(r: Rng, d: Dificuldade): Rascunho {
  const n = d === 1 ? 5 : d === 2 ? 7 : 9;
  const formato = inteiro(r, 0, 2);
  const a: string[] = [];
  while (a.length < n) {
    const c = codigo(r, d, formato);
    if (!a.includes(c)) a.push(c);
  }
  const k = d === 1 ? inteiro(r, 0, 3) : inteiro(r, 1, 3);
  const mudar = new Set(embaralhar(r, a.map((_, i) => i)).slice(0, k));
  const b = a.map((x, i) => (mudar.has(i) ? mutar(r, x, d) : x));
  return d === 1 || r() < 0.4 ? rascContagem(a, b) : rascQuais(r, a, b);
}

export const gerar: Gerador = (seed, dificuldade) => {
  const r = criarRng(seed, 0x7e1 + dificuldade);
  return montar('velocidade', seed, dificuldade, r, sortear(r, dificuldade), 5);
};

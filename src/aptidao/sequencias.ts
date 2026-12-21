/** Sequências numéricas: aritmética, geométrica, intercalada, 2ª ordem e tipo Fibonacci. */
import { criarRng, escolher, fmtNum, inteiro, montar, reservaNumerica, type Rng } from './comum';
import type { Dificuldade, Gerador } from './types';

export interface Seq {
  termos: number[];
  proximo: number;
  /** Erros típicos, do mais provável para o menos. */
  distratores: number[];
  /** Regra em palavras + a conta do próximo termo. */
  regra: string;
}

const f = (n: number) => fmtNum(n, 0);
const sinal = (d: number) => (d >= 0 ? `+ ${f(d)}` : `− ${f(-d)}`);

export function seqAritmetica(a: number, d: number, n: number): Seq {
  const termos = Array.from({ length: n }, (_, i) => a + i * d);
  const ult = termos[n - 1];
  const prox = ult + d;
  return {
    termos,
    proximo: prox,
    // passo aplicado duas vezes; passo errado por 1; passo ignorado na última conta
    distratores: [prox + d, prox + 1, prox - 1, prox + 2 * d],
    regra: `Cada termo é o anterior ${sinal(d)}. Próximo: ${f(ult)} ${sinal(d)} = ${f(prox)}.`,
  };
}

export function seqGeometrica(a: number, q: number, n: number): Seq {
  const termos = Array.from({ length: n }, (_, i) => a * q ** i);
  const ult = termos[n - 1];
  const pen = termos[n - 2];
  const prox = ult * q;
  return {
    termos,
    proximo: prox,
    // tratar como aritmética (somar a última diferença); multiplicar por q+1; aplicar duas vezes
    distratores: [ult + (ult - pen), ult * (q + 1), prox * q, prox - pen],
    regra: `Cada termo é o anterior × ${q}. Próximo: ${f(ult)} × ${q} = ${f(prox)}.`,
  };
}

/** Duas aritméticas alternadas: A0, B0, A1, B1, … (n termos). */
export function seqIntercalada(a: number, da: number, b: number, db: number, n: number): Seq {
  const termos = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? a + (i / 2) * da : b + ((i - 1) / 2) * db));
  const k = Math.floor(n / 2);
  const daVez = n % 2 === 0; // próximo é da sequência A se n é par
  const [ini, passo, outroPasso] = daVez ? [a, da, db] : [b, db, da];
  const prox = ini + k * passo;
  const ultDaVez = prox - passo;
  const ult = termos[n - 1];
  const nomeVez = daVez ? 'ímpares' : 'pares';
  const nomeOutra = daVez ? 'pares' : 'ímpares';
  return {
    termos,
    proximo: prox,
    // continuar a outra sequência; aplicar o passo da outra; seguir o último número
    distratores: [ult + outroPasso, ultDaVez + outroPasso, ult + passo, prox + passo],
    regra: `São duas sequências intercaladas: nas posições ${nomeVez} ${sinal(passo)} a cada passo e nas ${nomeOutra} `
      + `${sinal(outroPasso)}. O próximo termo é da sequência das posições ${nomeVez}: ${f(ultDaVez)} ${sinal(passo)} = ${f(prox)}.`,
  };
}

/** Diferenças de 2ª ordem: as diferenças crescem c a cada passo (d0, d0+c, d0+2c, …). */
export function seqSegundaOrdem(a: number, d0: number, c: number, n: number): Seq {
  const termos = [a];
  for (let i = 1; i < n; i++) termos.push(termos[i - 1] + d0 + (i - 1) * c);
  const ult = termos[n - 1];
  const ultDif = d0 + (n - 2) * c;
  const dif = ultDif + c;
  const prox = ult + dif;
  return {
    termos,
    proximo: prox,
    // repetir a última diferença; aumentar a diferença em dobro; somar a variação só uma vez
    distratores: [ult + ultDif, prox + c, prox + 1, prox - 1],
    regra: `As diferenças entre termos vizinhos (${Array.from({ length: n - 1 }, (_, i) => f(d0 + i * c)).join(', ')}) `
      + `crescem ${f(c)} a cada passo; a próxima diferença é ${f(dif)}. Próximo: ${f(ult)} + ${f(dif)} = ${f(prox)}.`,
  };
}

/** Tipo Fibonacci: cada termo é a soma dos dois anteriores. */
export function seqFibonacci(x0: number, x1: number, n: number): Seq {
  const termos = [x0, x1];
  while (termos.length < n) termos.push(termos[termos.length - 1] + termos[termos.length - 2]);
  const ult = termos[n - 1];
  const pen = termos[n - 2];
  const prox = ult + pen;
  return {
    termos,
    proximo: prox,
    // repetir a última diferença (aritmética local); dobrar; ±1
    distratores: [ult + (ult - pen), ult * 2, prox + 1, prox - 1],
    regra: `Cada termo é a soma dos dois anteriores. Próximo: ${f(pen)} + ${f(ult)} = ${f(prox)}.`,
  };
}

function sortear(r: Rng, d: Dificuldade): Seq {
  if (d === 1) {
    return r() < 0.7
      ? seqAritmetica(inteiro(r, 1, 30), inteiro(r, 2, 9), 5)
      : seqGeometrica(inteiro(r, 1, 5), escolher(r, [2, 3]), 5);
  }
  if (d === 2) {
    const t = escolher(r, ['arit', 'geom', 'inter', 'ordem2'] as const);
    if (t === 'arit') return seqAritmetica(inteiro(r, 20, 120), escolher(r, [-1, 1]) * inteiro(r, 11, 25), 5);
    if (t === 'geom') return seqGeometrica(inteiro(r, 2, 9), escolher(r, [2, 3]), 5);
    if (t === 'inter') return seqIntercalada(inteiro(r, 1, 20), inteiro(r, 2, 6), inteiro(r, 30, 60), -inteiro(r, 2, 6), 7);
    return seqSegundaOrdem(inteiro(r, 1, 20), inteiro(r, 1, 4), inteiro(r, 1, 3), 6);
  }
  const t = escolher(r, ['geom', 'inter', 'ordem2', 'fib'] as const);
  if (t === 'geom') return seqGeometrica(inteiro(r, 2, 7), escolher(r, [3, 4]), 5);
  if (t === 'inter') return seqIntercalada(inteiro(r, 50, 150), escolher(r, [-1, 1]) * inteiro(r, 7, 15), inteiro(r, 100, 300), inteiro(r, 11, 30), 8);
  if (t === 'ordem2') return seqSegundaOrdem(inteiro(r, 10, 80), inteiro(r, 3, 9), inteiro(r, 2, 6), 6);
  return seqFibonacci(inteiro(r, 2, 15), inteiro(r, 3, 20), 7);
}

export const gerar: Gerador = (seed, dificuldade) => {
  const r = criarRng(seed, 0x5e9 + dificuldade);
  const s = sortear(r, dificuldade);
  const certa = f(s.proximo);
  return montar('sequencias', seed, dificuldade, r, {
    enunciado: `Qual número vem a seguir na sequência?\n${s.termos.map(f).join(', ')}, ?`,
    certa,
    distratores: s.distratores.map(f),
    explicacao: `${s.regra} Resposta: ${certa}.`,
    reserva: reservaNumerica(s.proximo, f, 2),
  }, dificuldade === 1 ? 4 : 5);
};

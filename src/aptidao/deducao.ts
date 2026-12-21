/** Dedução por eliminação: 3–4 pessoas em posições ordenadas (dias ou andares), 3–4 pistas, solução única. */
import { criarRng, embaralhar, escolher, montar, type Rng } from './comum';
import type { Dificuldade, Gerador } from './types';

/** Pessoas e valores são índices; os valores são ordenados (0 = primeiro dia / andar mais baixo). */
export type Pista =
  | { tipo: 'eh'; p: number; v: number }
  | { tipo: 'naoEh'; p: number; v: number }
  | { tipo: 'nemNem'; p: number; v: number; v2: number }
  | { tipo: 'antes'; p: number; q: number }
  | { tipo: 'logoDepois'; p: number; q: number }
  | { tipo: 'extremo'; p: number };

export interface Deducao {
  tema: 'dias' | 'andares';
  pessoas: string[];
  valores: string[];
  /** solucao[pessoa] = índice do valor. */
  solucao: number[];
  pistas: Pista[];
}

export function satisfaz(pista: Pista, perm: number[]): boolean {
  const n = perm.length;
  switch (pista.tipo) {
    case 'eh': return perm[pista.p] === pista.v;
    case 'naoEh': return perm[pista.p] !== pista.v;
    case 'nemNem': return perm[pista.p] !== pista.v && perm[pista.p] !== pista.v2;
    case 'antes': return perm[pista.p] < perm[pista.q];
    case 'logoDepois': return perm[pista.p] === perm[pista.q] + 1;
    case 'extremo': return perm[pista.p] !== 0 && perm[pista.p] !== n - 1;
  }
}

function permutacoes(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const resto of permutacoes(n - 1)) {
    for (let i = 0; i <= resto.length; i++) out.push([...resto.slice(0, i), n - 1, ...resto.slice(i)]);
  }
  return out.sort((a, b) => a.join().localeCompare(b.join()));
}
const PERMS = [3, 4].map(permutacoes);
const perms = (n: number) => PERMS[n - 3];

/** Força bruta: todas as distribuições que cumprem todas as pistas. */
export function solucoes(n: number, pistas: Pista[]): number[][] {
  return perms(n).filter((perm) => pistas.every((p) => satisfaz(p, perm)));
}

const TIPOS: Record<Dificuldade, Pista['tipo'][]> = {
  1: ['eh', 'naoEh', 'antes'],
  2: ['eh', 'naoEh', 'nemNem', 'antes', 'extremo'],
  3: ['naoEh', 'nemNem', 'antes', 'logoDepois', 'extremo'],
};

/** Todas as pistas verdadeiras para a solução, dos tipos permitidos. */
function pistasVerdadeiras(sol: number[], tipos: Pista['tipo'][]): Pista[] {
  const n = sol.length;
  const out: Pista[] = [];
  for (let p = 0; p < n; p++) {
    for (let v = 0; v < n; v++) {
      if (tipos.includes('eh') && sol[p] === v) out.push({ tipo: 'eh', p, v });
      if (tipos.includes('naoEh') && sol[p] !== v) out.push({ tipo: 'naoEh', p, v });
      for (let v2 = v + 1; v2 < n; v2++) {
        if (tipos.includes('nemNem') && sol[p] !== v && sol[p] !== v2) out.push({ tipo: 'nemNem', p, v, v2 });
      }
    }
    for (let q = 0; q < n; q++) {
      if (q === p) continue;
      if (tipos.includes('antes') && sol[p] < sol[q]) out.push({ tipo: 'antes', p, q });
      if (tipos.includes('logoDepois') && sol[p] === sol[q] + 1) out.push({ tipo: 'logoDepois', p, q });
    }
    if (tipos.includes('extremo') && sol[p] !== 0 && sol[p] !== n - 1) out.push({ tipo: 'extremo', p });
  }
  return out;
}

const UNARIAS: Pista['tipo'][] = ['eh', 'naoEh', 'nemNem', 'extremo'];

/** Escolhe 3–4 pistas, todas necessárias, que deixam uma única solução. */
function escolherPistas(r: Rng, sol: number[], d: Dificuldade): Pista[] {
  const n = sol.length;
  for (let tentativa = 0; ; tentativa++) {
    const tipos = tentativa < 300 ? TIPOS[d] : [...TIPOS[d], 'eh' as const];
    const pool = embaralhar(r, pistasVerdadeiras(sol, tipos));
    let cand = perms(n);
    let escolhidas: Pista[] = [];
    for (const p of pool) {
      if (escolhidas.filter((e) => e.tipo === 'eh').length && p.tipo === 'eh') continue; // no máximo uma pista direta
      // no máximo uma pista de "não é" por pessoa (evita "X não é A" + "X não é B" soltas)
      if (UNARIAS.includes(p.tipo) && escolhidas.some((e) => UNARIAS.includes(e.tipo) && e.p === p.p)) continue;
      const filtrado = cand.filter((perm) => satisfaz(p, perm));
      if (filtrado.length < cand.length) {
        escolhidas.push(p);
        cand = filtrado;
      }
      if (cand.length === 1) break;
    }
    // tira as redundantes
    for (let i = escolhidas.length - 1; i >= 0; i--) {
      const sem = escolhidas.filter((_, j) => j !== i);
      if (solucoes(n, sem).length === 1) escolhidas = sem;
    }
    if (escolhidas.length >= 3 && escolhidas.length <= 4) return escolhidas;
  }
}

const NOMES = ['Ana', 'Bruno', 'Carla', 'Davi', 'Elisa', 'Fábio', 'Gabi', 'Hugo', 'Iara', 'João', 'Lia', 'Marcos'];
const DIAS = ['segunda', 'terça', 'quarta', 'quinta'];
const ANDARES = ['1º andar', '2º andar', '3º andar', '4º andar'];

export function montarDeducao(seed: number, d: Dificuldade): Deducao {
  const r = criarRng(seed, 0xded + d * 16);
  const n = d === 1 ? 3 : 4;
  const tema = escolher(r, ['dias', 'andares'] as const);
  const pessoas = embaralhar(r, NOMES).slice(0, n).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const valores = (tema === 'dias' ? DIAS : ANDARES).slice(0, n);
  const solucao = embaralhar(r, Array.from({ length: n }, (_, i) => i));
  return { tema, pessoas, valores, solucao, pistas: escolherPistas(r, solucao, d) };
}

function textoPista(p: Pista, m: Deducao): string {
  const X = m.pessoas[p.p];
  const Y = 'q' in p ? m.pessoas[p.q] : '';
  const dia = m.tema === 'dias';
  const val = (v: number) => m.valores[v];
  const curto = (v: number) => val(v).replace(' andar', '');
  switch (p.tipo) {
    case 'eh': return dia ? `O plantão de ${X} é na ${val(p.v)}.` : `${X} trabalha no ${val(p.v)}.`;
    case 'naoEh': return dia ? `O plantão de ${X} não é na ${val(p.v)}.` : `${X} não trabalha no ${val(p.v)}.`;
    case 'nemNem': return dia
      ? `O plantão de ${X} não é na ${val(p.v)} nem na ${val(p.v2)}.`
      : `${X} não trabalha no ${curto(p.v)} nem no ${val(p.v2)}.`;
    case 'antes': return dia ? `${X} fica de plantão antes de ${Y}.` : `${X} trabalha num andar abaixo do de ${Y}.`;
    case 'logoDepois': return dia ? `O plantão de ${X} é no dia seguinte ao de ${Y}.` : `${X} trabalha no andar logo acima do de ${Y}.`;
    case 'extremo': return dia ? `O plantão de ${X} não é no primeiro nem no último dia.` : `${X} não trabalha no andar mais baixo nem no mais alto.`;
  }
}

const textoDistribuicao = (perm: number[], m: Deducao) => m.pessoas.map((p, i) => `${p}: ${m.valores[perm[i]]}`).join(' · ');

export const gerar: Gerador = (seed, dificuldade) => {
  const m = montarDeducao(seed, dificuldade);
  const r = criarRng(seed, 0xded + dificuldade * 16 + 1);
  const n = m.pessoas.length;
  const lista = `${m.pessoas.slice(0, -1).join(', ')} e ${m.pessoas[n - 1]}`;
  const intro = m.tema === 'dias'
    ? `${lista} vão cobrir o plantão da equipe de dados, cada pessoa em um dia diferente, de segunda a ${m.valores[n - 1]}.`
    : `${lista} trabalham em andares diferentes do prédio do banco, do 1º ao ${n}º, uma pessoa por andar.`;
  const pistasTxt = m.pistas.map((p, i) => `${i + 1}. ${textoPista(p, m)}`).join('\n');
  // distratores: as distribuições que quebram menos pistas (as mais enganosas) primeiro
  const quebradas = (perm: number[]) => m.pistas.map((p, i) => (satisfaz(p, perm) ? -1 : i)).filter((i) => i >= 0);
  const outras = embaralhar(r, perms(n).filter((p) => p.join() !== m.solucao.join()))
    .map((perm) => ({ perm, q: quebradas(perm) }))
    .sort((a, b) => a.q.length - b.q.length)
    .slice(0, 4);
  const certa = textoDistribuicao(m.solucao, m);
  const porque = outras.map((o) => `"${textoDistribuicao(o.perm, m)}" quebra a pista ${o.q[0] + 1}`).join('; ');
  return montar('deducao', seed, dificuldade, r, {
    enunciado: `${intro}\nPistas:\n${pistasTxt}\nQual é a distribuição certa?`,
    certa,
    distratores: outras.map((o) => textoDistribuicao(o.perm, m)),
    explicacao: `Testando as possibilidades contra as pistas, só uma cumpre todas: ${certa}. Nas outras opções, ${porque}.`,
  }, 5);
};

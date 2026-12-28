/**
 * Score de crédito SINTÉTICO da Central de Modelos: nenhum cliente, número ou distribuição vem de banco real.
 * Gerado com semente (mulberry32), sempre igual para a mesma semente.
 *
 * - Taxa de maus em torno de 8% (mau = 1: atraso grave na janela de desempenho), plausível para crédito pessoal.
 * - Score de 0 a 1000 (maior = melhor): bons ~ Normal(620, 140), maus ~ Normal(450, 150), cortado em 0 e 1000.
 *   Separação moderada: AUC perto de 0,8 e KS perto de 0,45.
 * - Quatro variáveis candidatas para a etapa do vazamento: renda, tempo de conta e consultas ao CPF (todas na data da
 *   proposta, separação fraca) e "dias em atraso no mês seguinte" (só existe depois da contratação; separa quase
 *   perfeito, porque é quase o próprio alvo).
 * - Safra nova para o PSI: mesma taxa de maus, todo o público com score uns 60 pontos menor.
 */
import { mulberry32 } from '../data/rng';
import { aucDeValores, type ClienteScore, type Custos } from './metricas';

export const SEMENTE_DA_CENTRAL = 14;
export const TAMANHO_DA_CARTEIRA = 2000;
export const TAXA_DE_MAUS = 0.08;

/** Custos fictícios da etapa 2 (em reais): um mau aprovado perde o que foi emprestado; um bom recusado, a margem. */
export const CUSTOS: Custos = { fn: 5000, fp: 800 };

export interface Cliente extends ClienteScore {
  renda: number;
  tempo_conta: number;
  consultas_3m: number;
  atraso_mes_seguinte: number;
}

export type IdVariavel = 'renda' | 'tempo_conta' | 'consultas_3m' | 'atraso_mes_seguinte';

export interface VariavelCandidata {
  id: IdVariavel;
  nome: string;
  /** Quando a informação fica conhecida. */
  quando: string;
  /** `menor`: valor menor = mais risco (como o score); `maior`: valor maior = mais risco. */
  risco: 'menor' | 'maior';
  vaza: boolean;
}

export const VARIAVEIS_CANDIDATAS: readonly VariavelCandidata[] = [
  { id: 'renda', nome: 'Renda declarada na proposta', quando: 'Na data da proposta', risco: 'menor', vaza: false },
  { id: 'tempo_conta', nome: 'Meses de conta no banco', quando: 'Na data da proposta', risco: 'menor', vaza: false },
  { id: 'atraso_mes_seguinte', nome: 'Dias em atraso no mês seguinte', quando: 'Um mês depois da contratação', risco: 'maior', vaza: true },
  { id: 'consultas_3m', nome: 'Consultas ao CPF nos 3 meses anteriores', quando: 'Na data da proposta', risco: 'maior', vaza: false },
];

type Rng = () => number;
/** Normal padrão por Box-Muller. */
function normal(r: Rng): number {
  const u = 1 - r(), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const cortar = (x: number) => Math.max(0, Math.min(1000, Math.round(x)));

function gerar(seed: number, n: number, deslocamento: number, sal: number): Cliente[] {
  const r = mulberry32((Math.imul(seed | 0, 0x9e3779b1) ^ sal) >>> 0);
  const cs: Cliente[] = [];
  for (let i = 0; i < n; i++) {
    const mau = r() < TAXA_DE_MAUS ? 1 : 0;
    const score = cortar(mau ? 450 - deslocamento + 150 * normal(r) : 620 - deslocamento + 140 * normal(r));
    const renda = Math.round(Math.exp(8.1 - 0.25 * mau + 0.6 * normal(r)) / 10) * 10;
    const tempo_conta = Math.max(0, Math.round(60 - 14 * mau + 30 * normal(r)));
    let consultas_3m = 0;
    const media = mau ? 2.2 : 1.2;
    // Poisson pela contagem de chegadas: soma exponenciais até passar de 1.
    for (let t = -Math.log(1 - r()) / media; t < 1; t += -Math.log(1 - r()) / media) consultas_3m++;
    const atraso_mes_seguinte = mau ? (r() < 0.95 ? 5 + Math.floor(r() * 86) : 0) : (r() < 0.02 ? 1 + Math.floor(r() * 10) : 0);
    cs.push({ score, mau, renda, tempo_conta, consultas_3m, atraso_mes_seguinte });
  }
  return cs;
}

/** Carteira de desenvolvimento do modelo (a base em que o score foi construído). */
export function gerarCarteira(seed: number, n = TAMANHO_DA_CARTEIRA): Cliente[] {
  return gerar(seed, n, 0, 0x14a);
}

/** Safra nova (clientes que chegaram depois): público com score menor, para a etapa de estabilidade. */
export function gerarSafraNova(seed: number, n = TAMANHO_DA_CARTEIRA): Cliente[] {
  return gerar(seed, n, 60, 0x14b);
}

/** AUC de uma variável sozinha, já virada para o lado do risco (0,5 = não separa nada). */
export function aucDaVariavel(cs: readonly Cliente[], id: IdVariavel): number {
  const v = VARIAVEIS_CANDIDATAS.find((x) => x.id === id);
  if (!v) throw new Error(`variável desconhecida: ${id}`);
  return aucDeValores(cs.map((c) => (v.risco === 'menor' ? c[id] : -c[id])), cs.map((c) => c.mau));
}

/**
 * Esteira do Pipeline (lógica pura): um cartão por etapa da missão, com o que já foi feito, a etapa atual e as
 * pendentes. A etapa atual vem da etapa guardada no aparelho (etapaGuardada/ouvirEtapas em src/ui/etapas.ts): o
 * Pipeline não tem estado próprio, então fechar e reabrir por outro caminho mostra a mesma etapa.
 */
import type { Case } from '../../content/schema';
import { comoAbrirMissoes, missoesAbertas } from '../../progress/carreira';
import type { Progress } from '../../progress/model';
import { etapaInicial, etapasDoCaso } from '../../ui/etapas';

export type EstadoCartao = 'feita' | 'atual' | 'pendente';
export interface CartaoEsteira { n: number; titulo: string; especie: 'Consulta' | 'Decisão'; estado: EstadoCartao }

export function esteiraDaMissao(m: Case, etapaAtual: number, resolvida: boolean): CartaoEsteira[] {
  const etapas = etapasDoCaso(m);
  const atual = etapaInicial(etapaAtual, etapas.length);
  return etapas.map((e, i) => ({
    n: i + 1,
    titulo: e.titulo ?? `Etapa ${i + 1}`,
    especie: e.tipo === 'escolha' ? 'Decisão' : 'Consulta',
    estado: resolvida || i < atual ? 'feita' : i === atual ? 'atual' : 'pendente',
  }));
}

export type EstadoDoPipeline =
  | { tipo: 'missao'; missao: Case } | { tipo: 'trancada'; texto: string; fracao: number } | { tipo: 'desconhecida' };

/**
 * O que o Pipeline mostra para a missão pedida: id desconhecido → "Missão não encontrada."; Portal ainda fechado →
 * o que falta (pela fase da carreira, sem depender da conversa de promoção); aberto → a missão.
 */
export function estadoDoPipeline(id: string, p: Progress, cases: Case[], missoes: Case[]): EstadoDoPipeline {
  const missao = missoes.find((x) => x.id === id && x.missao);
  if (!missao) return { tipo: 'desconhecida' };
  if (!missoesAbertas(p, cases)) {
    const { texto, fracao } = comoAbrirMissoes(p, cases);
    return { tipo: 'trancada', texto, fracao };
  }
  return { tipo: 'missao', missao };
}

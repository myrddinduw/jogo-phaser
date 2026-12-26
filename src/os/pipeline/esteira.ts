/**
 * Esteira do Pipeline (lógica pura): um cartão por etapa da missão, com o que já foi feito, a etapa atual e as
 * pendentes. A etapa atual vem da etapa guardada no aparelho (etapaGuardada/ouvirEtapas em src/ui/etapas.ts): o
 * Pipeline não tem estado próprio, então fechar e reabrir por outro caminho mostra a mesma etapa. O que mostrar para
 * o id pedido (missão, trancada ou desconhecida) é a mesma decisão da tela do site: estadoDaTelaDeMissao.
 * Missão resolvida: sem etapa guardada (acabou de resolver) fica toda feita; com etapa guardada (quem joga está
 * rejogando: a CaseScreen guarda a etapa desde o começo da rejogada) a esteira segue a etapa, como numa não resolvida.
 */
import type { Case } from '../../content/schema';
import { etapaInicial, etapasDoCaso } from '../../ui/etapas';

export type EstadoCartao = 'feita' | 'atual' | 'pendente';
export interface CartaoEsteira { n: number; titulo: string; especie: 'Consulta' | 'Decisão'; estado: EstadoCartao }

export function esteiraDaMissao(m: Case, etapaAtual: number | undefined, resolvida: boolean): CartaoEsteira[] {
  const etapas = etapasDoCaso(m);
  const atual = etapaInicial(etapaAtual, etapas.length);
  const toda = resolvida && etapaAtual === undefined;
  return etapas.map((e, i) => ({
    n: i + 1,
    titulo: e.titulo ?? `Etapa ${i + 1}`,
    especie: e.tipo === 'escolha' ? 'Decisão' : 'Consulta',
    estado: toda || i < atual ? 'feita' : i === atual ? 'atual' : 'pendente',
  }));
}

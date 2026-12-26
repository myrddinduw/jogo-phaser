/**
 * Resumo das missões de dados (Portal de Dados) para as listas do site, do celular e do AuroraOS. As missões são uma
 * trilha própria (content/missoes, fora de allCases()); o estado e as estrelas vêm do registro de cada uma no progresso.
 */
import { isMobileFriendly, type Ambiente, type Case } from '../content/schema';
import { stars, type Progress } from './model';

export interface ResumoMissao {
  id: string; ordem: number; titulo: string; chamado: string; remetente: string; ambiente: Ambiente;
  etapas: number; estado: 'nova' | 'resolvida'; estrelas: 0 | 1 | 2 | 3;
  /** No celular (modo leve), a missão tem etapa de SQL e fica para o computador. */
  paraComputador: boolean;
}

/** As missões em ordem, com estado e estrelas; `light` = modo leve (celular). Caso sem `missao` fica de fora. */
export function resumoDasMissoes(p: Progress, missoes: Case[], light: boolean): ResumoMissao[] {
  return missoes
    .filter((m): m is Case & { missao: NonNullable<Case['missao']> } => !!m.missao)
    .sort((a, b) => a.ordem - b.ordem)
    .map((m) => {
      const rec = p.records[m.id];
      return {
        id: m.id, ordem: m.ordem, titulo: m.titulo, chamado: m.missao.chamado, remetente: m.missao.remetente, ambiente: m.missao.ambiente,
        etapas: m.etapas?.length ?? 1, estado: rec?.solved ? 'resolvida' : 'nova', estrelas: stars(rec),
        paraComputador: light && !isMobileFriendly(m),
      };
    });
}

/** A primeira missão nova que dá para jogar neste aparelho, ou null. */
export function proximaMissao(p: Progress, missoes: Case[], light: boolean): ResumoMissao | null {
  return resumoDasMissoes(p, missoes, light).find((m) => m.estado === 'nova' && !m.paraComputador) ?? null;
}

import type { Route } from '../../app/router';

/** Tipos de janela do AuroraOS. Cada um vira `src/os/apps/<tipo>.tsx` (Onda B). */
export const TIPOS_JANELA = ['correio', 'terminal', 'arquivos', 'manual', 'agenda', 'rh', 'predio', 'relatorio', 'perfil', 'nivelamento', 'promocao', 'portal', 'pipeline', 'servidor', 'modelos', 'observatorio', 'caderno', 'paineis'] as const;
export type TipoJanela = (typeof TIPOS_JANELA)[number];
/** Encaixe em frações da mesa (nunca px guardados): tela cheia ou meia tela. */
export type Encaixe = 'max' | 'esquerda' | 'direita';
export interface ParamsJanela { caso?: string; andar?: number; item?: string; distrito?: number; conceito?: string; tabela?: string; rota?: Route; missao?: string; pasta?: 'revisao-codigo' }
export interface Janela { tipo: TipoJanela; encaixe: Encaixe; minimizada: boolean; params: ParamsJanela }
/** Janelas na ordem de empilhamento: a última é a do topo. `focada` é sempre a mais alta que não está minimizada. */
export interface EstadoJanelas { janelas: Janela[]; focada: TipoJanela | null }
export type AcaoJanela =
  | { tipo: 'abrir'; janela: TipoJanela; params?: ParamsJanela }
  | { tipo: 'focar' | 'fechar' | 'minimizar'; janela: TipoJanela }
  | { tipo: 'encaixar'; janela: TipoJanela; encaixe: Encaixe }
  | { tipo: 'alternar' } | { tipo: 'fecharFocada' } | { tipo: 'encaixarFocada'; encaixe: Encaixe };
export interface PropsConteudoJanela {
  /** {} quando não há. */
  params: ParamsJanela;
  /** Abre ou foca outra janela (ou a própria com novos params). */
  abrir: (janela: TipoJanela, params?: ParamsJanela) => void;
  fechar: () => void;
  ativa: boolean;
}

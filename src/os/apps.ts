import { TIPOS_JANELA, type Encaixe, type TipoJanela } from './janelas/tipos';

/** `soComMissoes`: o ícone só aparece na mesa com o Portal de Dados aberto (missoesAbertas). */
export interface DefApp { titulo: string; icone: string; naMesa: boolean; encaixe: Encaixe; soComMissoes?: true }

/** Os apps do AuroraOS. `naMesa` falso: a janela só abre por outro caminho (convite do nivelamento, aviso da promoção). */
export const APPS: Record<TipoJanela, DefApp> = {
  correio: { titulo: 'Correio interno', icone: '✉️', naMesa: true, encaixe: 'max' },
  terminal: { titulo: 'Terminal SQL', icone: '🖥️', naMesa: true, encaixe: 'max' },
  arquivos: { titulo: 'Arquivos', icone: '🗂️', naMesa: true, encaixe: 'max' },
  manual: { titulo: 'Manual do Analista', icone: '📘', naMesa: true, encaixe: 'max' },
  agenda: { titulo: 'Agenda', icone: '📅', naMesa: true, encaixe: 'max' },
  rh: { titulo: 'Intranet RH', icone: '🧭', naMesa: true, encaixe: 'max' },
  predio: { titulo: 'Prédio Aurora', icone: '🏢', naMesa: true, encaixe: 'max' },
  relatorio: { titulo: 'Relatório do expediente', icone: '📊', naMesa: true, encaixe: 'max' },
  perfil: { titulo: 'Meu crachá', icone: '🪪', naMesa: true, encaixe: 'max' },
  nivelamento: { titulo: 'Nivelamento', icone: '🎯', naMesa: false, encaixe: 'max' },
  promocao: { titulo: 'Conversa com a gerência', icone: '💼', naMesa: false, encaixe: 'max' },
  portal: { titulo: 'Portal de Dados', icone: '🗄️', naMesa: true, encaixe: 'max', soComMissoes: true },
  pipeline: { titulo: 'Pipeline', icone: '🔀', naMesa: true, encaixe: 'max', soComMissoes: true },
  servidor: { titulo: 'Servidor de dados', icone: '🖧', naMesa: true, encaixe: 'max', soComMissoes: true },
  modelos: { titulo: 'Central de Modelos', icone: '📈', naMesa: true, encaixe: 'max' },
  observatorio: { titulo: 'Observatório', icone: '🔭', naMesa: true, encaixe: 'max' },
  caderno: { titulo: 'Caderno', icone: '📓', naMesa: true, encaixe: 'max' },
  paineis: { titulo: 'Painéis', icone: '🧩', naMesa: true, encaixe: 'max' },
};

/** Ícones da mesa, na ordem de TIPOS_JANELA: os `naMesa`, sem os `soComMissoes` enquanto o Portal está fechado. */
export function appsDaMesa(missoes: boolean): TipoJanela[] {
  return TIPOS_JANELA.filter((t) => APPS[t].naMesa && (missoes || !APPS[t].soComMissoes));
}

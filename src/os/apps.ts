import type { Encaixe, TipoJanela } from './janelas/tipos';

export interface DefApp { titulo: string; icone: string; naMesa: boolean; encaixe: Encaixe }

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
};

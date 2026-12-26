import type { AcaoJanela } from './tipos';

export interface Tecla { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }
export type AcaoAtalho = AcaoJanela | { tipo: 'focarBarra' };

/**
 * Teclas do AuroraOS: só a família Ctrl+F* e F6 sozinho. Tudo o mais (Ctrl+Enter, Ctrl+A, Tab, setas…) fica com o
 * editor e os campos de texto: devolve null e a casca não chama preventDefault.
 */
export function acaoDoAtalho(t: Tecla): AcaoAtalho | null {
  if (t.altKey || t.shiftKey || t.metaKey) return null;
  if (!t.ctrlKey) return t.key === 'F6' ? { tipo: 'focarBarra' } : null;
  switch (t.key) {
    case 'F6': return { tipo: 'alternar' };
    case 'F4': return { tipo: 'fecharFocada' };
    case 'F7': return { tipo: 'encaixarFocada', encaixe: 'esquerda' };
    case 'F8': return { tipo: 'encaixarFocada', encaixe: 'direita' };
    case 'F10': return { tipo: 'encaixarFocada', encaixe: 'max' };
    default: return null;
  }
}

export const ATALHOS: readonly { teclas: string; descricao: string }[] = [
  { teclas: 'Ctrl+F6', descricao: 'Alternar entre as janelas abertas' },
  { teclas: 'Ctrl+F4', descricao: 'Fechar a janela ativa' },
  { teclas: 'Ctrl+F7', descricao: 'Encaixar a janela ativa à esquerda' },
  { teclas: 'Ctrl+F8', descricao: 'Encaixar a janela ativa à direita' },
  { teclas: 'Ctrl+F10', descricao: 'Maximizar a janela ativa' },
  { teclas: 'F6', descricao: 'Ir para a barra de tarefas' },
];

/** Tab preso na janela ativa: o próximo índice focável, dando a volta nas duas direções. Sem focáveis: -1. */
export function proximoFoco(indice: number, total: number, voltar: boolean): number {
  if (total <= 0) return -1;
  if (indice < 0 || indice >= total) return voltar ? total - 1 : 0;
  return (indice + (voltar ? -1 : 1) + total) % total;
}

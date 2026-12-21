import { useEffect, useState } from 'react';
import { safeStorage } from '../progress/store';

export type Modo = 'auto' | 'leve' | 'completo';
const KEY = 'detetive.modo';
export const LARGURA_LEVE = 700;

export function getModo(): Modo {
  const v = safeStorage().getItem(KEY);
  return v === 'leve' || v === 'completo' ? v : 'auto';
}
export function setModo(m: Modo): void {
  try { safeStorage().setItem(KEY, m); } catch { /* ignora */ }
  window.dispatchEvent(new Event('detetive-modo'));
}

/** true = versão leve (celular): sem DuckDB nem Phaser. No automático, decide pela largura da tela. */
export function modoLeve(m: Modo, largura: number): boolean {
  return m === 'leve' || (m === 'auto' && largura < LARGURA_LEVE);
}

/**
 * Escuta só a escolha de modo feita pela pessoa (evento 'detetive-modo'), não o resize: girar o celular passa a
 * largura de 700 e trocaria o modo no meio do uso, perdendo o que estava na tela.
 */
export function escutarEscolhaDeModo(alvo: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, aoMudar: () => void): () => void {
  alvo.addEventListener('detetive-modo', aoMudar);
  return () => alvo.removeEventListener('detetive-modo', aoMudar);
}

/** Decide o modo uma vez, ao abrir, e de novo só quando a pessoa escolhe outro modo. */
export function useLightMode(): boolean {
  const calc = () => modoLeve(getModo(), window.innerWidth);
  const [light, setLight] = useState(calc);
  useEffect(() => escutarEscolhaDeModo(window, () => setLight(calc())), []);
  return light;
}

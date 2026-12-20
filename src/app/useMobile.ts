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

/** true = versão leve (celular): sem DuckDB nem Phaser. */
export function useLightMode(): boolean {
  const calc = () => { const m = getModo(); return m === 'leve' || (m === 'auto' && window.innerWidth < LARGURA_LEVE); };
  const [light, setLight] = useState(calc);
  useEffect(() => {
    const on = () => setLight(calc());
    window.addEventListener('resize', on);
    window.addEventListener('detetive-modo', on);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('detetive-modo', on); };
  }, []);
  return light;
}

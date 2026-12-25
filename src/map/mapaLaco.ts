/**
 * Regras puras do mapa: quando a animação fica ligada e quando o laço do Phaser precisa rodar.
 * O mapa é estático; o laço só roda para a animação ou para desenhar os primeiros quadros ("aquecendo").
 */

type KV = Pick<Storage, 'getItem' | 'setItem'>;
export type PrefAnimacao = 'pausado' | 'animado';
export const PREF_ANIMACAO_KEY = 'detetive.mapa.animacao';

/** Sem escolha guardada, segue prefers-reduced-motion; a escolha de quem joga (botão do mapa) vence. */
export function animacaoLigada(reduzirMovimento: boolean, pref: PrefAnimacao | null): boolean {
  if (pref === 'pausado') return false;
  if (pref === 'animado') return true;
  return !reduzirMovimento;
}

export function lerPreferenciaAnimacao(storage: KV): PrefAnimacao | null {
  try {
    const v = storage.getItem(PREF_ANIMACAO_KEY);
    return v === 'pausado' || v === 'animado' ? v : null;
  } catch {
    return null;
  }
}

export function guardarPreferenciaAnimacao(pref: PrefAnimacao, storage: KV): void {
  try { storage.setItem(PREF_ANIMACAO_KEY, pref); } catch { /* sem armazenamento */ }
}

export interface EstadoLaco { montado: boolean; visivel: boolean; animando: boolean; aquecendo: boolean }

/** O laço roda montado e (aquecendo, ou visível com animação). Fora da vista ou parado, dorme. */
export function lacoDeveRodar(e: EstadoLaco): boolean {
  if (!e.montado) return false;
  return e.aquecendo || (e.visivel && e.animando);
}

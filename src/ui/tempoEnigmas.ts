/**
 * Tempo dos enigmas cronometrados (WCAG 2.2.1 Ajustável por tempo): normal, dobro ou sem limite. A escolha fica no
 * Perfil e vale para o componente Timer (exceto onde o tempo faz parte do treino, como a resposta de 2 minutos).
 */
type KV = Pick<Storage, 'getItem' | 'setItem'>;
export type TempoEnigmas = 'normal' | 'dobro' | 'sem-limite';
export const TEMPO_KEY = 'detetive.tempoEnigmas';

export const OPCOES_TEMPO: { id: TempoEnigmas; rotulo: string }[] = [
  { id: 'normal', rotulo: 'Normal' },
  { id: 'dobro', rotulo: 'Tempo dobrado' },
  { id: 'sem-limite', rotulo: 'Sem limite' },
];

/** Limite em segundos com a preferência aplicada; null = sem cronômetro. */
export function limiteAjustado(segundos: number, pref: TempoEnigmas): number | null {
  if (pref === 'sem-limite') return null;
  return pref === 'dobro' ? segundos * 2 : segundos;
}

export function lerTempoEnigmas(storage: KV): TempoEnigmas {
  try {
    const v = storage.getItem(TEMPO_KEY);
    return v === 'dobro' || v === 'sem-limite' ? v : 'normal';
  } catch {
    return 'normal';
  }
}

export function guardarTempoEnigmas(pref: TempoEnigmas, storage: KV): void {
  try { storage.setItem(TEMPO_KEY, pref); } catch { /* sem armazenamento */ }
}

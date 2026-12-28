import { emptyProgress, migrarRevisoes, type Progress } from './model';
import { avisoDeDescartados, sanearProgresso } from './validacao';

export const STORAGE_KEY = 'detetive.progress.v1';
type KV = Pick<Storage, 'getItem' | 'setItem'>;

const memoria = new Map<string, string>();
/** localStorage quando existe; senão (página em moldura sem armazenamento), memória da aba. */
export function safeStorage(): KV {
  try {
    const s = window.localStorage;
    s.getItem('x');
    return s;
  } catch {
    return { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => void memoria.set(k, v) };
  }
}

/**
 * Carrega o progresso salvo, só com os itens válidos (sanearProgresso: um item corrompido não derruba as telas), e
 * aplica a migração das revisões (migrarRevisoes).
 */
export function loadLocal(storage: KV = safeStorage(), now: Date = new Date()): Progress {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const { progress, descartados } = sanearProgresso(JSON.parse(raw));
    const aviso = avisoDeDescartados(descartados);
    if (aviso) console.warn(`Progresso salvo neste aparelho: ${aviso}`);
    return migrarRevisoes(progress, now);
  } catch {
    return emptyProgress();
  }
}

export function saveLocal(p: Progress, storage: KV = safeStorage()): void {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch { /* sem espaço ou sem permissão */ }
}

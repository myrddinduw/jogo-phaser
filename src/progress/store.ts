import { emptyProgress, migrarRevisoes, type Progress } from './model';
import { avisoDeDescartados, sanearProgresso } from './validacao';
import { mergeProgress } from './sync';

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

/**
 * Grava `next` mesclando antes com o que outra aba gravou (mergeProgress): com duas abas abertas, a gravação de uma
 * não apaga o progresso da outra. `ultimoGravado` é o texto que esta aba gravou por último: se o armazenamento
 * ainda tem esse texto, ninguém mais gravou e `next` vai como está (sem reler nem mesclar). Devolve o progresso
 * gravado e o texto, para a próxima chamada.
 */
export function gravarComMescla(storage: KV, next: Progress, ultimoGravado: string | null): { progress: Progress; gravado: string } {
  let progress = next;
  let atual: string | null = null;
  try { atual = storage.getItem(STORAGE_KEY); } catch { /* sem permissão */ }
  if (atual !== null && atual !== ultimoGravado) {
    const deOutraAba = loadLocal({ getItem: () => atual, setItem: () => undefined });
    progress = mergeProgress(deOutraAba, next);
  }
  const gravado = JSON.stringify(progress);
  try { storage.setItem(STORAGE_KEY, gravado); } catch { /* sem espaço ou sem permissão */ }
  return { progress, gravado };
}

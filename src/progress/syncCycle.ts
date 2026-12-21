import type { Progress } from './model';
import { mergeProgress } from './sync';

export interface SyncCycleDeps {
  /** Estado local mais recente (lido de novo depois de cada espera). */
  getLatest: () => Progress;
  /** Grava o estado mesclado (memória, armazenamento local e tela). */
  commit: (p: Progress) => void;
  pull: (local: Progress) => Promise<{ progress: Progress; remoteEventIds: Set<string> }>;
  push: (p: Progress, remoteEventIds: Set<string>) => Promise<void>;
}

/**
 * Um ciclo de sincronização: baixa e mescla com o local, grava e envia.
 * O resultado do pull é mesclado de novo com o estado local *de depois* da espera: um update feito enquanto a
 * rede respondia (um caso resolvido, um evento novo) não pode ser sobrescrito pela foto antiga.
 */
export async function syncCycle(deps: SyncCycleDeps): Promise<Progress> {
  const { progress: remoto, remoteEventIds } = await deps.pull(deps.getLatest());
  const merged = mergeProgress(deps.getLatest(), remoto);
  deps.commit(merged);
  await deps.push(merged, remoteEventIds);
  return merged;
}

import { emptyProgress, type Progress } from './model';

export const STORAGE_KEY = 'detetive.progress.v1';
type KV = Pick<Storage, 'getItem' | 'setItem'>;

export function loadLocal(storage: KV = localStorage): Progress {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const p = JSON.parse(raw) as Progress;
    return { records: p.records ?? {}, reviews: p.reviews ?? {}, placement: p.placement ?? null };
  } catch {
    return emptyProgress();
  }
}

export function saveLocal(p: Progress, storage: KV = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(p));
}

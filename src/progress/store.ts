import { ehListaDeTextos, emptyProgress, migrarRevisoes, type Progress } from './model';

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

/** Carrega o progresso salvo e aplica a migração das revisões (migrarRevisoes). */
export function loadLocal(storage: KV = safeStorage(), now: Date = new Date()): Progress {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const p = JSON.parse(raw) as Progress;
    // Progresso salvo antes do registro de eventos (ou das histórias) não tem `events` (`historias`): completa vazio.
    const historias = p.historias && typeof p.historias === 'object' && !Array.isArray(p.historias) ? p.historias : {};
    const out: Progress = { records: p.records ?? {}, reviews: p.reviews ?? {}, placement: p.placement ?? null, events: Array.isArray(p.events) ? p.events : [], historias };
    // promocoesVistas só entra quando é lista de textos (ausente = nenhuma; valor estranho é descartado).
    if (ehListaDeTextos(p.promocoesVistas)) out.promocoesVistas = [...p.promocoesVistas];
    return migrarRevisoes(out, now);
  } catch {
    return emptyProgress();
  }
}

export function saveLocal(p: Progress, storage: KV = safeStorage()): void {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch { /* sem espaço ou sem permissão */ }
}

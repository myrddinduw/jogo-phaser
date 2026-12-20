import { describe, expect, it } from 'vitest';
import { emptyProgress, recordResult, withPlacement } from '../src/progress/model';
import { loadLocal, saveLocal, STORAGE_KEY } from '../src/progress/store';
import { fromRows, mergeProgress, supabaseEnabled, toRows } from '../src/progress/sync';

const d = (s: string) => new Date(s);
class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('armazenamento local', () => {
  it('salva e carrega', () => {
    const s = new MemStorage();
    const p = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20T10:00:00Z'));
    saveLocal(p, s);
    expect(loadLocal(s)).toEqual(p);
  });
  it('JSON quebrado ou ausente vira progresso vazio', () => {
    const s = new MemStorage();
    expect(loadLocal(s)).toEqual(emptyProgress());
    s.setItem(STORAGE_KEY, '{quebrado');
    expect(loadLocal(s)).toEqual(emptyProgress());
  });
});

describe('sincronização', () => {
  it('no mesmo caso, vence o registro mais recente; casos diferentes somam', () => {
    const celular = recordResult(emptyProgress(), 'c1', { correct: false, hintsUsed: 1 }, d('2026-12-20T10:00:00Z'));
    let pc = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20T11:00:00Z'));
    pc = recordResult(pc, 'c2', { correct: true, hintsUsed: 0 }, d('2026-12-20T11:05:00Z'));
    const m = mergeProgress(celular, pc);
    expect(m.records.c1.solved).toBe(true);
    expect(Object.keys(m.records).sort()).toEqual(['c1', 'c2']);
    expect(mergeProgress(pc, celular)).toEqual(m);
  });
  it('nivelamento mais recente vence', () => {
    const a = withPlacement(emptyProgress(), ['x'], d('2026-12-20T10:00:00Z'));
    const b = withPlacement(emptyProgress(), ['x', 'y'], d('2026-12-21T10:00:00Z'));
    expect(mergeProgress(a, b).placement?.concepts).toEqual(['x', 'y']);
    expect(mergeProgress(b, emptyProgress()).placement?.concepts).toEqual(['x', 'y']);
  });
  it('linhas do Supabase ida e volta', () => {
    let p = recordResult(emptyProgress(), 'c1', { correct: true, hintsUsed: 1 }, d('2026-12-20T10:00:00Z'));
    p = withPlacement(p, ['x'], d('2026-12-20T10:00:00Z'));
    const rows = toRows(p, 'u1');
    expect(rows.map((r) => r.item_id).sort()).toEqual(['placement', 'rec:c1', 'rev:c1']);
    expect(rows.every((r) => r.user_id === 'u1')).toBe(true);
    expect(fromRows(rows)).toEqual(p);
  });
  it('sem variáveis, o Supabase fica desligado', () => {
    expect(supabaseEnabled({})).toBe(false);
    expect(supabaseEnabled({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })).toBe(true);
  });
});

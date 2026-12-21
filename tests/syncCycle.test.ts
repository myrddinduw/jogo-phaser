import { describe, expect, it } from 'vitest';
import { emptyProgress, recordEvent, recordResult, type Progress } from '../src/progress/model';
import { mergeProgress } from '../src/progress/sync';
import { syncCycle } from '../src/progress/syncCycle';

const d = (s: string) => new Date(s);

describe('ciclo de sincronização', () => {
  it('não perde um update feito enquanto o pull esperava a rede', async () => {
    const remoto = recordResult(emptyProgress(), 'c2', { correct: true, hintsUsed: 0 }, d('2026-12-20T09:00:00Z'));
    let latest: Progress = emptyProgress();
    const gravados: Progress[] = [];
    let empurrado: Progress | undefined;
    await syncCycle({
      getLatest: () => latest,
      commit: (p) => { latest = p; gravados.push(p); },
      pull: async (local) => {
        // quem joga resolve um caso enquanto a resposta da nuvem não chega
        latest = recordEvent(
          recordResult(latest, 'c1', { correct: true, hintsUsed: 0 }, d('2026-12-20T10:00:00Z')),
          { at: '2026-12-20T10:00:00.000Z', caseId: 'c1', tipo: 'logica', conceitos: [], modo: 'caso', correto: true, dicas: 0, segundos: 5 },
        );
        await Promise.resolve();
        return { progress: mergeProgress(local, remoto), remoteEventIds: new Set<string>() };
      },
      push: async (p) => { empurrado = p; },
    });
    expect(latest.records.c1?.solved).toBe(true);
    expect(latest.records.c2?.solved).toBe(true);
    expect(latest.events.map((e) => e.caseId)).toEqual(['c1']);
    expect(empurrado).toEqual(latest);
    expect(gravados.at(-1)).toEqual(latest);
  });
});

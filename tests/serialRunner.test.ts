import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MSG_CANCELADA, MSG_TEMPO, serialRunner } from '../src/engine/serialRunner';
import type { QueryResult } from '../src/engine/types';

const res = (v: string): QueryResult => ({ columns: ['x'], types: ['VARCHAR'], rows: [[v]] });

/** Execução falsa: cada consulta fica pendente até ser resolvida ou cancelada à mão. */
function fakeDb() {
  const pending: { sql: string; resolve: (r: QueryResult) => void; reject: (e: Error) => void }[] = [];
  const started: string[] = [];
  const run = (sql: string) => new Promise<QueryResult>((resolve, reject) => { started.push(sql); pending.push({ sql, resolve, reject }); });
  const cancel = vi.fn(async () => { const p = pending.shift(); p?.reject(new Error('cancelada')); return true; });
  const finish = (v: string) => pending.shift()!.resolve(res(v));
  return { run, cancel, finish, started, pending };
}

describe('serialRunner', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('roda uma consulta por vez, na ordem', async () => {
    const db = fakeDb();
    const r = serialRunner({ run: db.run, cancel: db.cancel });
    const a = r.run('a'); const b = r.run('b');
    await vi.advanceTimersByTimeAsync(0);
    expect(db.started).toEqual(['a']);
    db.finish('A');
    expect(await a).toEqual(res('A'));
    await vi.advanceTimersByTimeAsync(0);
    expect(db.started).toEqual(['a', 'b']);
    db.finish('B');
    expect(await b).toEqual(res('B'));
  });

  it('cancela pelo tempo máximo, com a mensagem educativa, e a próxima consulta funciona', async () => {
    const db = fakeDb();
    const r = serialRunner({ run: db.run, cancel: db.cancel, timeoutMs: 10_000 });
    const lenta = r.run('lenta');
    const erro = lenta.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(db.cancel).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(db.cancel).toHaveBeenCalledTimes(1);
    expect(await erro).toBe(MSG_TEMPO);
    const depois = r.run('rapida');
    await vi.advanceTimersByTimeAsync(0);
    expect(db.started).toEqual(['lenta', 'rapida']);
    db.finish('ok');
    expect(await depois).toEqual(res('ok'));
  });

  it('o tempo conta a partir do início da execução, não da fila', async () => {
    const db = fakeDb();
    const r = serialRunner({ run: db.run, cancel: db.cancel, timeoutMs: 10_000 });
    void r.run('a'); const b = r.run('b');
    await vi.advanceTimersByTimeAsync(8_000);
    db.finish('A');
    await vi.advanceTimersByTimeAsync(8_000);
    expect(db.cancel).not.toHaveBeenCalled();
    db.finish('B');
    expect(await b).toEqual(res('B'));
  });

  it('o botão Cancelar interrompe a consulta em andamento', async () => {
    const db = fakeDb();
    const r = serialRunner({ run: db.run, cancel: db.cancel });
    const p = r.run('lenta').catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(100);
    r.cancel();
    expect(await p).toBe(MSG_CANCELADA);
    expect(db.cancel).toHaveBeenCalledTimes(1);
  });

  it('cancelar sem nada rodando não faz nada', () => {
    const db = fakeDb();
    const r = serialRunner({ run: db.run, cancel: db.cancel });
    r.cancel();
    expect(db.cancel).not.toHaveBeenCalled();
  });

  it('se o banco não obedecer ao cancelamento, avisa (onStuck) e libera a fila', async () => {
    const started: string[] = [];
    const resolvers: ((r: QueryResult) => void)[] = [];
    const run = (sql: string) => new Promise<QueryResult>((resolve) => { started.push(sql); resolvers.push(resolve); });
    const onStuck = vi.fn();
    const r = serialRunner({ run, cancel: async () => false, timeoutMs: 10_000, graceMs: 2_000, onStuck });
    const p = r.run('presa').catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await p).toBe(MSG_TEMPO);
    expect(onStuck).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(onStuck).toHaveBeenCalledTimes(1);
  });
});

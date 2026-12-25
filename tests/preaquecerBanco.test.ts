import { describe, expect, it, vi } from 'vitest';
import { agendarPreaquecimento, casoPrecisaDeBanco } from '../src/engine/preaquecerBanco';

describe('pré-aquecer o DuckDB', () => {
  it('só casos que executam SQL no computador', () => {
    expect(casoPrecisaDeBanco('investigacao', false)).toBe(true);
    expect(casoPrecisaDeBanco('dados-sujos', false)).toBe(true);
    expect(casoPrecisaDeBanco('achar-erro', false)).toBe(true);
    expect(casoPrecisaDeBanco('prever-saida', false)).toBe(false);
    expect(casoPrecisaDeBanco('logica', false)).toBe(false);
    expect(casoPrecisaDeBanco('montar-pecas', false)).toBe(false);
  });
  it('nunca no modo leve', () => {
    expect(casoPrecisaDeBanco('investigacao', true)).toBe(false);
    expect(casoPrecisaDeBanco('achar-erro', true)).toBe(false);
  });
  it('agenda no ocioso e carrega uma vez', async () => {
    let ocioso: (() => void) | null = null;
    const carregar = vi.fn(async () => undefined);
    agendarPreaquecimento(carregar, { requestIdleCallback: (f) => { ocioso = f; return 1; }, cancelIdleCallback: () => undefined });
    expect(carregar).not.toHaveBeenCalled();
    ocioso!();
    expect(carregar).toHaveBeenCalledTimes(1);
  });
  it('cancelar antes do ocioso não carrega', () => {
    let ocioso: (() => void) | null = null;
    const cancelados: number[] = [];
    const carregar = vi.fn(async () => undefined);
    const cancelar = agendarPreaquecimento(carregar, { requestIdleCallback: (f) => { ocioso = f; return 7; }, cancelIdleCallback: (id) => void cancelados.push(id) });
    cancelar();
    expect(cancelados).toEqual([7]);
    ocioso!(); // mesmo se o navegador chamar depois, não carrega
    expect(carregar).not.toHaveBeenCalled();
  });
  it('sem requestIdleCallback (Safari), usa setTimeout', () => {
    vi.useFakeTimers();
    const carregar = vi.fn(async () => undefined);
    agendarPreaquecimento(carregar, {});
    expect(carregar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(carregar).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
  it('erro na carga não escapa (a consulta de verdade mostra o erro depois)', async () => {
    let ocioso: (() => void) | null = null;
    const carregar = vi.fn(async () => { throw new Error('rede'); });
    agendarPreaquecimento(carregar, { requestIdleCallback: (f) => { ocioso = f; return 1; }, cancelIdleCallback: () => undefined });
    expect(() => ocioso!()).not.toThrow();
    await Promise.resolve();
  });
});

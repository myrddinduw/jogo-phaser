import { describe, expect, it, vi } from 'vitest';
import { agendarEmSequencia, agendarPreaquecimento, casoPrecisaDeBanco, sementesParaPreaquecer } from '../src/engine/preaquecerBanco';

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

  describe('base de conferência (semente 2)', () => {
    it('entra depois da de treino quando a entrega confere a base B (anti-decoreba)', () => {
      expect(sementesParaPreaquecer('investigacao', true, false, 1)).toEqual([1, 2]);
      expect(sementesParaPreaquecer('dados-sujos', true, false, 1)).toEqual([1, 2]);
    });
    it('sem anti-decoreba, só a de treino', () => {
      expect(sementesParaPreaquecer('investigacao', false, false, 1)).toEqual([1]);
    });
    it('na revisão (já na base B), só a 2', () => {
      expect(sementesParaPreaquecer('investigacao', true, false, 2)).toEqual([2]);
    });
    it('achar-erro no computador também entrega no editor (confere a base B)', () => {
      expect(sementesParaPreaquecer('achar-erro', true, false, 1)).toEqual([1, 2]);
    });
    it('nada no modo leve nem em caso sem SQL', () => {
      expect(sementesParaPreaquecer('investigacao', true, true, 1)).toEqual([]);
      expect(sementesParaPreaquecer('logica', true, false, 1)).toEqual([]);
    });
  });

  describe('agendarEmSequencia', () => {
    const ocioso = () => {
      const fila: (() => void)[] = [];
      const cancelados: number[] = [];
      return {
        fila, cancelados,
        w: { requestIdleCallback: (f: () => void) => fila.push(f), cancelIdleCallback: (id: number) => void cancelados.push(id) },
      };
    };
    it('a segunda carga só é agendada depois que a primeira termina, cada uma no ocioso', async () => {
      const o = ocioso();
      let fim1: () => void = () => undefined;
      const c1 = vi.fn(() => new Promise<void>((r) => { fim1 = r; }));
      const c2 = vi.fn(async () => undefined);
      agendarEmSequencia([c1, c2], o.w);
      expect(o.fila).toHaveLength(1);
      o.fila[0]!();
      expect(c1).toHaveBeenCalledTimes(1);
      await Promise.resolve();
      expect(o.fila).toHaveLength(1); // a 2 espera a 1 terminar
      fim1();
      await new Promise((r) => setTimeout(r, 0));
      expect(o.fila).toHaveLength(2);
      expect(c2).not.toHaveBeenCalled();
      o.fila[1]!();
      expect(c2).toHaveBeenCalledTimes(1);
    });
    it('falha na primeira não agenda a segunda', async () => {
      const o = ocioso();
      const c2 = vi.fn(async () => undefined);
      agendarEmSequencia([async () => { throw new Error('rede'); }, c2], o.w);
      o.fila[0]!();
      await new Promise((r) => setTimeout(r, 0));
      expect(o.fila).toHaveLength(1);
      expect(c2).not.toHaveBeenCalled();
    });
    it('cancelar no meio (saiu do caso) não carrega a seguinte', async () => {
      const o = ocioso();
      let fim1: () => void = () => undefined;
      const c2 = vi.fn(async () => undefined);
      const cancelar = agendarEmSequencia([() => new Promise<void>((r) => { fim1 = r; }), c2], o.w);
      o.fila[0]!();
      cancelar();
      fim1();
      await new Promise((r) => setTimeout(r, 0));
      expect(o.fila).toHaveLength(1);
      expect(c2).not.toHaveBeenCalled();
    });
    it('lista vazia não agenda nada', () => {
      const o = ocioso();
      agendarEmSequencia([], o.w)();
      expect(o.fila).toHaveLength(0);
    });
  });
});

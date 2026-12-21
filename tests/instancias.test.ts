import { describe, expect, it, vi } from 'vitest';
import { cacheDeInstancias } from '../src/engine/instancias';
import { QueryError } from '../src/engine/runner';
import { MSG_CANCELADA } from '../src/engine/serialRunner';

interface Fake { id: number; cancel: () => void }

/** Criação falsa: cada instância fica carregando até `carregar(i)`/`falhar(i)`; guarda o `descartar` de cada uma. */
function fabrica() {
  const criadas: { chave: string; ok: (f: Fake) => void; erro: (e: Error) => void; descartar: () => void; inst: Fake }[] = [];
  const criar = vi.fn((chave: string, descartar: () => void) => new Promise<Fake>((ok, erro) => {
    criadas.push({ chave, ok, erro, descartar, inst: { id: criadas.length, cancel: vi.fn<() => void>() } });
  }));
  const carregar = (i: number) => criadas[i].ok(criadas[i].inst);
  return { criar, criadas, carregar };
}

describe('cacheDeInstancias', () => {
  it('cria uma instância por chave e reaproveita', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar);
    const a = c.obter('1'); const b = c.obter('1'); const x = c.obter('2');
    expect(f.criar).toHaveBeenCalledTimes(2);
    f.carregar(0); f.carregar(1);
    expect((await a).id).toBe(0);
    expect((await b).id).toBe(0);
    expect((await x).id).toBe(1);
  });

  it('Cancelar durante o primeiro carregamento devolve "Consulta cancelada." na hora', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar);
    const p = c.obter('1');
    c.cancelar();
    await expect(p).rejects.toThrow(QueryError);
    await expect(p).rejects.toThrow(MSG_CANCELADA);
  });

  it('depois de cancelar no carregamento, a próxima execução usa o mesmo carregamento e funciona', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar);
    const p = c.obter('1');
    c.cancelar();
    await expect(p).rejects.toThrow(MSG_CANCELADA);
    const q = c.obter('1');
    f.carregar(0);
    expect((await q).id).toBe(0);
    expect(f.criar).toHaveBeenCalledTimes(1);
    // A instância carregada depois do Cancelar não recebe um cancelamento atrasado.
    expect(f.criadas[0].inst.cancel).not.toHaveBeenCalled();
  });

  it('Cancelar interrompe a consulta só nas instâncias já carregadas', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar);
    const a = c.obter('1'); f.carregar(0); await a;
    void c.obter('2').catch(() => undefined);
    c.cancelar();
    expect(f.criadas[0].inst.cancel).toHaveBeenCalledTimes(1);
    f.carregar(1);
    await Promise.resolve(); await Promise.resolve();
    expect(f.criadas[1].inst.cancel).not.toHaveBeenCalled();
  });

  it('se a carga falha, a próxima chamada cria outra', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar);
    const p = c.obter('1');
    f.criadas[0].erro(new Error('sem rede'));
    await expect(p).rejects.toThrow('sem rede');
    void c.obter('1');
    expect(f.criar).toHaveBeenCalledTimes(2);
  });

  it('descartar (onStuck) tira a instância do cache e a próxima chamada cria outra', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar);
    const a = c.obter('1'); f.carregar(0); await a;
    f.criadas[0].descartar();
    const b = c.obter('1'); f.carregar(1);
    expect((await b).id).toBe(1);
  });

  it('descartar atrasado de uma instância velha não tira a nova do cache (vazamento)', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar);
    const a = c.obter('1'); f.carregar(0); await a;
    f.criadas[0].descartar();
    const b = c.obter('1'); f.carregar(1); await b;
    // A fila velha ainda tinha uma consulta: ela também trava e chama onStuck de novo.
    f.criadas[0].descartar();
    const d = c.obter('1');
    expect(f.criar).toHaveBeenCalledTimes(2);
    expect((await d).id).toBe(1);
    // E o Cancelar continua alcançando a instância nova.
    c.cancelar();
    expect(f.criadas[1].inst.cancel).toHaveBeenCalledTimes(1);
    expect(f.criadas[0].inst.cancel).not.toHaveBeenCalled();
  });
});

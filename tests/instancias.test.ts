import { describe, expect, it, vi } from 'vitest';
import { cacheDeInstancias, manterMesmaBase } from '../src/engine/instancias';
import { chaveInstancia } from '../src/engine/carga';
import { QueryError } from '../src/engine/runner';
import { MSG_CANCELADA } from '../src/engine/serialRunner';

interface Fake { id: number; cancel: () => void; fechar: () => void }

/** Criação falsa: cada instância fica carregando até `carregar(i)`/`falhar(i)`; guarda o `descartar` de cada uma. */
function fabrica() {
  const criadas: { chave: string; ok: (f: Fake) => void; erro: (e: Error) => void; descartar: () => void; inst: Fake }[] = [];
  const criar = vi.fn((chave: string, descartar: () => void) => new Promise<Fake>((ok, erro) => {
    criadas.push({ chave, ok, erro, descartar, inst: { id: criadas.length, cancel: vi.fn<() => void>(), fechar: vi.fn<() => void>() } });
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

describe('só as instâncias da base em uso ficam vivas (achado da revisão final)', () => {
  const k = chaveInstancia;
  it('manterMesmaBase: fica a mesma base (sementes 1 e 2) e o Projeto 1; os outros setores saem', () => {
    const manter = (nova: string) => (existente: string) => manterMesmaBase(nova, existente);
    expect(manter(k(1, 'telecom'))(k(2, 'telecom'))).toBe(true);
    expect(manter(k(1, 'telecom'))(k(1))).toBe(true);
    expect(manter(k(1, 'telecom'))(k(2))).toBe(true);
    expect(manter(k(1, 'telecom'))(k(1, 'banco'))).toBe(false);
    expect(manter(k(2))(k(1, 'banco'))).toBe(false);
    expect(manter(k(2))(k(1))).toBe(true);
  });

  it('abrir outra base fecha as instâncias dos outros setores e tira do cache', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar, { manter: manterMesmaBase });
    const abrir = async (chave: string) => { const p = c.obter(chave); f.carregar(f.criadas.length - 1); return p; };
    await abrir(k(1)); await abrir(k(1, 'telecom')); await abrir(k(2, 'telecom'));
    expect(f.criadas.map((x) => x.inst.fechar).every((fn) => !(fn as ReturnType<typeof vi.fn>).mock.calls.length)).toBe(true);
    await abrir(k(1, 'banco'));
    expect(f.criadas[0].inst.fechar).not.toHaveBeenCalled(); // Projeto 1
    expect(f.criadas[1].inst.fechar).toHaveBeenCalledTimes(1);
    expect(f.criadas[2].inst.fechar).toHaveBeenCalledTimes(1);
    expect(f.criadas[3].inst.fechar).not.toHaveBeenCalled();
    // voltar ao telecom cria outra (a velha foi fechada) e fecha a do banco
    const t = c.obter(k(1, 'telecom'));
    expect(f.criar).toHaveBeenCalledTimes(5);
    f.carregar(4);
    expect((await t).id).toBe(4);
    expect(f.criadas[3].inst.fechar).toHaveBeenCalledTimes(1);
    // Cancelar não alcança as fechadas
    c.cancelar();
    expect(f.criadas[1].inst.cancel).not.toHaveBeenCalled();
    expect(f.criadas[4].inst.cancel).toHaveBeenCalledTimes(1);
  });

  it('instância de outro setor ainda carregando é fechada quando terminar de carregar', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar, { manter: manterMesmaBase });
    void c.obter(k(1, 'telecom')).catch(() => undefined);
    const b = c.obter(k(1, 'banco')); f.carregar(1); await b;
    expect(f.criadas[0].inst.fechar).not.toHaveBeenCalled();
    f.carregar(0);
    await Promise.resolve(); await Promise.resolve();
    expect(f.criadas[0].inst.fechar).toHaveBeenCalledTimes(1);
    expect(f.criadas[1].inst.fechar).not.toHaveBeenCalled();
  });

  it('sem a opção manter, nada é fechado (comportamento antigo)', async () => {
    const f = fabrica();
    const c = cacheDeInstancias(f.criar);
    const a = c.obter(k(1, 'telecom')); f.carregar(0); await a;
    const b = c.obter(k(1, 'banco')); f.carregar(1); await b;
    expect(f.criadas[0].inst.fechar).not.toHaveBeenCalled();
  });
});

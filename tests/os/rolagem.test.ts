import { describe, expect, it, vi } from 'vitest';
import { ATRIBUTO_ROLAGEM, desviarRolagemParaJanela, ehPedidoDeTopo } from '../../src/os/rolagem';

describe('rolagem das telas do site dentro das janelas', () => {
  it('window.scrollTo para o topo é reconhecido nas duas formas', () => {
    expect(ehPedidoDeTopo([0, 0])).toBe(true);
    expect(ehPedidoDeTopo([{ top: 0 }])).toBe(true);
    expect(ehPedidoDeTopo([{ top: 0, left: 0, behavior: 'smooth' }])).toBe(true);
  });
  it('rolar para outro lugar (ou sem argumentos) não é pedido de topo', () => {
    expect(ehPedidoDeTopo([0, 120])).toBe(false);
    expect(ehPedidoDeTopo([{ top: 300 }])).toBe(false);
    expect(ehPedidoDeTopo([{ left: 0 }])).toBe(false);
    expect(ehPedidoDeTopo([])).toBe(false);
  });
});

/** `window` falso: só o que o desvio usa (`scrollTo` e `document.querySelectorAll`). */
function janelaFalsa() {
  const areas = [{ scrollTop: 250 }, { scrollTop: 40 }];
  const scrollTo = vi.fn();
  const querySelectorAll = vi.fn(() => areas);
  const w = { scrollTo, document: { querySelectorAll } } as unknown as Window;
  return { w, areas, scrollTo, querySelectorAll };
}

describe('desvio do window.scrollTo enquanto o AuroraOS está montado', () => {
  it('pedido de topo zera as áreas marcadas da janela ativa e chama o scrollTo original', () => {
    const { w, areas, scrollTo, querySelectorAll } = janelaFalsa();
    const desfazer = desviarRolagemParaJanela(w);
    expect(w.scrollTo).not.toBe(scrollTo);
    w.scrollTo(0, 0);
    expect(querySelectorAll).toHaveBeenCalledWith(`.os-janela.os-ativa [${ATRIBUTO_ROLAGEM}]`);
    expect(areas.map((a) => a.scrollTop)).toEqual([0, 0]);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    areas[0].scrollTop = 90;
    w.scrollTo({ top: 0, behavior: 'smooth' });
    expect(areas[0].scrollTop).toBe(0);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
    desfazer();
  });

  it('rolar para outro lugar só repassa', () => {
    const { w, areas, scrollTo, querySelectorAll } = janelaFalsa();
    const desfazer = desviarRolagemParaJanela(w);
    w.scrollTo(0, 120);
    w.scrollTo({ top: 300 });
    expect(querySelectorAll).not.toHaveBeenCalled();
    expect(areas.map((a) => a.scrollTop)).toEqual([250, 40]);
    expect(scrollTo.mock.calls).toEqual([[0, 120], [{ top: 300 }]]);
    desfazer();
  });

  it('desfazer devolve o scrollTo original; desfazer duas vezes não quebra', () => {
    const { w, scrollTo, querySelectorAll } = janelaFalsa();
    const desfazer = desviarRolagemParaJanela(w);
    desfazer();
    expect(w.scrollTo).toBe(scrollTo);
    expect(() => desfazer()).not.toThrow();
    expect(w.scrollTo).toBe(scrollTo);
    w.scrollTo(0, 0);
    expect(querySelectorAll).not.toHaveBeenCalled();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

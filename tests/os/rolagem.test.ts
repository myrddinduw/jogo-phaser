import { describe, expect, it } from 'vitest';
import { ehPedidoDeTopo } from '../../src/os/rolagem';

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

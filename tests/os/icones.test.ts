import { describe, expect, it } from 'vitest';
import { PIXELS, TINTAS_DO_PIXEL, estiloDosIcones, retangulosDoPixel } from '../../src/os/icones';
import { TIPOS_JANELA } from '../../src/os/janelas/tipos';
import { variaveisDoTema } from '../../src/os/temas';

describe('ícones de pixel do AuroraOS', () => {
  it('cada ícone é uma grade 16×16 só com as letras das tintas', () => {
    const letras = new Set(['.', ...Object.keys(TINTAS_DO_PIXEL)]);
    for (const [nome, linhas] of Object.entries(PIXELS)) {
      expect(linhas, nome).toHaveLength(16);
      linhas.forEach((l, i) => {
        expect(l.length, `${nome}, linha ${i}`).toBe(16);
        for (const ch of l) expect(letras.has(ch), `${nome}, linha ${i}: "${ch}"`).toBe(true);
      });
      // Desenho de verdade: pelo menos 30 pixels pintados e algum contorno.
      expect(linhas.join('').replace(/\./g, '').length, nome).toBeGreaterThanOrEqual(30);
      expect(linhas.join(''), nome).toContain('k');
    }
  });

  it('há um ícone de pixel para cada janela e para logo, sessão, pessoa, mesa e sair', () => {
    for (const n of [...TIPOS_JANELA, 'logo', 'sessao', 'pessoa', 'mesa', 'sair']) expect(PIXELS, n).toHaveProperty(n);
  });

  it('as tintas são variáveis do tema (nada de cor fixa no desenho)', () => {
    const vars = Object.keys(variaveisDoTema('classico'));
    for (const v of Object.values(TINTAS_DO_PIXEL)) expect(vars).toContain(v);
  });

  it('retangulosDoPixel junta os pixels vizinhos da mesma tinta numa linha', () => {
    expect(retangulosDoPixel(['.kk.', 'kyyk'])).toEqual([
      { x: 1, y: 0, w: 2, tinta: 'k' },
      { x: 0, y: 1, w: 1, tinta: 'k' }, { x: 1, y: 1, w: 2, tinta: 'y' }, { x: 3, y: 1, w: 1, tinta: 'k' },
    ]);
  });

  it('o Clássico usa os ícones de pixel; Corporativo e Retrô ficam com os de traço', () => {
    expect(estiloDosIcones('classico')).toBe('pixel');
    expect(estiloDosIcones('corporativo')).toBe('traco');
    expect(estiloDosIcones('retro')).toBe('traco');
  });
});

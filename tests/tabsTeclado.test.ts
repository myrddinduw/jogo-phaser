import { describe, expect, it } from 'vitest';
import { abaPelaTecla } from '../src/ui/tabsTeclado';

const ABAS = ['a', 'b', 'c'] as const;
describe('abas com setas (padrão ARIA)', () => {
  it('direita e esquerda andam e dão a volta', () => {
    expect(abaPelaTecla(ABAS, 'a', 'ArrowRight')).toBe('b');
    expect(abaPelaTecla(ABAS, 'c', 'ArrowRight')).toBe('a');
    expect(abaPelaTecla(ABAS, 'a', 'ArrowLeft')).toBe('c');
  });
  it('Home e End vão para a primeira e a última', () => {
    expect(abaPelaTecla(ABAS, 'b', 'Home')).toBe('a');
    expect(abaPelaTecla(ABAS, 'b', 'End')).toBe('c');
  });
  it('outras teclas não mudam nada', () => {
    expect(abaPelaTecla(ABAS, 'b', 'Enter')).toBeNull();
    expect(abaPelaTecla(ABAS, 'b', 'ArrowDown')).toBeNull();
  });
});

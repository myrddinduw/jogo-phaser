import { describe, expect, it } from 'vitest';
import { TIPOS_JANELA } from '../../src/os/janelas/tipos';
import { carregadorDoApp, montarRegistro, tipoDoCaminho } from '../../src/os/registro';

describe('registro das janelas do AuroraOS', () => {
  it('tipoDoCaminho reconhece os 11 tipos e recusa o resto', () => {
    expect(TIPOS_JANELA).toHaveLength(11);
    for (const t of TIPOS_JANELA) expect(tipoDoCaminho(`./apps/${t}.tsx`)).toBe(t);
    for (const c of ['./apps/outro.tsx', './apps/correio.ts', './apps/Correio.tsx', './apps/correio.test.tsx', './apps/sub/correio.tsx', 'correio', './apps/.tsx', './apps/constructor.tsx', './apps/toString.tsx'])
      expect(tipoDoCaminho(c)).toBeNull();
  });

  it('montarRegistro guarda só os arquivos de tipos conhecidos, e funciona sem nenhum', () => {
    const correio = async () => ({ default: () => null });
    const estranho = async () => ({ default: () => null });
    const r = montarRegistro({ './apps/correio.tsx': correio, './apps/estranho.tsx': estranho });
    expect(r).toEqual({ correio });
    expect(montarRegistro({})).toEqual({});
  });

  it('carregadorDoApp devolve uma função ou null para cada tipo (janela que ainda não existe = null)', () => {
    for (const t of TIPOS_JANELA) {
      const c = carregadorDoApp(t);
      expect(c === null || typeof c === 'function').toBe(true);
    }
  });
});

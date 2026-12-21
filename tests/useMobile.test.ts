import { describe, expect, it, vi } from 'vitest';
import { escutarEscolhaDeModo, modoLeve } from '../src/app/useMobile';

describe('modo leve', () => {
  it('decide pelo modo escolhido e, no automático, pela largura', () => {
    expect(modoLeve('leve', 1200)).toBe(true);
    expect(modoLeve('completo', 360)).toBe(false);
    expect(modoLeve('auto', 360)).toBe(true);
    expect(modoLeve('auto', 699)).toBe(true);
    expect(modoLeve('auto', 700)).toBe(false);
  });

  it('girar o celular (resize) não troca o modo no meio do uso; só a escolha da pessoa', () => {
    const alvo = new EventTarget();
    const aoMudar = vi.fn();
    const parar = escutarEscolhaDeModo(alvo, aoMudar);
    alvo.dispatchEvent(new Event('resize'));
    alvo.dispatchEvent(new Event('orientationchange'));
    expect(aoMudar).not.toHaveBeenCalled();
    alvo.dispatchEvent(new Event('detetive-modo'));
    expect(aoMudar).toHaveBeenCalledTimes(1);
    parar();
    alvo.dispatchEvent(new Event('detetive-modo'));
    expect(aoMudar).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it } from 'vitest';
import { guardarTempoEnigmas, lerTempoEnigmas, limiteAjustado, OPCOES_TEMPO, TEMPO_KEY } from '../src/ui/tempoEnigmas';

function kv(inicial: Record<string, string> = {}) {
  const m = new Map(Object.entries(inicial));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('tempo dos enigmas (WCAG 2.2.1)', () => {
  it('normal mantém, dobro multiplica por 2, sem limite tira o cronômetro', () => {
    expect(limiteAjustado(90, 'normal')).toBe(90);
    expect(limiteAjustado(90, 'dobro')).toBe(180);
    expect(limiteAjustado(90, 'sem-limite')).toBeNull();
  });
  it('padrão é normal; valor estranho também vira normal', () => {
    expect(lerTempoEnigmas(kv())).toBe('normal');
    expect(lerTempoEnigmas(kv({ [TEMPO_KEY]: 'triplo' }))).toBe('normal');
  });
  it('guarda e lê', () => {
    const s = kv();
    guardarTempoEnigmas('sem-limite', s);
    expect(s.m.get(TEMPO_KEY)).toBe('sem-limite');
    expect(lerTempoEnigmas(s)).toBe('sem-limite');
  });
  it('armazenamento que lança erro não quebra', () => {
    const ruim = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(lerTempoEnigmas(ruim)).toBe('normal');
    expect(() => guardarTempoEnigmas('dobro', ruim)).not.toThrow();
  });
  it('as três opções, com rótulo, na ordem da tela', () => {
    expect(OPCOES_TEMPO.map((o) => o.id)).toEqual(['normal', 'dobro', 'sem-limite']);
    expect(OPCOES_TEMPO.every((o) => o.rotulo.length > 0)).toBe(true);
  });
});

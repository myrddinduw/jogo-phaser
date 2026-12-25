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

import { textoComTempo } from '../src/ui/tempoEnigmas';
import { allCases } from '../src/content/index';
describe('"Você tem 90 segundos" acompanha o Tempo dos enigmas', () => {
  const t = 'No SQL uma condição pode ser desconhecida (NULL). Você tem 90 segundos.';
  it('normal: igual; dobro: 180; sem limite: sem a frase', () => {
    expect(textoComTempo(t, 'normal')).toBe(t);
    expect(textoComTempo(t, 'dobro')).toBe('No SQL uma condição pode ser desconhecida (NULL). Você tem 180 segundos.');
    expect(textoComTempo(t, 'sem-limite')).toBe('No SQL uma condição pode ser desconhecida (NULL).');
    expect(textoComTempo('faça a conta.\nVocê tem 90 segundos.\n', 'sem-limite')).toBe('faça a conta.');
    expect(textoComTempo('Sem frase de tempo.', 'dobro')).toBe('Sem frase de tempo.');
  });
  it('a frase nos casos bate com o tempo_limite do caso', () => {
    for (const c of allCases()) {
      const m = c.historia.match(/Você tem (\d+) segundos\./);
      if (m) expect(Number(m[1]), c.id).toBe(c.tempoLimite);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { animacaoLigada, guardarPreferenciaAnimacao, lacoDeveRodar, lerPreferenciaAnimacao, PREF_ANIMACAO_KEY } from '../src/map/mapaLaco';

function kv(inicial: Record<string, string> = {}) {
  const m = new Map(Object.entries(inicial));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('animação do mapa', () => {
  it('sem preferência guardada, segue prefers-reduced-motion', () => {
    expect(animacaoLigada(false, null)).toBe(true);
    expect(animacaoLigada(true, null)).toBe(false);
  });
  it('a escolha de quem joga vence a preferência do sistema', () => {
    expect(animacaoLigada(false, 'pausado')).toBe(false);
    expect(animacaoLigada(true, 'animado')).toBe(true);
  });
  it('guarda e lê a preferência; valor estranho vira null', () => {
    const s = kv();
    expect(lerPreferenciaAnimacao(s)).toBeNull();
    guardarPreferenciaAnimacao('pausado', s);
    expect(s.m.get(PREF_ANIMACAO_KEY)).toBe('pausado');
    expect(lerPreferenciaAnimacao(s)).toBe('pausado');
    expect(lerPreferenciaAnimacao(kv({ [PREF_ANIMACAO_KEY]: 'xyz' }))).toBeNull();
  });
  it('armazenamento que lança erro não quebra', () => {
    const ruim = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(lerPreferenciaAnimacao(ruim)).toBeNull();
    expect(() => guardarPreferenciaAnimacao('animado', ruim)).not.toThrow();
  });
});

describe('laço do Phaser', () => {
  const base = { montado: true, visivel: true, animando: true, aquecendo: false };
  it('roda montado, visível e animando', () => expect(lacoDeveRodar(base)).toBe(true));
  it('para fora da vista', () => expect(lacoDeveRodar({ ...base, visivel: false })).toBe(false));
  it('para desmontado (mesmo aquecendo)', () => expect(lacoDeveRodar({ ...base, montado: false, aquecendo: true })).toBe(false));
  it('sem animação, só roda enquanto aquece (desenha os primeiros quadros)', () => {
    expect(lacoDeveRodar({ ...base, animando: false })).toBe(false);
    expect(lacoDeveRodar({ ...base, animando: false, aquecendo: true })).toBe(true);
  });
  it('aquecendo fora da vista também roda (o quadro precisa existir quando voltar)', () => {
    expect(lacoDeveRodar({ ...base, visivel: false, animando: false, aquecendo: true })).toBe(true);
  });
});

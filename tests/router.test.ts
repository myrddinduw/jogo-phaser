import { describe, expect, it } from 'vitest';
import { parseRoute, routeToHash } from '../src/app/router';

describe('router', () => {
  it('lê a rota de caso', () => {
    expect(parseRoute('#/caso/d1-03')).toEqual({ name: 'caso', id: 'd1-03' });
  });
  it('rota vazia ou desconhecida vai para o início', () => {
    expect(parseRoute('')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/xyz')).toEqual({ name: 'inicio' });
  });
  it('ida e volta preserva o hash', () => {
    for (const h of ['#/revisao', '#/perfil', '#/nivelamento', '#/caso/d1-01']) {
      expect(routeToHash(parseRoute(h))).toBe(h);
    }
  });
});

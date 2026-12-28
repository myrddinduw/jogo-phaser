import { describe, expect, it } from 'vitest';
import { parseRoute, routeToHash } from '../src/app/router';
import { tituloDaTela } from '../src/app/tituloTela';
import { APPS, appsDaMesa } from '../src/os/apps';
import { pedidoDaRota } from '../src/os/ponteDeRotas';

describe('Painéis: rota, janela e mesa', () => {
  it('#/paineis vai e volta', () => {
    expect(parseRoute('#/paineis')).toEqual({ name: 'paineis' });
    expect(routeToHash({ name: 'paineis' })).toBe('#/paineis');
    expect(tituloDaTela({ name: 'paineis' })).toBe('Painéis');
  });
  it('no AuroraOS o link abre a janela dos Painéis, que fica na mesa desde o começo', () => {
    expect(pedidoDaRota({ name: 'paineis' })).toEqual({ janela: 'paineis', params: {} });
    expect(APPS.paineis).toEqual({ titulo: 'Painéis', icone: '🧩', naMesa: true, encaixe: 'max' });
    expect(appsDaMesa(false)).toContain('paineis');
  });
});

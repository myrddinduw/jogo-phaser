import { describe, expect, it } from 'vitest';
import { ATALHOS, acaoDoAtalho, proximoFoco, type Tecla } from '../../src/os/janelas/atalhos';

const t = (key: string, mods: Partial<Omit<Tecla, 'key'>> = {}): Tecla => ({ key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });

describe('atalhos do AuroraOS', () => {
  it('Ctrl+F6 alterna as janelas', () => expect(acaoDoAtalho(t('F6', { ctrlKey: true }))).toEqual({ tipo: 'alternar' }));
  it('Ctrl+F4 fecha a focada', () => expect(acaoDoAtalho(t('F4', { ctrlKey: true }))).toEqual({ tipo: 'fecharFocada' }));
  it('Ctrl+F7 encaixa à esquerda', () => expect(acaoDoAtalho(t('F7', { ctrlKey: true }))).toEqual({ tipo: 'encaixarFocada', encaixe: 'esquerda' }));
  it('Ctrl+F8 encaixa à direita', () => expect(acaoDoAtalho(t('F8', { ctrlKey: true }))).toEqual({ tipo: 'encaixarFocada', encaixe: 'direita' }));
  it('Ctrl+F10 maximiza', () => expect(acaoDoAtalho(t('F10', { ctrlKey: true }))).toEqual({ tipo: 'encaixarFocada', encaixe: 'max' }));
  it('F6 sem modificador vai para a barra de tarefas', () => expect(acaoDoAtalho(t('F6'))).toEqual({ tipo: 'focarBarra' }));

  it('teclas do editor e dos campos não são do AuroraOS', () => {
    for (const k of [
      t('Enter', { ctrlKey: true }), t('Enter', { ctrlKey: true, shiftKey: true }), t('Tab'), t('Tab', { shiftKey: true }),
      t('a', { ctrlKey: true }), t('ArrowLeft', { ctrlKey: true, shiftKey: true }), t('ArrowLeft', { altKey: true }), t('Escape'),
      t('F6', { ctrlKey: true, shiftKey: true }), t('F4'), t('F4', { altKey: true }), t('F6', { metaKey: true }), t('F6', { ctrlKey: true, altKey: true }),
    ]) expect(acaoDoAtalho(k)).toBeNull();
  });

  it('a lista de atalhos descreve os 6', () => {
    expect(ATALHOS.map((a) => a.teclas)).toEqual(['Ctrl+F6', 'Ctrl+F4', 'Ctrl+F7', 'Ctrl+F8', 'Ctrl+F10', 'F6']);
    for (const a of ATALHOS) expect(a.descricao.length).toBeGreaterThan(5);
  });

  it('proximoFoco dá a volta nas duas direções', () => {
    expect(proximoFoco(4, 5, false)).toBe(0);
    expect(proximoFoco(0, 5, true)).toBe(4);
    expect(proximoFoco(1, 5, false)).toBe(2);
    expect(proximoFoco(3, 5, true)).toBe(2);
    expect(proximoFoco(-1, 5, false)).toBe(0);
    expect(proximoFoco(0, 0, false)).toBe(-1);
  });
});

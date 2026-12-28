import { describe, expect, it } from 'vitest';
import { appsDaMesa } from '../../src/os/apps';
import { itensDoMenuIniciar, proximoItemDoMenu } from '../../src/os/menuIniciar';

describe('menu Iniciar', () => {
  it('lista os apps da mesa, na ordem, e depois Sessão de hoje, mostrar a mesa e encerrar o expediente', () => {
    for (const missoes of [false, true]) {
      const itens = itensDoMenuIniciar(appsDaMesa(missoes));
      const apps = itens.filter((i) => i.tipo === 'app');
      expect(apps.map((i) => i.tipo === 'app' && i.app)).toEqual(appsDaMesa(missoes));
      expect(itens.slice(apps.length).map((i) => i.tipo)).toEqual(['sessao', 'mesa', 'sair']);
      for (const i of itens) expect(i.rotulo.trim().length).toBeGreaterThan(2);
    }
    const [primeiro] = itensDoMenuIniciar(['correio']);
    expect(primeiro).toEqual({ tipo: 'app', app: 'correio', rotulo: 'Correio interno' });
  });

  it('setas andam pelo menu dando a volta; Home e End vão às pontas; outra tecla não mexe', () => {
    expect(proximoItemDoMenu(-1, 5, 'ArrowDown')).toBe(0);
    expect(proximoItemDoMenu(0, 5, 'ArrowDown')).toBe(1);
    expect(proximoItemDoMenu(4, 5, 'ArrowDown')).toBe(0);
    expect(proximoItemDoMenu(0, 5, 'ArrowUp')).toBe(4);
    expect(proximoItemDoMenu(-1, 5, 'ArrowUp')).toBe(4);
    expect(proximoItemDoMenu(2, 5, 'Home')).toBe(0);
    expect(proximoItemDoMenu(2, 5, 'End')).toBe(4);
    expect(proximoItemDoMenu(2, 5, 'a')).toBeNull();
    expect(proximoItemDoMenu(0, 0, 'ArrowDown')).toBeNull();
  });
});

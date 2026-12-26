import { describe, expect, it } from 'vitest';
import { ESTADO_INICIAL, reduzirJanelas } from '../../src/os/janelas/gerenciador';
import type { AcaoJanela, EstadoJanelas } from '../../src/os/janelas/tipos';

const aplicar = (e: EstadoJanelas, ...acoes: AcaoJanela[]) => acoes.reduce(reduzirJanelas, e);
const ordem = (e: EstadoJanelas) => e.janelas.map((j) => j.tipo);

describe('gerenciador de janelas', () => {
  it('abrir põe a janela no topo, focada, com o encaixe do app', () => {
    const e = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio' }, { tipo: 'abrir', janela: 'terminal', params: { tabela: 'clientes' } });
    expect(ordem(e)).toEqual(['correio', 'terminal']);
    expect(e.focada).toBe('terminal');
    expect(e.janelas[1]).toEqual({ tipo: 'terminal', encaixe: 'max', minimizada: false, params: { tabela: 'clientes' } });
    expect(e.janelas[0].params).toEqual({});
  });

  it('abrir uma janela já aberta não duplica: foca, desminimiza e troca os params', () => {
    let e = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio', params: { caso: 'd1-01' } }, { tipo: 'abrir', janela: 'agenda' });
    e = aplicar(e, { tipo: 'minimizar', janela: 'correio' }, { tipo: 'abrir', janela: 'correio', params: { caso: 'd1-02' } });
    expect(ordem(e)).toEqual(['agenda', 'correio']);
    expect(e.focada).toBe('correio');
    expect(e.janelas[1]).toMatchObject({ minimizada: false, params: { caso: 'd1-02' } });
    // sem params: só foca e mantém os que tinha
    e = aplicar(e, { tipo: 'abrir', janela: 'agenda', params: { item: 'tec:sql-count' } }, { tipo: 'abrir', janela: 'correio' });
    expect(e.janelas.find((j) => j.tipo === 'correio')?.params).toEqual({ caso: 'd1-02' });
  });

  it('fechar foca a de baixo que não está minimizada', () => {
    let e = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio' }, { tipo: 'abrir', janela: 'agenda' }, { tipo: 'abrir', janela: 'manual' });
    e = aplicar(e, { tipo: 'minimizar', janela: 'agenda' });
    expect(e.focada).toBe('manual');
    e = aplicar(e, { tipo: 'fechar', janela: 'manual' });
    expect(ordem(e)).toEqual(['correio', 'agenda']);
    expect(e.focada).toBe('correio');
  });

  it('minimizar a focada passa o foco; focar uma minimizada a restaura', () => {
    let e = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio' }, { tipo: 'abrir', janela: 'agenda' });
    e = aplicar(e, { tipo: 'minimizar', janela: 'agenda' });
    expect(e.focada).toBe('correio');
    expect(e.janelas[1].minimizada).toBe(true);
    e = aplicar(e, { tipo: 'focar', janela: 'agenda' });
    expect(e.focada).toBe('agenda');
    expect(e.janelas[1]).toMatchObject({ tipo: 'agenda', minimizada: false });
  });

  it('alternar com 3 janelas percorre todas e volta à primeira em 3 passos', () => {
    const e0 = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio' }, { tipo: 'abrir', janela: 'agenda' }, { tipo: 'abrir', janela: 'manual' });
    const e1 = reduzirJanelas(e0, { tipo: 'alternar' });
    expect(ordem(e1)).toEqual(['manual', 'correio', 'agenda']);
    expect(e1.focada).toBe('agenda');
    const e2 = reduzirJanelas(e1, { tipo: 'alternar' });
    expect(e2.focada).toBe('correio');
    const e3 = reduzirJanelas(e2, { tipo: 'alternar' });
    expect(e3.focada).toBe('manual');
    expect(e3).toEqual(e0);
  });

  it('encaixar à esquerda e à direita e maximizar de volta', () => {
    let e = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio' }, { tipo: 'abrir', janela: 'terminal' });
    e = aplicar(e, { tipo: 'encaixar', janela: 'correio', encaixe: 'esquerda' });
    expect(e.janelas.find((j) => j.tipo === 'correio')?.encaixe).toBe('esquerda');
    expect(e.focada).toBe('correio');
    e = aplicar(e, { tipo: 'focar', janela: 'terminal' }, { tipo: 'encaixarFocada', encaixe: 'direita' });
    expect(e.janelas.find((j) => j.tipo === 'terminal')?.encaixe).toBe('direita');
    e = aplicar(e, { tipo: 'encaixarFocada', encaixe: 'max' });
    expect(e.janelas.find((j) => j.tipo === 'terminal')?.encaixe).toBe('max');
    expect(e.janelas.find((j) => j.tipo === 'correio')?.encaixe).toBe('esquerda');
  });

  it('ações sobre janela fechada devolvem o mesmo estado', () => {
    const e = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio' });
    for (const a of [
      { tipo: 'focar', janela: 'agenda' }, { tipo: 'fechar', janela: 'agenda' }, { tipo: 'minimizar', janela: 'agenda' },
      { tipo: 'encaixar', janela: 'agenda', encaixe: 'esquerda' },
    ] as AcaoJanela[]) expect(reduzirJanelas(e, a)).toBe(e);
    expect(reduzirJanelas(ESTADO_INICIAL, { tipo: 'fecharFocada' })).toBe(ESTADO_INICIAL);
    expect(reduzirJanelas(ESTADO_INICIAL, { tipo: 'encaixarFocada', encaixe: 'direita' })).toBe(ESTADO_INICIAL);
    expect(reduzirJanelas(ESTADO_INICIAL, { tipo: 'alternar' })).toBe(ESTADO_INICIAL);
  });

  it('focada é null com tudo fechado ou minimizado', () => {
    expect(ESTADO_INICIAL).toEqual({ janelas: [], focada: null });
    let e = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio' }, { tipo: 'abrir', janela: 'agenda' });
    e = aplicar(e, { tipo: 'minimizar', janela: 'agenda' }, { tipo: 'minimizar', janela: 'correio' });
    expect(e.focada).toBeNull();
    expect(reduzirJanelas(e, { tipo: 'fecharFocada' })).toBe(e);
    e = aplicar(e, { tipo: 'fechar', janela: 'agenda' }, { tipo: 'fechar', janela: 'correio' });
    expect(e).toEqual({ janelas: [], focada: null });
  });

  it('fecharFocada fecha a do topo', () => {
    const e = aplicar(ESTADO_INICIAL, { tipo: 'abrir', janela: 'correio' }, { tipo: 'abrir', janela: 'agenda' }, { tipo: 'fecharFocada' });
    expect(ordem(e)).toEqual(['correio']);
    expect(e.focada).toBe('correio');
  });
});

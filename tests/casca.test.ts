import { describe, expect, it } from 'vitest';
import { CHAVE_CASCA, escolherCasca, rodandoNoDesktop } from '../src/app/casca';

function sessaoFalsa(inicial: Record<string, string> = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    dados,
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => { dados.set(k, v); },
    removeItem: (k: string) => { dados.delete(k); },
  };
}

describe('escolha da casca', () => {
  it('no desktop sempre o AuroraOS, qualquer hash', () => {
    for (const hash of ['', '#/', '#/site', '#/perfil', '#/caso/d1-01', '#/os']) {
      expect(escolherCasca({ desktop: true, hash, sessao: sessaoFalsa() }), hash).toBe('os');
    }
    expect(escolherCasca({ desktop: true, hash: '#/' })).toBe('os');
  });
  it('#/os abre o AuroraOS e marca a sessão; depois #/caso/d1-01 continua no AuroraOS', () => {
    const sessao = sessaoFalsa();
    expect(escolherCasca({ desktop: false, hash: '#/os', sessao })).toBe('os');
    expect(sessao.dados.get(CHAVE_CASCA)).toBe('os');
    expect(escolherCasca({ desktop: false, hash: '#/caso/d1-01', sessao })).toBe('os');
    expect(escolherCasca({ desktop: false, hash: '#/os/qualquer', sessao: sessaoFalsa() })).toBe('os');
  });
  it('#/site volta ao site e apaga a marca', () => {
    const sessao = sessaoFalsa({ [CHAVE_CASCA]: 'os' });
    expect(escolherCasca({ desktop: false, hash: '#/site', sessao })).toBe('site');
    expect(sessao.dados.has(CHAVE_CASCA)).toBe(false);
    expect(escolherCasca({ desktop: false, hash: '#/caso/d1-01', sessao })).toBe('site');
  });
  it('sem desktop e sem marca: site, também em #/ e #/perfil', () => {
    for (const hash of ['', '#/', '#/perfil', '#/caso/d1-01', '#/selecao']) {
      expect(escolherCasca({ desktop: false, hash, sessao: sessaoFalsa() }), hash).toBe('site');
    }
    expect(escolherCasca({ desktop: false, hash: '#/' })).toBe('site');
  });
  it('sessão indisponível não quebra', () => {
    const quebrada = {
      getItem: () => { throw new Error('bloqueado'); },
      setItem: () => { throw new Error('bloqueado'); },
      removeItem: () => { throw new Error('bloqueado'); },
    };
    expect(escolherCasca({ desktop: false, hash: '#/os', sessao: quebrada })).toBe('os');
    expect(escolherCasca({ desktop: false, hash: '#/site', sessao: quebrada })).toBe('site');
    expect(escolherCasca({ desktop: false, hash: '#/perfil', sessao: quebrada })).toBe('site');
    expect(escolherCasca({ desktop: false, hash: '#/os' })).toBe('os');
  });
  it('rodandoNoDesktop só com plataforma desktop', () => {
    expect(rodandoNoDesktop({ detetiveDesktop: { plataforma: 'desktop' } })).toBe(true);
    expect(rodandoNoDesktop({ detetiveDesktop: { plataforma: 'web' } })).toBe(false);
    expect(rodandoNoDesktop({ detetiveDesktop: {} })).toBe(false);
    expect(rodandoNoDesktop({})).toBe(false);
    expect(rodandoNoDesktop()).toBe(false); // sem argumento lê window, que não existe no Node
  });
});

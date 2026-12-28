import { describe, expect, it } from 'vitest';
import { CHAVE_PERFIL, escolherTema, lerPerfil, novoPerfil, salvarPerfil, validarNome } from '../../src/os/perfil';

const kv = (v: string | null) => ({ getItem: (k: string) => (k === CHAVE_PERFIL ? v : null) });

describe('perfil local do AuroraOS', () => {
  it('JSON quebrado ou sem nome dá null', () => {
    expect(lerPerfil(kv(null))).toBeNull();
    expect(lerPerfil(kv('{quebrado'))).toBeNull();
    expect(lerPerfil(kv('"texto"'))).toBeNull();
    expect(lerPerfil(kv('null'))).toBeNull();
    expect(lerPerfil(kv('{"tema":"retro"}'))).toBeNull();
    expect(lerPerfil(kv('{"nome":"   "}'))).toBeNull();
    expect(lerPerfil(kv('{"nome":42}'))).toBeNull();
    expect(lerPerfil({ getItem: () => { throw new Error('sem acesso'); } })).toBeNull();
  });

  it('tema desconhecido ou ausente vai para o Clássico (o padrão)', () => {
    expect(lerPerfil(kv('{"nome":"Alex","tema":"neon","criadoEm":"2026-12-26T10:00:00.000Z"}'))).toEqual({ nome: 'Alex', tema: 'classico', criadoEm: '2026-12-26T10:00:00.000Z' });
    expect(lerPerfil(kv('{"nome":"Alex"}'))?.tema).toBe('classico');
    expect(lerPerfil(kv('{"nome":"Alex","tema":"retro"}'))?.tema).toBe('retro');
    expect(lerPerfil(kv('{"nome":"Alex","tema":"classico"}'))?.tema).toBe('classico');
  });

  it('Corporativo de fábrica (perfil antigo, sem escolha) vira Clássico; o escolhido no crachá fica', () => {
    expect(lerPerfil(kv('{"nome":"Alex","tema":"corporativo","criadoEm":"x"}'))).toEqual({ nome: 'Alex', tema: 'classico', criadoEm: 'x' });
    expect(lerPerfil(kv('{"nome":"Alex","tema":"corporativo","temaEscolhido":true,"criadoEm":"x"}')))
      .toEqual({ nome: 'Alex', tema: 'corporativo', temaEscolhido: true, criadoEm: 'x' });
    expect(lerPerfil(kv('{"nome":"Alex","tema":"retro","temaEscolhido":true}'))?.temaEscolhido).toBe(true);
    expect(lerPerfil(kv('{"nome":"Alex","tema":"retro","temaEscolhido":"sim"}'))).not.toHaveProperty('temaEscolhido');
  });

  it('escolherTema marca a escolha (o Corporativo escolhido não volta ao padrão)', () => {
    const p = novoPerfil('Alex', new Date('2026-12-26T10:00:00Z'));
    const q = escolherTema(p, 'corporativo');
    expect(q).toEqual({ ...p, tema: 'corporativo', temaEscolhido: true });
    const mem = new Map<string, string>();
    const loja = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    salvarPerfil(loja, q);
    expect(lerPerfil(loja)?.tema).toBe('corporativo');
  });

  it('validarNome', () => {
    expect(validarNome('  ')).toBe('Escreva o nome que vai no crachá.');
    expect(validarNome('a'.repeat(41))).toBe('Use até 40 caracteres.');
    expect(validarNome('a'.repeat(40))).toBeNull();
    expect(validarNome(' Alex M. ')).toBeNull();
  });

  it('novoPerfil apara o nome e começa no Clássico', () => {
    expect(novoPerfil('  Alex M. ', new Date('2026-12-26T10:00:00Z'))).toEqual({ nome: 'Alex M.', tema: 'classico', criadoEm: '2026-12-26T10:00:00.000Z' });
  });

  it('salvar e ler devolve o mesmo perfil', () => {
    const mem = new Map<string, string>();
    const loja = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    const p = { nome: 'Alex', tema: 'retro' as const, criadoEm: '2026-12-26T10:00:00.000Z' };
    salvarPerfil(loja, p);
    expect(lerPerfil(loja)).toEqual(p);
    expect(() => salvarPerfil({ setItem: () => { throw new Error('cheio'); } }, p)).not.toThrow();
  });
});

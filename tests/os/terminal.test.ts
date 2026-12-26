import { describe, expect, it } from 'vitest';
import { MIN_PAINEL, PASSO_TECLADO, limitarDivisor, passoDoTeclado } from '../../src/os/terminal/divisor';
import { CHAVE_RASCUNHO, LIMITE_RASCUNHO, RASCUNHO_INICIAL, guardarRascunho, lerRascunho } from '../../src/os/terminal/rascunho';

/** Armazenamento em memória para os testes. */
function memoria(inicial: Record<string, string> = {}) {
  const m = new Map(Object.entries(inicial));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('divisor do Terminal', () => {
  it('limitarDivisor respeita o mínimo dos dois painéis', () => {
    expect(MIN_PAINEL).toBe(120);
    expect(limitarDivisor(300, 600)).toBe(300);
    expect(limitarDivisor(10, 600)).toBe(120);
    expect(limitarDivisor(-50, 600)).toBe(120);
    expect(limitarDivisor(590, 600)).toBe(480);
    expect(limitarDivisor(120, 600)).toBe(120);
    expect(limitarDivisor(480, 600)).toBe(480);
  });

  it('tela baixa demais divide ao meio', () => {
    expect(limitarDivisor(10, 200)).toBe(100);
    expect(limitarDivisor(190, 200)).toBe(100);
    expect(limitarDivisor(50, 0)).toBe(0);
    expect(limitarDivisor(120, 240)).toBe(120);
  });

  it('setas andam 24 px, Home e End vão aos limites', () => {
    expect(PASSO_TECLADO).toBe(24);
    expect(passoDoTeclado(300, 'ArrowUp', 600)).toBe(276);
    expect(passoDoTeclado(300, 'ArrowDown', 600)).toBe(324);
    expect(passoDoTeclado(130, 'ArrowUp', 600)).toBe(120);
    expect(passoDoTeclado(470, 'ArrowDown', 600)).toBe(480);
    expect(passoDoTeclado(300, 'Home', 600)).toBe(120);
    expect(passoDoTeclado(300, 'End', 600)).toBe(480);
    expect(passoDoTeclado(80, 'ArrowDown', 200)).toBe(100);
  });
});

describe('rascunho do Terminal', () => {
  it('rascunho: vazio ou lixo dá o inicial; salvo volta igual; texto enorme não é guardado', () => {
    expect(CHAVE_RASCUNHO).toBe('detetive.os.terminal');
    expect(RASCUNHO_INICIAL).toBe('-- Terminal livre: explore o banco de treinamento\nSELECT * FROM clientes LIMIT 10;\n');
    expect(lerRascunho(memoria())).toBe(RASCUNHO_INICIAL);
    expect(lerRascunho(memoria({ [CHAVE_RASCUNHO]: '' }))).toBe(RASCUNHO_INICIAL);
    expect(lerRascunho(memoria({ [CHAVE_RASCUNHO]: '{quebrado' }))).toBe(RASCUNHO_INICIAL);
    expect(lerRascunho(memoria({ [CHAVE_RASCUNHO]: '{"sql":42}' }))).toBe(RASCUNHO_INICIAL);
    expect(lerRascunho(memoria({ [CHAVE_RASCUNHO]: 'null' }))).toBe(RASCUNHO_INICIAL);
    expect(lerRascunho(memoria({ [CHAVE_RASCUNHO]: '{"sql":"   \\n "}' }))).toBe(RASCUNHO_INICIAL);
    expect(lerRascunho({ getItem: () => { throw new Error('sem acesso'); } })).toBe(RASCUNHO_INICIAL);

    const kv = memoria();
    const sql = "SELECT nome, 'ç ã \"x\"' FROM clientes\nWHERE id = 1;";
    guardarRascunho(kv, sql);
    expect(lerRascunho(kv)).toBe(sql);

    guardarRascunho(kv, 'x'.repeat(LIMITE_RASCUNHO + 1));
    expect(lerRascunho(kv)).toBe(sql);
    expect(LIMITE_RASCUNHO).toBe(100_000);
    guardarRascunho(kv, 'y'.repeat(LIMITE_RASCUNHO));
    expect(lerRascunho(kv)).toBe('y'.repeat(LIMITE_RASCUNHO));

    // Armazenamento cheio ou bloqueado: não derruba a tela.
    expect(() => guardarRascunho({ setItem: () => { throw new Error('cheio'); } }, 'SELECT 1')).not.toThrow();
  });

  it('rascunho com chave própria não mistura com o do Terminal', () => {
    const kv = memoria();
    guardarRascunho(kv, 'SELECT 1 AS terminal');
    guardarRascunho(kv, 'SELECT 2 AS servidor', 'detetive.os.servidor');
    expect(lerRascunho(kv)).toBe('SELECT 1 AS terminal');
    expect(lerRascunho(kv, 'detetive.os.servidor')).toBe('SELECT 2 AS servidor');
    expect([...kv.m.keys()].sort()).toEqual([CHAVE_RASCUNHO, 'detetive.os.servidor'].sort());
    expect(lerRascunho(memoria(), 'detetive.os.servidor')).toBe(RASCUNHO_INICIAL);
    expect(lerRascunho(memoria(), 'detetive.os.servidor', '-- outro')).toBe('-- outro');
  });
});

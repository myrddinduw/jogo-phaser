import { describe, expect, it } from 'vitest';
import { compareResults } from '../src/engine/compare';
import type { CompareRules, QueryResult } from '../src/engine/types';

const R = (columns: string[], rows: (string | null)[][]): QueryResult => ({ columns, types: columns.map(() => 'VARCHAR'), rows });
const base: CompareRules = { ordem: false, tolerancia: 0.001, nomesColunas: false };

describe('compareResults', () => {
  it('ignora a ordem quando ordem=false', () => {
    expect(compareResults(R(['a'], [['2'], ['1']]), R(['a'], [['1'], ['2']]), base).ok).toBe(true);
  });
  it('exige a ordem quando ordem=true', () => {
    const v = compareResults(R(['a'], [['2'], ['1']]), R(['a'], [['1'], ['2']]), { ...base, ordem: true });
    expect(v.ok).toBe(false);
    expect(v.problemas).toContain('A ordem das linhas importa neste caso.');
  });
  it('trata 10.50 e 10.5 como iguais', () => {
    expect(compareResults(R(['v'], [['10.50']]), R(['v'], [['10.5']]), { ...base, tolerancia: 0 }).ok).toBe(true);
    expect(compareResults(R(['v'], [['10.5004']]), R(['v'], [['10.5']]), base).ok).toBe(true);
  });
  it('NULL não é o texto NULL', () => {
    expect(compareResults(R(['a'], [[null]]), R(['a'], [['NULL']]), base).ok).toBe(false);
  });
  it('ignora nomes de colunas por padrão e cobra quando pedido', () => {
    expect(compareResults(R(['x'], [['1']]), R(['a'], [['1']]), base).ok).toBe(true);
    const v = compareResults(R(['x'], [['1']]), R(['a'], [['1']]), { ...base, nomesColunas: true });
    expect(v.ok).toBe(false);
    expect(v.problemas[0]).toMatch(/nomes das colunas devem ser: a/);
  });
  it('explica diferença de linhas e de colunas', () => {
    expect(compareResults(R(['a'], [['1']]), R(['a'], [['1'], ['2']]), base).problemas).toContain('Seu resultado tem 1 linha; o esperado tem 2.');
    expect(compareResults(R(['a', 'b'], [['1', '2']]), R(['a'], [['1']]), base).problemas[0]).toMatch(/2 colunas; o esperado tem 1/);
    expect(compareResults(R(['a'], [['3']]), R(['a'], [['1']]), base).problemas).toContain('Há linhas diferentes do esperado.');
  });
});

describe('diagnóstico sem entregar a resposta (emenda 20/12)', () => {
  it('mostra até 5 linhas extras de quem joga e o total', () => {
    const user = R(['a'], [['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8']]);
    const v = compareResults(user, R(['a'], [['1']]), base);
    expect(v.extras).toEqual({ total: 7, amostra: [['2'], ['3'], ['4'], ['5'], ['6']] });
    expect(v.faltando).toBe(0);
    expect(v.problemas).toContain('7 linhas do seu resultado não deveriam estar aí.');
  });
  it('conta as que faltam sem mostrá-las', () => {
    const v = compareResults(R(['a'], [['1']]), R(['a'], [['1'], ['2'], ['3']]), base);
    expect(v.faltando).toBe(2);
    expect(v.extras).toEqual({ total: 0, amostra: [] });
    expect(v.problemas).toContain('Faltam 2 linhas.');
    expect(JSON.stringify(v)).not.toContain('"3"');
  });
  it('usa o singular', () => {
    const v = compareResults(R(['a'], [['1'], ['9']]), R(['a'], [['1'], ['2'], ['3']]), base);
    expect(v.problemas).toContain('1 linha do seu resultado não deveria estar aí.');
    expect(v.problemas).toContain('Faltam 2 linhas.');
    expect(compareResults(R(['a'], [['1']]), R(['a'], [['1'], ['2']]), base).problemas).toContain('Falta 1 linha.');
  });
  it('aponta a primeira coluna com valores diferentes quando o número de linhas bate', () => {
    const v = compareResults(R(['a', 'b'], [['1', 'x'], ['2', 'y']]), R(['a', 'b'], [['1', 'x'], ['2', 'z']]), base);
    expect(v.colunaSuspeita).toBe(1);
    expect(v.problemas).toContain('A 2ª coluna tem valores diferentes do esperado.');
  });
  it('distingue NULL de texto NULL', () => {
    const v = compareResults(R(['a'], [[null]]), R(['a'], [['NULL']]), base);
    expect(v.ok).toBe(false);
    expect(v.extras).toEqual({ total: 1, amostra: [[null]] });
    expect(v.faltando).toBe(1);
    expect(v.colunaSuspeita).toBe(0);
  });
  it('10.50 e 10.5 não viram extras', () => {
    const v = compareResults(R(['v'], [['10.50'], ['1']]), R(['v'], [['10.5'], ['2']]), base);
    expect(v.extras).toEqual({ total: 1, amostra: [['1']] });
    expect(v.faltando).toBe(1);
  });
  it('sem diagnóstico de linhas quando o número de colunas difere', () => {
    const v = compareResults(R(['a'], [['1']]), R(['a', 'b'], [['1', '2']]), base);
    expect(v.extras).toBeUndefined();
    expect(v.faltando).toBeUndefined();
  });
});

describe('tolerância numérica por diferença: |a − b| ≤ tolerância', () => {
  const tol = (t: number) => ({ ...base, tolerancia: t });
  it('aceita diferença pequena que atravessa a borda do arredondamento', () => {
    // Arredondando para 2 casas: 1.004 → 1.00 e 1.006 → 1.01 (antes dava errado); a diferença é só 0.002.
    expect(compareResults(R(['v'], [['1.004']]), R(['v'], [['1.006']]), tol(0.01)).ok).toBe(true);
    // 0.0004 vs 0.0006 com tolerância 0.001: 0.000 vs 0.001 no arredondamento; diferença 0.0002.
    expect(compareResults(R(['v'], [['0.0004']]), R(['v'], [['0.0006']]), base).ok).toBe(true);
  });
  it('aceita diferença exatamente igual à tolerância (sem erro de ponto flutuante)', () => {
    expect(compareResults(R(['v'], [['0.3']]), R(['v'], [['0.305']]), tol(0.005)).ok).toBe(true);
    expect(compareResults(R(['v'], [['10.1']]), R(['v'], [['10.2']]), tol(0.1)).ok).toBe(true);
  });
  it('tolerância maior que 1 vale como diferença (antes virava arredondamento para inteiro)', () => {
    expect(compareResults(R(['v'], [['1']]), R(['v'], [['9']]), tol(10)).ok).toBe(true);
    expect(compareResults(R(['v'], [['1']]), R(['v'], [['12']]), tol(10)).ok).toBe(false);
  });
  it('recusa diferença maior que a tolerância', () => {
    expect(compareResults(R(['v'], [['2.0049']]), R(['v'], [['1.995']]), tol(0.005)).ok).toBe(false);
    expect(compareResults(R(['v'], [['10.5']]), R(['v'], [['10.502']]), base).ok).toBe(false);
  });
  it('casa linhas sem ordem com tolerância e confere a ordem com tolerância', () => {
    const user = R(['k', 'v'], [['b', '2.0004'], ['a', '1.0006']]);
    const esp = R(['k', 'v'], [['a', '1.0004'], ['b', '2.0006']]);
    expect(compareResults(user, esp, base).ok).toBe(true);
    const v = compareResults(user, esp, { ...base, ordem: true });
    expect(v.problemas).toEqual(['A ordem das linhas importa neste caso.']);
    expect(compareResults(R(['v'], [['1.0004'], ['2']]), R(['v'], [['1.0006'], ['2']]), { ...base, ordem: true }).ok).toBe(true);
  });
  it('texto continua exato e número não casa com texto', () => {
    expect(compareResults(R(['v'], [['abc']]), R(['v'], [['abc ']]), base).ok).toBe(false);
    expect(compareResults(R(['v'], [['1']]), R(['v'], [['um']]), base).ok).toBe(false);
  });
  it('diagnóstico e coluna suspeita usam a mesma regra', () => {
    const v = compareResults(R(['a', 'b'], [['x', '1.004'], ['y', '5']]), R(['a', 'b'], [['x', '1.006'], ['y', '6']]), tol(0.01));
    expect(v.extras).toEqual({ total: 1, amostra: [['y', '5']] });
    expect(v.faltando).toBe(1);
    expect(v.colunaSuspeita).toBe(1);
  });
});

describe('pareamento com tolerância acha o pareamento válido, se existe (achado da revisão final)', () => {
  const tol = { ...base, tolerancia: 0.01 };
  it('uma coluna: [1.009, 1.001] casa com [1.0, 1.015]', () => {
    const v = compareResults(R(['v'], [['1.009'], ['1.001']]), R(['v'], [['1.0'], ['1.015']]), tol);
    expect(v.ok).toBe(true);
    expect(v.extras).toEqual({ total: 0, amostra: [] });
    expect(v.faltando).toBe(0);
  });
  it('mesma coisa com texto e outra coluna numérica junto', () => {
    const user = R(['k', 'v', 'n'], [['a', '1.009', '7'], ['a', '1.001', '7'], ['b', '3', '1']]);
    const esp = R(['k', 'v', 'n'], [['b', '3', '1'], ['a', '1.0', '7'], ['a', '1.015', '7']]);
    expect(compareResults(user, esp, tol).ok).toBe(true);
  });
  it('duas colunas numéricas que variam: acha o pareamento', () => {
    // greedy: (1.009, 2.009) casaria com (1.0, 2.0) e (1.001, 2.001) ficaria sem par com (1.015, 2.015)
    const user = R(['x', 'y'], [['1.009', '2.009'], ['1.001', '2.001']]);
    const esp = R(['x', 'y'], [['1.0', '2.0'], ['1.015', '2.015']]);
    expect(compareResults(user, esp, tol).ok).toBe(true);
  });
  it('quando não há pareamento completo, conta o mínimo de sobras', () => {
    const v = compareResults(R(['v'], [['1.009'], ['1.001'], ['5']]), R(['v'], [['1.0'], ['1.015'], ['6']]), tol);
    expect(v.ok).toBe(false);
    expect(v.extras).toEqual({ total: 1, amostra: [['5']] });
    expect(v.faltando).toBe(1);
  });
  it('muitas linhas, todas um pouco diferentes, continua rápido', () => {
    const n = 3000;
    const user = R(['x', 'y'], Array.from({ length: n }, (_, i) => [String(i + 0.004), String(2 * i + 0.004)]));
    const esp = R(['x', 'y'], Array.from({ length: n }, (_, i) => [String(n - 1 - i), String(2 * (n - 1 - i))]));
    const t = Date.now();
    expect(compareResults(user, esp, tol).ok).toBe(true);
    expect(Date.now() - t).toBeLessThan(2000);
  });
});

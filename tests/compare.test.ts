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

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

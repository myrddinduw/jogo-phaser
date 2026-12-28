import { describe, expect, it } from 'vitest';
import { amostraDaDiferenca, amostraNoErro, compareResults, diffLigado, MAX_AMOSTRA_DIFF } from '../src/engine/compare';
import type { CompareRules, QueryResult } from '../src/engine/types';

const R = (columns: string[], rows: (string | null)[][]): QueryResult => ({ columns, types: columns.map(() => 'VARCHAR'), rows });
const conjunto: CompareRules = { ordem: false, tolerancia: 0.001, nomesColunas: false };
const sequencia: CompareRules = { ...conjunto, ordem: true };
const col = (...vs: string[]) => vs.map((v) => [v]);

describe('amostraDaDiferenca', () => {
  it('conjunto: linhas que sobram (na ordem de quem joga) e que faltam (na ordem da oficial), até 3 de cada', () => {
    const oficial = R(['id'], col('1', '2', '3', '4', '5', '6', '7'));
    const sua = R(['id'], col('9', '1', '8', '2', '10', '11', '12'));
    const a = amostraDaDiferenca(oficial, sua, conjunto)!;
    expect(MAX_AMOSTRA_DIFF).toBe(3);
    expect(a.sobrando).toEqual(col('9', '8', '10'));
    expect(a.faltando).toEqual(col('3', '4', '5'));
    expect(a.totalSobrando).toBe(5);
    expect(a.totalFaltando).toBe(5);
    expect(a.foraDeOrdem).toBeUndefined();
  });

  it('conjunto: ordem diferente não é diferença; repetida conta como multiconjunto', () => {
    expect(amostraDaDiferenca(R(['a'], col('1', '2', '3', '4')), R(['a'], col('4', '3', '2', '1')), conjunto))
      .toEqual({ sobrando: [], faltando: [], totalSobrando: 0, totalFaltando: 0 });
    const a = amostraDaDiferenca(R(['a'], col('1', '2', '3', '4')), R(['a'], col('1', '1', '2', '3', '4')), conjunto)!;
    expect(a.sobrando).toEqual(col('1'));
    expect(a.faltando).toEqual([]);
  });

  it('sequência: com as mesmas linhas fora de ordem, aponta a primeira posição que diverge', () => {
    const oficial = R(['id', 'v'], [['1', 'a'], ['2', 'b'], ['3', 'c'], ['4', 'd']]);
    const sua = R(['id', 'v'], [['1', 'a'], ['3', 'c'], ['2', 'b'], ['4', 'd']]);
    const a = amostraDaDiferenca(oficial, sua, sequencia)!;
    expect(a.sobrando).toEqual([]);
    expect(a.faltando).toEqual([]);
    expect(a.foraDeOrdem).toEqual({ linha: 2, sua: ['3', 'c'], oficial: ['2', 'b'] });
    // Em modo conjunto a mesma entrega não tem diferença nenhuma.
    expect(amostraDaDiferenca(oficial, sua, conjunto)!.foraDeOrdem).toBeUndefined();
  });

  it('sequência: com linhas diferentes, mostra sobrando e faltando como no conjunto (sem foraDeOrdem)', () => {
    const a = amostraDaDiferenca(R(['a'], col('1', '2', '3', '4')), R(['a'], col('1', '2', '3', '5')), sequencia)!;
    expect(a.sobrando).toEqual(col('5'));
    expect(a.faltando).toEqual(col('4'));
    expect(a.foraDeOrdem).toBeUndefined();
  });

  it('tolerância numérica: valor dentro da tolerância não aparece; fora aparece nos dois lados', () => {
    const oficial = R(['id', 'total'], [['1', '10.5'], ['2', '20.25'], ['3', '30'], ['4', '40']]);
    const sua = R(['id', 'total'], [['1', '10.5004'], ['2', '20.250'], ['3', '30.01'], ['4', '40']]);
    const a = amostraDaDiferenca(oficial, sua, conjunto)!;
    expect(a.sobrando).toEqual([['3', '30.01']]);
    expect(a.faltando).toEqual([['3', '30']]);
    // Com tolerância maior, 30.01 passa.
    expect(amostraDaDiferenca(oficial, sua, { ...conjunto, tolerancia: 0.05 })!.totalFaltando).toBe(0);
    // 10.50 e 10.5 são o mesmo número mesmo com tolerância zero.
    expect(amostraDaDiferenca(R(['v'], col('10.5', '1', '2', '3')), R(['v'], col('10.50', '1', '2', '3')), { ...conjunto, tolerancia: 0 })!.totalSobrando).toBe(0);
  });

  it('tolerância: pareia pelo máximo, sem marcar como faltando a linha que tinha par', () => {
    // 1.0005 casa com 1 e com 1.001; o pareamento guloso erraria e deixaria 1.001 sem par.
    const a = amostraDaDiferenca(R(['v', 'w'], [['1', 'x'], ['1.001', 'x'], ['7', 'y'], ['8', 'y']]),
      R(['v', 'w'], [['1.0005', 'x'], ['1.0015', 'x'], ['7', 'y'], ['8', 'y']]), conjunto)!;
    expect(a.totalSobrando).toBe(0);
    expect(a.totalFaltando).toBe(0);
  });

  it('número de colunas diferente: não há amostra (as linhas não se comparam)', () => {
    expect(amostraDaDiferenca(R(['a', 'b'], [['1', 'x']]), R(['a'], col('1')), conjunto)).toBeNull();
  });

  it('nomes de colunas diferentes: a amostra compara as linhas pela posição, com ou sem nomes_colunas', () => {
    const oficial = R(['id', 'nome'], [['1', 'Ana'], ['2', 'Bia'], ['3', 'Caio'], ['4', 'Duda']]);
    const sua = R(['codigo', 'cliente'], [['1', 'Ana'], ['2', 'Bia'], ['3', 'Caio'], ['5', 'Eva']]);
    for (const regras of [conjunto, { ...conjunto, nomesColunas: true }]) {
      const a = amostraDaDiferenca(oficial, sua, regras)!;
      expect(a.sobrando).toEqual([['5', 'Eva']]);
      expect(a.faltando).toEqual([['4', 'Duda']]);
    }
    // Só o nome errado: nenhuma linha de diferença.
    expect(amostraDaDiferenca(oficial, R(['x', 'y'], oficial.rows), { ...conjunto, nomesColunas: true })!.totalFaltando).toBe(0);
  });

  it('NULL não é o texto NULL', () => {
    const a = amostraDaDiferenca(R(['a'], [[null], ['1'], ['2'], ['3']]), R(['a'], [['NULL'], ['1'], ['2'], ['3']]), conjunto)!;
    expect(a.sobrando).toEqual([['NULL']]);
    expect(a.faltando).toEqual([[null]]);
  });
});

describe('diffLigado', () => {
  it('só na base de treino, sem sem_diff e com a oficial de mais de 3 linhas', () => {
    expect(diffLigado({ semente: 1, semDiff: false, linhasOficiais: 4 })).toBe(true);
    expect(diffLigado({ semente: 1, semDiff: false, linhasOficiais: 3 })).toBe(false);
    expect(diffLigado({ semente: 1, semDiff: false, linhasOficiais: 0 })).toBe(false);
    expect(diffLigado({ semente: 1, semDiff: true, linhasOficiais: 50 })).toBe(false);
    expect(diffLigado({ semente: 2, semDiff: false, linhasOficiais: 50 })).toBe(false);
  });
});

describe('amostraNoErro', () => {
  const oficial = R(['id'], col('1', '2', '3', '4', '5'));
  const sua = R(['id'], col('1', '2', '3', '9'));
  const v = compareResults(sua, oficial, conjunto);
  it('com o diff ligado e a entrega errada, a amostra', () => {
    expect(amostraNoErro(v, oficial, sua, conjunto, { semente: 1, semDiff: false })).toMatchObject({ sobrando: col('9'), faltando: col('4', '5') });
  });
  it('nada no acerto, na base B, com sem_diff, com a oficial de até 3 linhas ou sem linha de diferença', () => {
    expect(amostraNoErro(compareResults(oficial, oficial, conjunto), oficial, oficial, conjunto, { semente: 1, semDiff: false })).toBeNull();
    expect(amostraNoErro(v, oficial, sua, conjunto, { semente: 2, semDiff: false })).toBeNull();
    expect(amostraNoErro(v, oficial, sua, conjunto, { semente: 1, semDiff: true })).toBeNull();
    const pequena = R(['id'], col('1', '2', '3'));
    expect(amostraNoErro(compareResults(sua, pequena, conjunto), pequena, sua, conjunto, { semente: 1, semDiff: false })).toBeNull();
    // Só o nome da coluna errado: nada a mostrar.
    const nomes = { ...conjunto, nomesColunas: true };
    const renomeada = R(['x'], oficial.rows);
    expect(amostraNoErro(compareResults(renomeada, oficial, nomes), oficial, renomeada, nomes, { semente: 1, semDiff: false })).toBeNull();
    // Colunas a menos: as linhas não se comparam.
    const outra = R(['a', 'b'], oficial.rows.map((r) => [...r, 'x']));
    expect(amostraNoErro(compareResults(sua, outra, conjunto), outra, sua, conjunto, { semente: 1, semDiff: false })).toBeNull();
  });
  it('na sequência, só a ordem errada ainda mostra onde muda', () => {
    const invertida = R(['id'], [...oficial.rows].reverse());
    const seq = compareResults(invertida, oficial, sequencia);
    expect(amostraNoErro(seq, oficial, invertida, sequencia, { semente: 1, semDiff: false })?.foraDeOrdem).toEqual({ linha: 1, sua: ['5'], oficial: ['1'] });
  });
});

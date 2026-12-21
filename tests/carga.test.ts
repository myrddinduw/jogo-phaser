import { describe, expect, it } from 'vitest';
import { generateAurora } from '../src/data/aurora';
import { setorTables } from '../src/data/setores/index';
import { auroraToSql } from '../src/data/toSql';
import { chaveInstancia, sqlDeCarga } from '../src/engine/carga';
import { LOCKDOWN_SQL } from '../src/engine/lockdown';

describe('carga do DuckDB no navegador', () => {
  it('sem base de setor: só o Aurora e depois a trava (Projeto 1 igual)', () => {
    expect(sqlDeCarga(1)).toEqual([auroraToSql(generateAurora(1)), LOCKDOWN_SQL]);
    expect(sqlDeCarga(2)).toEqual([auroraToSql(generateAurora(2)), LOCKDOWN_SQL]);
  });

  it('com base de setor: Aurora + tabelas do setor da mesma semente, antes da trava', () => {
    const [carga, trava] = sqlDeCarga(2, 'telecom');
    expect(trava).toBe(LOCKDOWN_SQL);
    expect(carga).toBe(auroraToSql([...generateAurora(2), ...setorTables('telecom', 2)]));
    expect(carga).toContain('CREATE TABLE clientes ');
    expect(carga).toContain('CREATE TABLE tel_clientes ');
    expect(carga).not.toContain('CREATE TABLE seg_');
  });

  it('o banco completa o Aurora com as tabelas ban_', () => {
    expect(sqlDeCarga(1, 'banco')[0]).toMatch(/CREATE TABLE ban_/);
  });

  it('cada semente + base é uma instância própria', () => {
    expect(chaveInstancia(1)).toBe('1');
    expect(chaveInstancia(1, 'telecom')).toBe('1:telecom');
    expect(chaveInstancia(2, 'telecom')).not.toBe(chaveInstancia(1, 'telecom'));
  });
});

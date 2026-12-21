import { generateAurora } from '../data/aurora';
import { setorTables } from '../data/setores/index';
import { auroraToSql } from '../data/toSql';
import type { Setor } from '../selecao/cases';
import { LOCKDOWN_SQL } from './lockdown';

/**
 * Instruções da carga inicial de uma instância do DuckDB, na ordem: os dados (Banco Aurora da semente e, num case
 * da Sala de Cases, as tabelas do setor da mesma semente) e por fim a trava. Depois da trava nada mais é criado.
 */
export function sqlDeCarga(seed: 1 | 2, base?: Setor): [string, string] {
  const tabelas = base ? [...generateAurora(seed), ...setorTables(base, seed)] : generateAurora(seed);
  return [auroraToSql(tabelas), LOCKDOWN_SQL];
}

/** Chave do cache de instâncias: uma por semente (Projeto 1) ou por semente + base de setor. */
export const chaveInstancia = (seed: 1 | 2, base?: Setor): string => (base ? `${seed}:${base}` : String(seed));

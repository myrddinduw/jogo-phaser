import type { Table } from '../aurora';
import { sorteios, tabela } from './util';

export const CIM_UFS: [string, string][] = [['SP', 'Sudeste'], ['RJ', 'Sudeste'], ['MG', 'Sudeste'], ['PR', 'Sul'], ['RS', 'Sul'],
  ['SC', 'Sul'], ['BA', 'Nordeste'], ['PE', 'Nordeste'], ['CE', 'Nordeste'], ['MA', 'Nordeste'], ['GO', 'Centro-Oeste'],
  ['MT', 'Centro-Oeste'], ['DF', 'Centro-Oeste'], ['PA', 'Norte'], ['AM', 'Norte']];
export const CIM_EMPRESAS = ['Pedraluz', 'Cimarra', 'Rochedo', 'Outras'] as const;
export const CIM_TRIMESTRES = ['2024-T1', '2024-T2', '2024-T3', '2024-T4'];

/**
 * Cimentos Pedraluz (fictícia): vendas do mercado de cimento por UF, empresa e trimestre de 2024 (inteligência de mercado).
 * Padrão plantado: no Nordeste, no 2º semestre, a Rochedo (fábrica nova) ganha mercado e a Pedraluz perde participação.
 */
export function gerarCimento(seed: number): Table[] {
  const { int } = sorteios(seed * 101 + 6);
  const mercado = tabela('cim_mercado', ['id INTEGER', 'uf VARCHAR', 'regiao VARCHAR', 'empresa VARCHAR', 'trimestre VARCHAR', 'toneladas INTEGER']);
  for (const tri of CIM_TRIMESTRES) for (const [uf, regiao] of CIM_UFS) {
    const nordeste2s = regiao === 'Nordeste' && tri >= '2024-T3';
    const pesos: Record<string, number> = {
      Pedraluz: nordeste2s ? int(10, 14) : int(24, 32), Cimarra: int(20, 28), Rochedo: nordeste2s ? int(34, 40) : int(14, 20), Outras: int(22, 30),
    };
    const total = int(80, 400) * 1000;
    for (const emp of CIM_EMPRESAS) mercado.rows.push([mercado.rows.length + 1, uf, regiao, emp, tri, Math.round((total * pesos[emp]) / 100)]);
  }
  return [mercado];
}

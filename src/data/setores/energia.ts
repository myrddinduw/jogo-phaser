import type { Table } from '../aurora';
import { sorteios, tabela } from './util';

export const ENE_CIDADES = ['Vale do Sino', 'Pedra Azul', 'Rio Claro do Norte', 'Santa Aurora', 'Campo Verde'];
export const ENE_MESES = ['2024-04', '2024-05', '2024-06', '2024-07', '2024-08', '2024-09'];

/**
 * Luzvale Energia (fictícia): 300 clientes e as faturas de abril a setembro de 2024.
 * Padrão plantado: em Vale do Sino, em agosto e setembro, o consumo sobe (onda de calor) e as faturas
 * com mais de 30 dias de atraso disparam.
 */
export function gerarEnergia(seed: number): Table[] {
  const { int, pick, chance } = sorteios(seed * 101 + 7);
  const clientes = tabela('ene_clientes', ['id INTEGER', 'cidade VARCHAR', 'classe VARCHAR']);
  const faturas = tabela('ene_faturas', ['id INTEGER', 'cliente_id INTEGER', 'mes VARCHAR', 'consumo_kwh INTEGER', 'valor DECIMAL(12,2)', 'dias_atraso INTEGER']);
  for (let id = 1; id <= 300; id++) clientes.rows.push([id, ENE_CIDADES[(id - 1) % ENE_CIDADES.length], pick(['residencial', 'residencial', 'residencial', 'comercial', 'rural'])]);
  for (const mes of ENE_MESES) for (const c of clientes.rows) {
    const quente = c[1] === 'Vale do Sino' && mes >= '2024-08';
    const base = c[2] === 'comercial' ? int(400, 900) : c[2] === 'rural' ? int(250, 600) : int(120, 320);
    const consumo = quente ? Math.round(base * 1.5) : base;
    const atrasada = chance(quente ? 0.4 : 0.06);
    const atraso = atrasada ? int(31, 90) : chance(0.2) ? int(1, 30) : 0;
    faturas.rows.push([faturas.rows.length + 1, c[0], mes, consumo, Math.round(consumo * 0.92 * 100) / 100, atraso]);
  }
  return [clientes, faturas];
}

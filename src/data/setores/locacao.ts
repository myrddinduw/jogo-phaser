import type { Table } from '../aurora';
import { sorteios, tabela } from './util';

/** Frota fixa (igual em toda semente): categoria, quantidade e chance de sair alugado num dia parado. SUV é o padrão plantado (ocupação baixa). */
export const LOC_FROTA: [string, number, number][] = [['economico', 60, 0.6], ['intermediario', 45, 0.5], ['suv', 30, 0.1], ['executivo', 15, 0.4]];
export const LOC_DIAS_MES = 31;

/** Rodavia Locadora (fictícia): frota e locações de março de 2024. Um carro não tem duas locações ao mesmo tempo. */
export function gerarLocacao(seed: number): Table[] {
  const { int, pick, chance } = sorteios(seed * 101 + 4);
  const carros = tabela('loc_carros', ['id INTEGER', 'categoria VARCHAR', 'filial VARCHAR']);
  const locacoes = tabela('loc_locacoes', ['id INTEGER', 'carro_id INTEGER', 'data_retirada DATE', 'dias INTEGER']);
  const brutas: [number, number, number][] = [];
  for (const [categoria, qtd, ocup] of LOC_FROTA) {
    for (let k = 0; k < qtd; k++) {
      const id = carros.rows.length + 1;
      carros.rows.push([id, categoria, pick(['Centro', 'Aeroporto', 'Rodoviaria'])]);
      let dia = 1;
      while (dia <= LOC_DIAS_MES) {
        // Parado um dia com chance (1 - ocupação); senão sai alugado por 1 a 7 dias, sem passar do fim do mês.
        if (!chance(ocup)) { dia++; continue; }
        const dias = Math.min(int(1, 7), LOC_DIAS_MES - dia + 1);
        brutas.push([id, dia, dias]);
        dia += dias;
      }
    }
  }
  brutas.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  locacoes.rows = brutas.map(([carro, dia, dias], i) => [i + 1, carro, `2024-03-${String(dia).padStart(2, '0')}`, dias]);
  return [carros, locacoes];
}

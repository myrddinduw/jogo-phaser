import type { Table } from '../aurora';
import { sorteios, tabela } from './util';

export const TEL_PLANOS: [number, string, string, number][] = [
  [1, 'Pré Turbo', 'pre', 19.9], [2, 'Controle 8GB', 'controle', 39.9], [3, 'Controle 15GB', 'controle', 54.9],
  [4, 'Pós 30GB', 'pos', 89.9], [5, 'Pós 60GB', 'pos', 129.9], [6, 'Família 100GB', 'pos', 219.9],
];
const UFS = ['SP', 'RJ', 'MG', 'PR', 'RS', 'BA', 'PE', 'CE'];
const MESES = ['2024-07', '2024-08', '2024-09'];

/**
 * Ondaviva Telecom (fictícia): 1.500 clientes e os cancelamentos do 3º trimestre de 2024.
 * Padrão plantado: o plano Controle 15GB subiu de preço em julho e cancela muito mais (quase sempre por preço).
 */
export function gerarTelecom(seed: number): Table[] {
  const { int, pick, chance } = sorteios(seed * 101 + 1);
  const planos = tabela('tel_planos', ['id INTEGER', 'nome VARCHAR', 'tipo VARCHAR', 'preco_mensal DECIMAL(12,2)']);
  planos.rows = TEL_PLANOS.map((p) => [...p]);
  const clientes = tabela('tel_clientes', ['id INTEGER', 'plano_id INTEGER', 'uf VARCHAR', 'data_adesao DATE',
    'cancelou INTEGER', 'mes_cancelamento VARCHAR', 'motivo VARCHAR']);
  for (let id = 1; id <= 1500; id++) {
    const plano = pick([1, 1, 2, 2, 3, 3, 4, 4, 5, 6]);
    const planted = plano === 3;
    const cancelou = chance(planted ? 0.3 : 0.05);
    const motivo = !cancelou ? null : planted && chance(0.8) ? 'preco' : pick(['preco', 'cobertura', 'atendimento', 'portabilidade']);
    clientes.rows.push([id, plano, pick(UFS), `${int(2019, 2024)}-${String(int(1, 6)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
      cancelou ? 1 : 0, cancelou ? pick(MESES) : null, motivo]);
  }
  return [planos, clientes];
}

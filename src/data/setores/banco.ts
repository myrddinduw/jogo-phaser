import type { Table } from '../aurora';
import { sorteios, tabela } from './util';

export const BAN_CANAIS = ['agencia', 'app', 'internet', 'correspondente'] as const;

/**
 * Empréstimos do Banco Aurora (o Aurora não tem inadimplência; esta tabela completa a base do banco).
 * `cliente_id` aponta para `clientes` do Aurora (ids 1 a 300 em toda semente). Inadimplente = atraso acima de 90 dias.
 * Padrão plantado: o canal correspondente (lojas parceiras) tem inadimplência bem maior que os outros.
 */
export function gerarBanco(seed: number): Table[] {
  const { int, pick, chance, money, date } = sorteios(seed * 101 + 2);
  const emp = tabela('ban_emprestimos', ['id INTEGER', 'cliente_id INTEGER', 'canal VARCHAR', 'produto VARCHAR',
    'valor DECIMAL(12,2)', 'data_contratacao DATE', 'dias_atraso INTEGER']);
  for (let id = 1; id <= 900; id++) {
    const canal = pick(['agencia', 'agencia', 'app', 'app', 'app', 'internet', 'correspondente', 'correspondente']);
    const inad = chance(canal === 'correspondente' ? 0.2 : 0.04);
    const atraso = inad ? int(91, 360) : chance(0.12) ? int(1, 90) : 0;
    emp.rows.push([id, int(1, 300), canal, pick(['pessoal', 'pessoal', 'consignado', 'veiculo']), money(1000, 30000), date(2024, 1, 6), atraso]);
  }
  return [emp];
}

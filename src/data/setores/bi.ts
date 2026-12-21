import type { Table } from '../aurora';
import { sorteios, tabela } from './util';

export const BI_LOJAS = ['Centro', 'Bairro Alto', 'Litoral'];
export const BI_MESES = Array.from({ length: 12 }, (_, i) => `2024-${String(i + 1).padStart(2, '0')}`);

/**
 * Mercados Tucanú (fictícia): resumo mensal de 2024 por loja e canal (loja física ou app), com a meta do mês.
 * Padrões plantados: o app cresce mês a mês; a loja Litoral fica abaixo da meta de abril a agosto (baixa temporada).
 */
export function gerarBi(seed: number): Table[] {
  const { int, money } = sorteios(seed * 101 + 8);
  const vendas = tabela('bi_vendas_mensais', ['mes VARCHAR', 'loja VARCHAR', 'canal VARCHAR', 'receita DECIMAL(12,2)', 'meta DECIMAL(12,2)', 'pedidos INTEGER']);
  BI_MESES.forEach((mes, i) => {
    for (const loja of BI_LOJAS) {
      const baixa = loja === 'Litoral' && i >= 3 && i <= 7;
      const fisica = money(180000, 220000), app = money(15000, 20000) * (1 + 0.15 * i);
      const meta = Math.round((fisica + app) * (baixa ? 1.25 : 0.95) / 1000) * 1000;
      // A meta é do total da loja no mês; fica registrada na linha do canal "loja" (no app, 0).
      vendas.rows.push([mes, loja, 'loja', fisica, meta, int(3000, 4000)]);
      vendas.rows.push([mes, loja, 'app', Math.round(app * 100) / 100, 0, int(200, 300) + 30 * i]);
    }
  });
  return [vendas];
}

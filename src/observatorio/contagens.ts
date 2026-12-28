import type { Table } from '../data/aurora';

/**
 * Ofertas e aceites de uma campanha na tabela `ofertas`, contando cada cliente uma vez: os disparos duplicados
 * plantados para o Distrito 2 são cópias da mesma oferta e contariam o mesmo cliente duas vezes.
 * Usada só nos testes (o site guarda as contagens em dadosAB.ts para o celular não gerar o banco inteiro).
 */
export function contagemDaCampanha(ofertas: Table, campanha: number): { ofertas: number; aceitas: number } {
  const col = (nome: string) => ofertas.columns.findIndex((c) => c.name === nome);
  const iCamp = col('campanha_id'), iCli = col('cliente_id'), iAceita = col('aceita');
  const vistos = new Set<unknown>();
  let n = 0, aceitas = 0;
  for (const r of ofertas.rows) {
    if (r[iCamp] !== campanha || vistos.has(r[iCli])) continue;
    vistos.add(r[iCli]);
    n++;
    if (r[iAceita] === true) aceitas++;
  }
  return { ofertas: n, aceitas };
}

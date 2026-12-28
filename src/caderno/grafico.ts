/**
 * Gráfico opcional de uma célula SQL: só quando o resultado tem 2 colunas e uma delas é numérica. Rótulo de data, de
 * mês (AAAA-MM) ou numérico vira linhas (a ordem conta); o resto vira barras.
 */
import type { QueryResult } from '../engine/types';

export const MAX_PONTOS = 60;

export interface PontoGrafico { rotulo: string; valor: number }
export interface DadosGrafico { tipo: 'barras' | 'linhas'; rotuloX: string; rotuloY: string; pontos: PontoGrafico[] }

const NUMERICO = /^(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT|UTINYINT|USMALLINT|UINTEGER|UBIGINT|UHUGEINT|FLOAT|REAL|DOUBLE|DECIMAL|NUMERIC)\b/i;
const DATA = /^(DATE|TIMESTAMP)/i;
const PARECE_DATA = /^\d{4}-\d{2}(-\d{2})?$/;

export const ehTipoNumerico = (tipo: string | undefined): boolean => NUMERICO.test(tipo ?? '');

export function escolherGrafico(r: Pick<QueryResult, 'columns' | 'types' | 'rows'>): DadosGrafico | null {
  if (r.columns.length !== 2 || r.rows.length === 0 || r.rows.length > MAX_PONTOS) return null;
  const iValor = ehTipoNumerico(r.types[1]) ? 1 : ehTipoNumerico(r.types[0]) ? 0 : -1;
  if (iValor < 0) return null;
  const iRotulo = 1 - iValor;
  const pontos: PontoGrafico[] = [];
  for (const linha of r.rows) {
    const v = linha[iValor];
    if (v === null || !Number.isFinite(Number(v))) continue;
    pontos.push({ rotulo: linha[iRotulo] ?? 'NULL', valor: Number(v) });
  }
  if (pontos.length === 0) return null;
  const tipoRotulo = r.types[iRotulo];
  const ordenado = DATA.test(tipoRotulo ?? '') || ehTipoNumerico(tipoRotulo) || pontos.every((p) => PARECE_DATA.test(p.rotulo));
  return { tipo: ordenado && pontos.length >= 2 ? 'linhas' : 'barras', rotuloX: r.columns[iRotulo], rotuloY: r.columns[iValor], pontos };
}

export const numeroBr = (x: number): string => x.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/** Texto do <desc> do SVG: o tipo, os eixos e cada ponto. */
export function descricaoDoGrafico(g: DadosGrafico): string {
  const nome = g.tipo === 'barras' ? 'barras' : 'linhas';
  return `Gráfico de ${nome} de ${g.rotuloY} por ${g.rotuloX}. ${g.pontos.map((p) => `${p.rotulo}: ${numeroBr(p.valor)}`).join('; ')}.`;
}

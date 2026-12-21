import type { QueryResult } from '../engine/types';
import { resultSummary } from './logic';

export const LIMITE_LINHAS = 500;

interface Props {
  result: Pick<QueryResult, 'columns' | 'rows'>;
  /** Índice da coluna a destacar (coluna suspeita no diagnóstico). */
  destaque?: number;
  /** Total real de linhas, quando `result.rows` já é só uma amostra. */
  total?: number;
}

export function ResultTable({ result, destaque, total }: Props) {
  const rows = result.rows.slice(0, LIMITE_LINHAS);
  const cls = (j: number, extra?: string) => [j === destaque ? 'suspect' : '', extra ?? ''].join(' ').trim() || undefined;
  return (
    <div className="result">
      <p className="muted">{resultSummary(rows.length, total ?? result.rows.length)}</p>
      <div className="table-wrap">
        <table>
          <thead><tr>{result.columns.map((c, i) => <th key={i} className={cls(i)}>{c}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{r.map((v, j) => <td key={j} className={cls(j, v === null ? 'null' : undefined)}>{v === null ? 'NULL' : v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

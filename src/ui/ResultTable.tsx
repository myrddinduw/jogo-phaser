import type { QueryResult } from '../engine/types';

const LIMITE = 200;

export function ResultTable({ result }: { result: QueryResult }) {
  const rows = result.rows.slice(0, LIMITE);
  return (
    <div className="result">
      <p className="muted">{result.rows.length} {result.rows.length === 1 ? 'linha' : 'linhas'}{result.rows.length > LIMITE ? ` (mostrando ${LIMITE})` : ''}</p>
      <div className="table-wrap">
        <table>
          <thead><tr>{result.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{r.map((v, j) => <td key={j} className={v === null ? 'null' : undefined}>{v === null ? 'NULL' : v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

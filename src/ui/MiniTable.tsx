import type { MiniTabela } from '../content/schema';

/** Tabela de exemplo dos casos e cartões (sem banco). */
export function MiniTable({ t }: { t: MiniTabela }) {
  return (
    <>
      <p className="muted">Tabela <code>{t.nome}</code>:</p>
      <div className="table-wrap">
        <table>
          <thead><tr>{t.colunas.map((col) => <th key={col}>{col.split(' ')[0]}</th>)}</tr></thead>
          <tbody>{t.linhas.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={v === null ? 'null' : undefined}>{v === null ? 'NULL' : String(v)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

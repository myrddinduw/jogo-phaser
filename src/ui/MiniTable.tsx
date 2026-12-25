import type { MiniTabela } from '../content/schema';

/** Tabela de exemplo dos casos, cartões e nivelamento (sem banco). */
export function MiniTable({ t }: { t: MiniTabela }) {
  return (
    <div className="mini">
      <p className="muted">Tabela <code>{t.nome}</code>:</p>
      <div className="table-wrap">
        <table>
          <thead><tr>{t.colunas.map((col) => <th key={col}>{col.split(' ')[0]}</th>)}</tr></thead>
          <tbody>{t.linhas.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={v === null ? 'null' : undefined}>{v === null ? 'NULL' : String(v)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Uma ou duas tabelas de exemplo (a `tabela_2` dos casos de JOIN), cada uma com o nome visível. Lado a lado quando
 * cabem; no celular a segunda fica abaixo da primeira, sem rolar a página para o lado.
 */
export function MiniTables({ tabelas }: { tabelas: (MiniTabela | undefined)[] }) {
  const ts = tabelas.filter((t): t is MiniTabela => !!t);
  if (ts.length === 0) return null;
  if (ts.length === 1) return <MiniTable t={ts[0]} />;
  return <div className="minis">{ts.map((t) => <MiniTable key={t.nome} t={t} />)}</div>;
}

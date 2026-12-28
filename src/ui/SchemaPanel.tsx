import { useState } from 'react';
import { auroraSchema, type TableSchema } from '../data/schema';
import type { QueryResult } from '../engine/types';
import { ResultTable } from './ResultTable';

interface Props {
  /** Roda uma consulta no Banco Aurora (para as linhas de exemplo). Sem ela, o painel mostra só as colunas. */
  run?: (sql: string) => Promise<QueryResult>;
  /** Tabelas a mostrar (padrão: as do Banco Aurora) e o título do painel. */
  tabelas?: TableSchema[];
  titulo?: string;
}

const exemplo = (t: string) => `SELECT * FROM ${t} LIMIT 5`;

/** Tabelas do Banco Aurora: nome, colunas, tipos e 5 linhas de exemplo de cada (carregadas ao abrir). */
export function SchemaPanel({ run, tabelas, titulo = 'Tabelas do Banco Aurora' }: Props) {
  const lista = tabelas ?? auroraSchema();
  const [linhas, setLinhas] = useState<Record<string, QueryResult | string>>({});
  const [pedido, setPedido] = useState(false);
  const carregar = async () => {
    if (!run || pedido) return;
    setPedido(true);
    for (const t of lista) {
      try { const r = await run(exemplo(t.name)); setLinhas((x) => ({ ...x, [t.name]: r })); }
      catch (e) { setLinhas((x) => ({ ...x, [t.name]: (e as Error).message })); }
    }
  };
  return (
    <details className="schema" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) void carregar(); }}>
      <summary>{titulo}</summary>
      {lista.map((t) => {
        const ex = linhas[t.name];
        return (
          <div key={t.name} className="schema-table">
            <strong>{t.name}</strong>
            <ul>{t.columns.map((c) => <li key={c.name}><code>{c.name}</code> <span className="muted">{c.type}</span></li>)}</ul>
            {run && (
              <div className="sample">
                <p className="muted"><code>{exemplo(t.name)}</code> · só as primeiras linhas, não a tabela inteira</p>
                {ex === undefined ? <p className="muted">Carregando exemplo…</p>
                  : typeof ex === 'string' ? <p className="error">{ex}</p>
                  : <ResultTable result={ex} />}
              </div>
            )}
          </div>
        );
      })}
    </details>
  );
}

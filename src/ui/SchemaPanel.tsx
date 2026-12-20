import { auroraSchema } from '../data/schema';

export function SchemaPanel() {
  return (
    <details className="schema">
      <summary>Tabelas do Banco Aurora</summary>
      {auroraSchema().map((t) => (
        <div key={t.name} className="schema-table">
          <strong>{t.name}</strong>
          <ul>{t.columns.map((c) => <li key={c.name}><code>{c.name}</code> <span className="muted">{c.type}</span></li>)}</ul>
        </div>
      ))}
    </details>
  );
}

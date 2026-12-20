import { useState } from 'react';
import type { Case } from '../content/schema';

interface Props { c: Case; onResult: (correct: boolean) => void }

/** "Prever a saída" e "lógica pura": escolher uma opção. Conferido sem banco de dados. */
export function ChoiceChallenge({ c, onResult }: Props) {
  const [wrong, setWrong] = useState<number[]>([]);
  const t = c.tabela;
  return (
    <section className="choice">
      {t && (
        <>
          <p className="muted">Tabela <code>{t.nome}</code>:</p>
          <div className="table-wrap">
            <table>
              <thead><tr>{t.colunas.map((col) => <th key={col}>{col.split(' ')[0]}</th>)}</tr></thead>
              <tbody>{t.linhas.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={v === null ? 'null' : undefined}>{v === null ? 'NULL' : String(v)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </>
      )}
      {c.consulta && <pre className="code">{c.consulta}</pre>}
      <p><strong>{c.tipo === 'prever-saida' ? 'O que essa consulta retorna?' : 'Qual é a resposta?'}</strong></p>
      <div className="options">
        {c.opcoes!.map((o, i) => (
          <button key={i} className={wrong.includes(i) ? 'option crossed' : 'option'} disabled={wrong.includes(i)}
            onClick={() => { if (i === c.resposta) onResult(true); else { setWrong((w) => [...w, i]); onResult(false); } }}>
            {o}
          </button>
        ))}
      </div>
      {wrong.length > 0 && <p className="error" role="alert">Não é essa. Releia com calma e tente de novo.</p>}
    </section>
  );
}

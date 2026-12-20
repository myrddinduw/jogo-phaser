import { useState } from 'react';
import type { Case } from '../content/schema';

interface Props { c: Case; onResult: (correct: boolean) => void }

/** "Achar o erro" no celular: tocar na linha com o erro. */
export function BugLineChallenge({ c, onResult }: Props) {
  const [wrong, setWrong] = useState<number[]>([]);
  const lines = c.consultaErrada!.split('\n');
  return (
    <section className="bugline">
      <p><strong>Toque na linha que causa o resultado errado.</strong></p>
      <ol className="code lines">
        {lines.map((l, i) => (
          <li key={i}>
            <button className={wrong.includes(i + 1) ? 'line crossed' : 'line'} disabled={wrong.includes(i + 1)}
              onClick={() => { if (i + 1 === c.linhaDoErro) onResult(true); else { setWrong((w) => [...w, i + 1]); onResult(false); } }}>
              {l || ' '}
            </button>
          </li>
        ))}
      </ol>
      {wrong.length > 0 && <p className="error" role="alert">Essa linha está certa. Procure outra.</p>}
    </section>
  );
}

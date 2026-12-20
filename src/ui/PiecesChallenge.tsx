import { useState } from 'react';
import type { Case } from '../content/schema';

interface Props { c: Case; onResult: (correct: boolean) => void }

/** Montar a consulta tocando nas peças (feito para o celular). */
export function PiecesChallenge({ c, onResult }: Props) {
  const [chosen, setChosen] = useState<number[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const pecas = c.pecas!;
  const check = () => {
    const ok = chosen.length === c.respostaPecas!.length && chosen.every((v, i) => v === c.respostaPecas![i]);
    setMsg(ok ? null : 'Ainda não monta a consulta certa. Confira a ordem das cláusulas e se sobrou alguma peça.');
    onResult(ok);
  };
  return (
    <section className="pieces">
      <p className="muted">Toque nas peças na ordem certa. Toque numa peça montada para devolvê-la.</p>
      <div className="strip" aria-label="Consulta montada">
        {chosen.length === 0 && <span className="muted">(vazio)</span>}
        {chosen.map((i, k) => <button key={k} className="piece placed" onClick={() => setChosen((ch) => ch.filter((_, j) => j !== k))}>{pecas[i]}</button>)}
      </div>
      <div className="bank">
        {pecas.map((p, i) => !chosen.includes(i) && <button key={i} className="piece" onClick={() => setChosen((ch) => [...ch, i])}>{p}</button>)}
      </div>
      <button className="primary" onClick={check} disabled={chosen.length === 0}>Conferir</button>
      {msg && <p className="error" role="alert">{msg}</p>}
    </section>
  );
}

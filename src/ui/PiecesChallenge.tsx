import { useMemo, useState } from 'react';
import type { Case } from '../content/schema';
import { piecesFeedback, piecesInPlace, shuffleOrder } from './logic';

interface Props { c: Case; onResult: (correct: boolean) => void }

/** Montar a consulta tocando nas peças (feito para o celular). As peças vêm embaralhadas, com sobras. */
export function PiecesChallenge({ c, onResult }: Props) {
  const [chosen, setChosen] = useState<number[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const pecas = c.pecas!;
  const resposta = c.respostaPecas!;
  const ordem = useMemo(() => shuffleOrder(pecas.length, c.id, resposta), [pecas.length, c.id, resposta]);
  const check = () => {
    const ok = chosen.length === resposta.length && piecesInPlace(chosen, resposta, pecas) === resposta.length;
    setMsg(ok ? null : `${piecesFeedback(piecesInPlace(chosen, resposta, pecas))} Lembre que pode sobrar peça.`);
    onResult(ok);
  };
  return (
    <section className="pieces">
      <p className="muted">Toque nas peças na ordem certa. Toque numa peça montada para devolvê-la.</p>
      <div className="strip" aria-label="Consulta montada">
        {chosen.length === 0 && <span className="muted">(vazio)</span>}
        {chosen.map((i, k) => <button key={k} className="piece placed" onClick={() => { setMsg(null); setChosen((ch) => ch.filter((_, j) => j !== k)); }}>{pecas[i]}</button>)}
      </div>
      <div className="bank" aria-label="Peças disponíveis">
        {ordem.map((i) => !chosen.includes(i) && <button key={i} className="piece" onClick={() => { setMsg(null); setChosen((ch) => [...ch, i]); }}>{pecas[i]}</button>)}
      </div>
      <button className="primary" onClick={check} disabled={chosen.length === 0}>Conferir</button>
      {msg && <p className="error" role="alert">{msg}</p>}
    </section>
  );
}

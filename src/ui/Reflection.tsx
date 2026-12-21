import { useState } from 'react';

interface Props { pergunta: string; onDone: (resposta: string | undefined) => void }

/** Pergunta de autoexplicação depois do acerto: uma linha, livre, não corrigida. "Pular" é permitido. */
export function Reflection({ pergunta, onDone }: Props) {
  const [texto, setTexto] = useState('');
  const [feito, setFeito] = useState(false);
  if (feito) return <p className="muted">Anotado no seu histórico.</p>;
  const fim = (r: string | undefined) => { setFeito(true); onDone(r); };
  return (
    <form className="reflection" onSubmit={(e) => { e.preventDefault(); fim(texto.trim() || undefined); }}>
      <label htmlFor="reflexao"><strong>Para fixar:</strong> {pergunta}</label>
      <input id="reflexao" type="text" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Explique com suas palavras" maxLength={500} />
      <button type="submit" disabled={!texto.trim()}>Guardar</button>
      <button type="button" className="ghost" onClick={() => fim(undefined)}>Pular</button>
    </form>
  );
}

interface Props { dicas: [string, string, string]; shown: number; onShow: () => void }

const NOMES = ['Direção', 'Conceito', 'Esqueleto'];

export function HintPanel({ dicas, shown, onShow }: Props) {
  return (
    <section className="hints">
      {dicas.slice(0, shown).map((d, i) => (
        <p key={i} className="hint"><strong>Dica {i + 1} · {NOMES[i]}:</strong> {d}</p>
      ))}
      {shown < 3 && (
        <button className="ghost" onClick={onShow}>
          Ver dica {shown + 1} de 3 <span className="muted">(cada dica tira uma estrela)</span>
        </button>
      )}
    </section>
  );
}

import { useMemo, useState } from 'react';
import { placementItems } from '../content/index';
import { withPlacement } from '../progress/model';
import { useProgress } from '../progress/useProgress';

/** Teste de nivelamento: conceitos com todas as perguntas certas contam como dominados. */
export function PlacementScreen() {
  const itens = useMemo(() => placementItems(1), []);
  const { progress, update } = useProgress();
  const [i, setI] = useState(-1);
  const [answers, setAnswers] = useState<number[]>([]);

  if (i === -1) {
    return (
      <section className="today">
        <h2>Nivelamento: Agência Central</h2>
        <p>{itens.length} perguntas rápidas sobre o básico de SQL. Os conceitos que você acertar por completo contam como dominados — os casos continuam disponíveis para treinar.</p>
        {progress.placement && <p className="muted">Você já fez o nivelamento ({progress.placement.concepts.length} conceitos validados). Refazer substitui o resultado.</p>}
        <button className="primary" onClick={() => { setAnswers([]); setI(0); }}>Começar</button>
      </section>
    );
  }

  if (i >= itens.length) {
    const byConcept = new Map<string, boolean>();
    itens.forEach((it, k) => it.conceitos.forEach((c) => byConcept.set(c, (byConcept.get(c) ?? true) && answers[k] === it.resposta)));
    const ok = [...byConcept].filter(([, v]) => v).map(([c]) => c);
    const acertos = itens.filter((it, k) => answers[k] === it.resposta).length;
    return (
      <section className="today">
        <h2>Resultado: {acertos} de {itens.length}</h2>
        <p>Conceitos validados: {ok.length ? ok.map((c) => <span key={c} className="tag">{c}</span>) : 'nenhum ainda — sem problema, os casos vão te ensinar.'}</p>
        <button className="primary" onClick={() => { update((p) => withPlacement(p, ok, new Date())); location.hash = '#/'; }}>Salvar e ir para os casos</button>
      </section>
    );
  }

  const it = itens[i];
  return (
    <section className="choice">
      <p className="muted">Pergunta {i + 1} de {itens.length}</p>
      <h3>{it.pergunta}</h3>
      <div className="options">
        {it.opcoes.map((o, k) => <button key={k} className="option" onClick={() => { setAnswers((a) => [...a, k]); setI(i + 1); }}>{o}</button>)}
      </div>
    </section>
  );
}

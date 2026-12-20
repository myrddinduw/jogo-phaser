import { useState } from 'react';
import { allCases } from '../content/index';
import { localDay, reviewQueue } from '../progress/model';
import { useProgress } from '../progress/useProgress';
import { CaseScreen } from './CaseScreen';

export function ReviewScreen({ light }: { light: boolean }) {
  const { progress } = useProgress();
  const [{ fila: queue, paraComputador }] = useState(() => reviewQueue(progress, localDay(new Date()), light, allCases()));
  const nota = paraComputador > 0 ? <p className="muted">📌 {paraComputador} {paraComputador === 1 ? 'revisão fica' : 'revisões ficam'} para quando você abrir no computador.</p> : null;
  const [i, setI] = useState(0);
  if (queue.length === 0) return <section className="today"><h2>Nenhuma revisão para hoje 🎉</h2>{nota}<a className="button" href="#/">Voltar ao início</a></section>;
  if (i >= queue.length) return <section className="today"><h2>Revisão do dia concluída!</h2><p>O que você errou volta em 1 dia; o que acertou volta cada vez mais espaçado.</p>{nota}<a className="button primary" href="#/">Voltar ao início</a></section>;
  return (
    <>
      <p className="muted">Revisão {i + 1} de {queue.length}</p>
      <CaseScreen key={queue[i]} id={queue[i]} light={light} review={{ onDone: () => setI((x) => x + 1) }} />
    </>
  );
}

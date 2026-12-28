import { lazy, Suspense, useState } from 'react';
import { allCases } from '../content/index';
import { localDay, reviewQueue, tipoDoItemDeRevisao } from '../progress/model';
import { filaComAntecipada } from '../progress/planoSelecao';
import { proximaRevisao, rotuloDia } from '../progress/proximaRevisao';
import { useProgress } from '../progress/useProgress';
import { CaseScreen } from './CaseScreen';

// Revisões da Trilha de Seleção (Sala de Testes e Sala de Entrevista): carregadas só quando aparecem na fila.
const RevisaoApt = lazy(() => import('./selecao/revisao/RevisaoApt'));
const RevisaoTec = lazy(() => import('./selecao/revisao/RevisaoTec'));

/**
 * `item`: abre a fila nesse item (vindo de #/revisao/<item>); as outras revisões vêm depois. Um item do modo Seleção
 * (caso do D1–D3 já resolvido, cartão técnico) abre mesmo antes de vencer (filaComAntecipada).
 */
export function ReviewScreen({ light, item }: { light: boolean; item?: string }) {
  const { progress } = useProgress();
  const [{ fila: queue, paraComputador }] = useState(() => {
    const r = reviewQueue(progress, localDay(new Date()), light, allCases(), item);
    return { ...r, fila: filaComAntecipada(r.fila, item, progress, light, allCases()) };
  });
  const nota = paraComputador > 0 ? <p className="muted">📌 {paraComputador} {paraComputador === 1 ? 'revisão de investigação fica' : 'revisões de investigação ficam'} para quando você abrir no computador. Isso não conta como atraso.</p> : null;
  const [i, setI] = useState(0);
  if (queue.length === 0) {
    const hoje = localDay(new Date());
    const prox = proximaRevisao(progress.reviews, hoje);
    return (
      <section className="today">
        <h2>Nenhuma revisão para hoje 🎉</h2>
        {prox && <p>Próxima revisão: <strong>{rotuloDia(prox.dia, hoje)}</strong>, {prox.n} {prox.n === 1 ? 'item' : 'itens'}.</p>}
        {nota}<a className="button" href="#/">Voltar ao início</a>
      </section>
    );
  }
  if (i >= queue.length) return <section className="today"><h2>Revisão do dia concluída!</h2><p>O que você errou volta em 1 dia; o que acertou volta cada vez mais espaçado.</p>{nota}<a className="button primary" href="#/">Voltar à sessão de hoje</a></section>;
  const id = queue[i];
  const proxima = () => { setI((x) => x + 1); window.scrollTo(0, 0); };
  const tipo = tipoDoItemDeRevisao(id);
  return (
    <>
      <p className="muted">Revisão {i + 1} de {queue.length}</p>
      {tipo === 'caso' && <CaseScreen key={id} id={id} light={light} review={{ onDone: proxima }} />}
      {tipo !== 'caso' && (
        <Suspense fallback={<p className="muted">Carregando a revisão…</p>}>
          {tipo === 'apt' && <RevisaoApt key={id} itemId={id} onDone={proxima} />}
          {tipo === 'tec' && <RevisaoTec key={id} itemId={id} n={i + 1} total={queue.length} onDone={proxima} />}
        </Suspense>
      )}
    </>
  );
}

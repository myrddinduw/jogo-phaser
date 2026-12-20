import { lazy, Suspense, useRef, useState } from 'react';
import { allCases, caseById } from '../content/index';
import { isMobileFriendly, type Case } from '../content/schema';
import { recordResult, recordReview, stars } from '../progress/model';
import { useProgress } from '../progress/useProgress';
import { routeToHash } from '../app/router';
import { HintPanel } from './HintPanel';
import { ChoiceChallenge } from './ChoiceChallenge';
import { PiecesChallenge } from './PiecesChallenge';
import { BugLineChallenge } from './BugLineChallenge';
import { Stars } from './Stars';

const InvestigationChallenge = lazy(() => import('./InvestigationChallenge'));

interface Props { id: string; light: boolean; review?: { onDone: (correct: boolean) => void } }

function nextCase(c: Case): Case | undefined {
  const all = allCases();
  return all[all.findIndex((x) => x.id === c.id) + 1];
}

export function CaseScreen({ id, light, review }: Props) {
  const c = caseById(id);
  const { progress, update } = useProgress();
  const [hints, setHints] = useState(0);
  const [solvedNow, setSolvedNow] = useState(false);
  const reviewRecorded = useRef(false);
  if (!c) return <p>Caso não encontrado. <a href="#/">Voltar ao início</a></p>;

  const rec = progress.records[c.id];
  const onResult = (correct: boolean) => {
    if (review) {
      // Na revisão, só a primeira resposta conta.
      if (!reviewRecorded.current) { reviewRecorded.current = true; update((p) => recordReview(p, c.id, correct, new Date())); }
      if (correct) setSolvedNow(true);
      return;
    }
    update((p) => recordResult(p, c.id, { correct, hintsUsed: hints }, new Date()));
    if (correct) setSolvedNow(true);
  };

  const needsDesktop = light && !isMobileFriendly(c);
  const next = nextCase(c);

  return (
    <article className="case">
      <header className="case-head">
        <p className="muted">Distrito {c.distrito} · Caso {c.ordem}{c.chefe ? ' · 🎯 Caso-chefe' : ''}{review ? ' · Revisão' : ''}</p>
        <h2>{c.titulo}</h2>
        {rec?.solved && !review && !solvedNow && <p className="muted">Você já resolveu este caso <Stars n={stars(rec)} />. Pode jogar de novo para treinar.</p>}
      </header>
      <div className="case-grid">
        <section className="briefing">
          <p className="story">{c.historia}</p>
          <p className="question"><strong>Pergunta:</strong> {c.pergunta}</p>
          {c.pistas.length > 0 && (<><h3>Pistas</h3><ul>{c.pistas.map((p) => <li key={p}>{p}</li>)}</ul></>)}
          <p className="tags">{c.conceitos.map((k) => <span key={k} className="tag">{k}</span>)}</p>
          {!solvedNow && <HintPanel dicas={c.dicas} shown={hints} onShow={() => setHints((h) => Math.min(3, h + 1))} />}
        </section>
        <section className="play">
          {solvedNow ? (
            <div className="verdict right" role="status">
              <h3>Caso resolvido! {!review && <Stars n={stars({ ...(rec ?? { caseId: c.id, wrongAttempts: 0, updatedAt: '' }), solved: true, hintsUsed: Math.max(hints, rec?.hintsUsed ?? 0) })} />}</h3>
              <p>{c.explicacao}</p>
              {c.alternativa && (<><h4>Outra forma de resolver</h4><pre className="code">{c.alternativa}</pre></>)}
              {c.consultaOficial && (<><h4>Solução oficial</h4><pre className="code">{c.consultaOficial}</pre></>)}
              {review ? <button className="primary" onClick={() => review.onDone(true)}>Próxima revisão</button>
                : next ? <a className="button primary" href={routeToHash({ name: 'caso', id: next.id })}>Próximo caso →</a>
                : <a className="button" href="#/">Voltar ao início</a>}
            </div>
          ) : needsDesktop ? (
            <div className="verdict"><p>📌 Este caso é para o computador: ele pede para escrever uma consulta completa.</p><a className="button" href="#/">Voltar</a></div>
          ) : c.tipo === 'prever-saida' || c.tipo === 'logica' ? (
            <ChoiceChallenge key={c.id} c={c} onResult={onResult} />
          ) : c.tipo === 'montar-pecas' ? (
            <PiecesChallenge key={c.id} c={c} onResult={onResult} />
          ) : c.tipo === 'achar-erro' && light ? (
            <BugLineChallenge key={c.id} c={c} onResult={onResult} />
          ) : (
            <Suspense fallback={<p className="muted">Abrindo o editor…</p>}><InvestigationChallenge key={c.id} c={c} onResult={onResult} /></Suspense>
          )}
          {review && !solvedNow && <button className="ghost" onClick={() => { if (!reviewRecorded.current) update((p) => recordReview(p, c.id, false, new Date())); review.onDone(false); }}>Pular (conta como erro)</button>}
        </section>
      </div>
    </article>
  );
}

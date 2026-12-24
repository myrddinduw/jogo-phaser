import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { allCases, caseById, conceptCard } from '../content/index';
import { isMobileFriendly, type Case } from '../content/schema';
import { recordAnswer, recordReflection, recordReview, stars, type CaseRecord, type Confianca, type ProgressEvent } from '../progress/model';
import { useProgress } from '../progress/useProgress';
import { routeToHash } from '../app/router';
import { HintPanel } from './HintPanel';
import { ChoiceChallenge, type ChoiceExtra } from './ChoiceChallenge';
import { PiecesChallenge } from './PiecesChallenge';
import { BugLineChallenge } from './BugLineChallenge';
import { ConceptCard } from './ConceptCard';
import { Reflection } from './Reflection';
import { Stars } from './Stars';
import { applyVariant, calibrationMessage, conceptToShow, correctedLines, errosToleradosDoDesafio, reviewPlan } from './logic';
import { loadSeenConcepts, markConceptSeen } from './seenConcepts';

const InvestigationChallenge = lazy(() => import('./InvestigationChallenge'));

interface Props { id: string; light: boolean; review?: { onDone: (correct: boolean) => void } }

interface Extra extends ChoiceExtra { notas?: string[] }

function nextCase(c: Case): Case | undefined {
  const all = allCases();
  return all[all.findIndex((x) => x.id === c.id) + 1];
}

export function CaseScreen(props: Props) {
  const c = caseById(props.id);
  if (!c) return <p>Caso não encontrado. <a href="#/">Voltar ao início</a></p>;
  return <CaseView {...props} original={c} />;
}

function CaseView({ original, light, review }: Props & { original: Case }) {
  const { progress, update } = useProgress();
  // Revisão: escolhe a variante (e a base) uma vez, ao abrir.
  const [plano] = useState(() => (review ? reviewPlan(original, progress.reviews[original.id], light) : null));
  const c = useMemo(() => (plano ? applyVariant(original, plano.variante) : original), [original, plano]);
  const cartoes = useMemo(() => c.conceitos.map((k) => conceptCard(k)).filter((x) => !!x), [c.conceitos]);
  // PRIMM: na primeira vez que um conceito aparece, o cartão abre antes do caso (fora da revisão).
  const [primm, setPrimm] = useState<string | null>(() => review ? null
    : conceptToShow(c, cartoes.map((k) => k.id), loadSeenConcepts(), allCases(), progress.records));
  const [conceitoAberto, setConceitoAberto] = useState<string | null>(null);
  const [hints, setHints] = useState(0);
  const [solvedNow, setSolvedNow] = useState(false);
  const [tempoEsgotado, setTempoEsgotado] = useState(false);
  const [revelado, setRevelado] = useState(false);
  // Tentativas desta vez (para as estrelas de quem rejoga um caso já resolvido) e o chute no acerto.
  const [erradas, setErradas] = useState(0);
  const [chute, setChute] = useState(false);
  const jaResolvido = useRef(!!progress.records[original.id]?.solved);
  const errosTolerados = errosToleradosDoDesafio(original, light);
  const [tentativa, setTentativa] = useState(0);
  const [calib, setCalib] = useState<string | null>(null);
  const [notas, setNotas] = useState<string[]>([]);
  const [pedeReflexao, setPedeReflexao] = useState(false);
  const reviewRecorded = useRef(false);
  const inicio = useRef(Date.now());
  // Evento do acerto (já gravado), para ligar a reflexão a ele.
  const acerto = useRef<ProgressEvent | null>(null);
  const gravarReflexao = (texto?: string) => {
    const e = acerto.current;
    if (!e || !texto) return;
    acerto.current = null;
    update((p) => recordReflection(p, e, texto, new Date()));
  };

  const rec = progress.records[c.id];

  const onResult = (correct: boolean, extra: Extra = {}) => {
    const evento: ProgressEvent = {
      at: new Date().toISOString(), caseId: c.id, tipo: c.tipo, conceitos: c.conceitos, modo: review ? 'revisao' : 'caso',
      correto: correct, dicas: hints, segundos: Math.round((Date.now() - inicio.current) / 1000),
    };
    if (extra.confianca !== undefined) evento.confianca = extra.confianca as Confianca;
    if (plano) evento.variante = plano.variante;
    const comReflexao = correct && !review && !!c.reflexao;
    const jaRespondeu = reviewRecorded.current;
    update((p) => recordAnswer(p, {
      caseId: c.id, correct, hintsUsed: hints, evento, revelado: extra.revelado, errosTolerados,
      review: review ? { variante: plano?.variante ?? 0, jaRespondeu } : undefined,
    }, new Date()));
    // Na revisão, só a primeira resposta conta.
    if (review) reviewRecorded.current = true;
    if (comReflexao) { acerto.current = evento; setPedeReflexao(true); }
    if (!correct) setErradas((n) => n + 1);
    if (extra.tempoEsgotado) { setTempoEsgotado(true); return; }
    if (extra.revelado) { setRevelado(true); return; }
    if (correct) {
      setChute(extra.confianca === 0);
      setCalib(calibrationMessage(extra.confianca, true));
      setNotas(extra.notas ?? []);
      setSolvedNow(true);
    }
  };

  const needsDesktop = light && !isMobileFriendly(c);
  const next = nextCase(c);
  // Fecha o cartão; se o caso traz outro conceito novo, abre o dele em seguida.
  const fecharPrimm = () => {
    if (primm) markConceptSeen(primm);
    setPrimm(conceptToShow(c, cartoes.map((k) => k.id), loadSeenConcepts(), allCases(), progress.records));
    inicio.current = Date.now();
  };
  const primmCard = primm ? conceptCard(primm) : undefined;

  const head = (
    <header className="case-head">
      <p className="muted">Distrito {c.distrito} · Caso {c.ordem}{c.chefe ? ' · 🎯 Caso-chefe' : ''}{review ? ' · Revisão' : ''}{c.tempoLimite ? ' · ⏱ Cronometrado' : ''}</p>
      <h2>{c.titulo}</h2>
      {rec?.solved && !review && !solvedNow && <p className="muted">Você já resolveu este caso <Stars n={stars(rec)} />. Pode jogar de novo para treinar.</p>}
    </header>
  );

  if (primmCard) {
    return (
      <article className="case">
        {head}
        <ConceptCard card={primmCard} fechar="Entendi, ir para o caso →" onClose={fecharPrimm} />
      </article>
    );
  }

  const aberto = conceitoAberto ? conceptCard(conceitoAberto) : undefined;
  const porQue = Object.entries(c.porQue);
  const fim = solvedNow || tempoEsgotado || revelado;
  // Estrelas desta resolução: o registro gravado; quem rejoga um caso já resolvido vê as estrelas desta vez.
  const estrelasAgora = jaResolvido.current
    ? stars({ caseId: c.id, solved: true, hintsUsed: hints, wrongAttempts: erradas, errosTolerados, chute, updatedAt: '' } satisfies CaseRecord)
    : stars(rec);

  return (
    <article className="case">
      {head}
      <div className="case-grid">
        <section className="briefing">
          <p className="story">{c.historia}</p>
          <p className="question"><strong>Pergunta:</strong> {c.pergunta}</p>
          {c.pistas.length > 0 && (<><h3>Pistas</h3><ul>{c.pistas.map((p) => <li key={p}>{p}</li>)}</ul></>)}
          <p className="tags">
            {c.conceitos.map((k) => <span key={k} className="tag">{k}</span>)}
          </p>
          {cartoes.length > 0 && (
            <p className="concept-buttons">
              {cartoes.map((k) => (
                <button key={k.id} className="ghost" aria-expanded={conceitoAberto === k.id}
                  onClick={() => setConceitoAberto((x) => (x === k.id ? null : k.id))}>📘 Conceito{cartoes.length > 1 ? `: ${k.titulo}` : ''}</button>
              ))}
            </p>
          )}
          {aberto && <ConceptCard key={aberto.id} card={aberto} fechar="Fechar conceito" onClose={() => setConceitoAberto(null)} />}
          {!fim && <HintPanel dicas={c.dicas} shown={hints} onShow={() => setHints((h) => Math.min(3, h + 1))} />}
        </section>
        <section className="play">
          {solvedNow ? (
            <div className="verdict right" role="status">
              <h3>Caso resolvido! {!review && <Stars n={estrelasAgora} />}</h3>
              {calib && <p className="calib">{calib}</p>}
              <p>{c.explicacao}</p>
              {c.tipo === 'achar-erro' && c.consultaErrada && c.consultaOficial && c.linhaDoErro && <LinhaCorrigida c={c} />}
              {porQue.length > 0 && (
                <>
                  <h4>Por que as outras opções não servem</h4>
                  <ul>{porQue.map(([i, t]) => <li key={i}><code>{c.opcoes![Number(i)]}</code>: {t}</li>)}</ul>
                </>
              )}
              {c.alternativa && (<><h4>Outra forma de resolver</h4><pre className="code">{c.alternativa}</pre></>)}
              {c.consultaOficial && c.tipo !== 'achar-erro' && (<><h4>Solução oficial</h4><pre className="code">{c.consultaOficial}</pre></>)}
              {notas.length > 0 && <aside className="portability">{notas.map((n) => <p key={n}>ℹ️ {n}</p>)}</aside>}
              {pedeReflexao && c.reflexao && <Reflection pergunta={c.reflexao} onDone={gravarReflexao} />}
              {review ? <button className="primary" onClick={() => review.onDone(true)}>Próxima revisão</button>
                : next ? <a className="button primary" href={routeToHash({ name: 'caso', id: next.id })}>Próximo caso →</a>
                : <a className="button" href="#/">Voltar ao início</a>}
            </div>
          ) : revelado ? (
            <div className="verdict wrong" role="alert">
              <h3>Resposta: <code>{c.opcoes![c.resposta!]}</code></h3>
              <p>Foram {erradas} tentativas sem acertar. Conta como erro, e este caso volta na revisão amanhã para você
                lembrar sozinho. O importante agora é entender:</p>
              <p>{c.explicacao}</p>
              {porQue.length > 0 && (
                <>
                  <h4>Por que as outras opções não servem</h4>
                  <ul>{porQue.map(([i, t]) => <li key={i}><code>{c.opcoes![Number(i)]}</code>: {t}</li>)}</ul>
                </>
              )}
              {review ? <button className="primary" onClick={() => review.onDone(false)}>Próxima revisão</button>
                : next ? <a className="button primary" href={routeToHash({ name: 'caso', id: next.id })}>Próximo caso →</a>
                : <a className="button" href="#/">Voltar ao início</a>}
            </div>
          ) : tempoEsgotado ? (
            <div className="verdict wrong" role="alert">
              <h3>⏱ Tempo esgotado</h3>
              <p>Conta como erro, mas o importante é entender:</p>
              <p>{c.explicacao}</p>
              {review ? <button className="primary" onClick={() => review.onDone(false)}>Próxima revisão</button>
                : <button className="primary" onClick={() => { setTempoEsgotado(false); setTentativa((t) => t + 1); inicio.current = Date.now(); }}>Tentar de novo</button>}
            </div>
          ) : needsDesktop ? (
            <div className="verdict"><p>📌 Este caso é para o computador: ele pede para escrever uma consulta completa.</p><a className="button" href="#/">Voltar</a></div>
          ) : c.tipo === 'prever-saida' || c.tipo === 'logica' ? (
            <ChoiceChallenge key={`${c.id}-${tentativa}`} c={c} onResult={onResult} />
          ) : c.tipo === 'montar-pecas' ? (
            <PiecesChallenge key={c.id} c={c} onResult={(ok) => onResult(ok)} />
          ) : c.tipo === 'achar-erro' && light ? (
            <BugLineChallenge key={c.id} c={c} onResult={(ok) => onResult(ok)} />
          ) : (
            <Suspense fallback={<p className="muted">Abrindo o editor…</p>}>
              <InvestigationChallenge key={c.id} c={c} semente={plano?.semente ?? 1} onResult={onResult} />
            </Suspense>
          )}
          {review && !fim && <button className="ghost" onClick={() => { if (!reviewRecorded.current) update((p) => recordReview(p, c.id, false, new Date(), plano?.variante ?? 0)); review.onDone(false); }}>Pular (conta como erro)</button>}
        </section>
      </div>
    </article>
  );
}

function LinhaCorrigida({ c }: { c: Case }) {
  const { antes, depois } = correctedLines(c.consultaErrada!, c.consultaOficial!, c.linhaDoErro!);
  return (
    <div className="fix">
      <h4>A linha com o erro e a correção</h4>
      <pre className="code"><span className="del">− {antes}</span>{'\n'}{depois.map((l) => <span key={l} className="add">+ {l}{'\n'}</span>)}</pre>
    </div>
  );
}

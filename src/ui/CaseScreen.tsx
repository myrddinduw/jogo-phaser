import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { allCases, caseById, conceptCard } from '../content/index';
import { isMobileFriendly, type Case } from '../content/schema';
import { recordAnswer, recordReflection, recordReview, stars, type CaseRecord, type Confianca, type ProgressEvent } from '../progress/model';
import { progressoDominio, textoProgressoDominio } from '../progress/motivacao';
import { useProgress } from '../progress/useProgress';
import { routeToHash } from '../app/router';
import { HintPanel } from './HintPanel';
import { ChoiceChallenge, type ChoiceExtra } from './ChoiceChallenge';
import { PiecesChallenge } from './PiecesChallenge';
import { BugLineChallenge } from './BugLineChallenge';
import { ConceptCard } from './ConceptCard';
import { Reflection } from './Reflection';
import { Stars } from './Stars';
import { applyVariant, calibrationMessage, cardOnStruggle, conceptToShow, correctedLines, deferredConcepts, errosToleradosDoDesafio, nextPlayableCase, reviewPlan } from './logic';
import { loadSeenConcepts, markConceptSeen } from './seenConcepts';
import { comparacaoPrevisao } from './previsao';
import { avancarEtapa, casoDaEtapa, dicasGuardadas, esquecerEtapa, etapaGuardada, etapaInicial, etapasDoCaso, guardarEtapa } from './etapas';
import { ResultTable } from './ResultTable';
import type { QueryResult } from '../engine/types';
import { usePreaquecerBanco } from './usePreaquecerBanco';
import { lerTempoEnigmas, textoComTempo } from './tempoEnigmas';
import { safeStorage } from '../progress/store';

const InvestigationChallenge = lazy(() => import('./InvestigationChallenge'));

interface Props { id: string; light: boolean; review?: { onDone: (correct: boolean) => void } }

interface Extra extends ChoiceExtra { notas?: string[]; previsao?: ProgressEvent['previsao']; resultado?: QueryResult; sql?: string }

/** Etapa acertada que ainda não é a última: o resultado fica na tela até você liberar a seguinte. */
interface EtapaFeita { resultado?: QueryResult; sql?: string; previsao: string | null; notas: string[] }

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
  usePreaquecerBanco(c, light, plano?.semente ?? 1);
  // PRIMM: na primeira vez que um conceito aparece, o cartão abre antes do caso (fora da revisão).
  // Tentar primeiro: conceito dominado no nivelamento, ou em que você tocou "Tentar sem o cartão", não abre antes; fica
  // adiado e abre sozinho no primeiro erro ou na dica 2 (cardOnStruggle).
  const cardIds = cartoes.map((k) => k.id);
  // Caso só de computador no modo leve: nada de cartão antes nem dicas (cada dica tira uma estrela), só o aviso.
  const needsDesktop = light && !isMobileFriendly(c);
  const dominados = progress.placement?.concepts ?? [];
  const [tentar, setTentar] = useState<string[]>([]);
  const [primm, setPrimm] = useState<string | null>(() => review || needsDesktop ? null
    : conceptToShow(c, cardIds, loadSeenConcepts(), allCases(), progress.records, new Set(dominados)));
  const [adiados, setAdiados] = useState<string[]>(() => review || needsDesktop ? []
    : deferredConcepts(c, cardIds, loadSeenConcepts(), allCases(), progress.records, new Set(dominados)));
  const [conceitoAberto, setConceitoAberto] = useState<string | null>(null);
  const [abertoSozinho, setAbertoSozinho] = useState(false);
  const erros = useRef(0);
  const cartaoRef = useRef<HTMLDivElement>(null);
  const abrirSeTropecar = (dicas: number) => {
    const k = cardOnStruggle(adiados, { erros: erros.current, dicas });
    if (!k) return;
    markConceptSeen(k);
    setAdiados((a) => a.filter((x) => x !== k));
    setConceitoAberto(k);
    setAbertoSozinho(true);
  };
  useEffect(() => {
    if (abertoSozinho) cartaoRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [abertoSozinho, conceitoAberto]);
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
  const [previsaoMsg, setPrevisaoMsg] = useState<string | null>(null);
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
  // "Você tem 90 segundos" acompanha o Tempo dos enigmas do Perfil (o mesmo que o Timer usa).
  const [tempoPref] = useState(() => lerTempoEnigmas(safeStorage()));

  // Investigação em etapas: uma por vez, corrigida pela consulta oficial dela; o caso só resolve na última.
  // Fora da revisão, a etapa em que você parou fica guardada no aparelho (etapas.ts) e o caso reabre nela.
  const etapas = useMemo(() => etapasDoCaso(c), [c]);
  const multi = c.tipo === 'investigacao' && etapas.length > 1;
  const [etapa, setEtapa] = useState(() => (multi && !review ? etapaInicial(etapaGuardada(original.id), etapas.length) : 0));
  const [retomada] = useState(() => etapa > 0);
  // As dicas abertas voltam junto com a etapa (sair e voltar não as zera).
  const [hints, setHints] = useState(() => (multi && !review ? dicasGuardadas(original.id) : 0));
  const [etapaFeita, setEtapaFeita] = useState<EtapaFeita | null>(null);
  const [sqlEtapa, setSqlEtapa] = useState<string | undefined>(undefined);
  const cEtapa = useMemo(() => casoDaEtapa(c, etapa), [c, etapa]);
  const liberarEtapa = () => {
    setSqlEtapa(etapaFeita?.sql);
    setEtapaFeita(null);
    setEtapa((e) => Math.min(e + 1, etapas.length - 1));
  };

  const onResult = (correct: boolean, extra: Extra = {}) => {
    if (multi && correct) {
      const passo = avancarEtapa(etapa, etapas.length, true);
      if (passo.avancou) {
        // Acerto de etapa intermediária: não grava nada no progresso (o caso ainda não está resolvido).
        if (!review) guardarEtapa(original.id, passo.etapa, hints);
        setEtapaFeita({
          resultado: extra.resultado, sql: extra.sql, notas: extra.notas ?? [],
          previsao: extra.previsao ? comparacaoPrevisao(extra.previsao, extra.previsao.linhas) : null,
        });
        return;
      }
      if (!review) esquecerEtapa(original.id);
    }
    const evento: ProgressEvent = {
      at: new Date().toISOString(), caseId: c.id, tipo: c.tipo, conceitos: c.conceitos, modo: review ? 'revisao' : 'caso',
      correto: correct, dicas: hints, segundos: Math.round((Date.now() - inicio.current) / 1000),
    };
    if (extra.confianca !== undefined) evento.confianca = extra.confianca as Confianca;
    if (plano) evento.variante = plano.variante;
    if (extra.previsao) evento.previsao = extra.previsao;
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
    if (!correct && !review) { erros.current += 1; abrirSeTropecar(hints); }
    if (extra.tempoEsgotado) { setTempoEsgotado(true); return; }
    if (extra.revelado) { setRevelado(true); return; }
    if (correct) {
      setChute(extra.confianca === 0);
      setCalib(calibrationMessage(extra.confianca, true));
      if (extra.previsao) setPrevisaoMsg(comparacaoPrevisao(extra.previsao, extra.previsao.linhas));
      setNotas(extra.notas ?? []);
      setSolvedNow(true);
    }
  };

  const next = nextPlayableCase(c, allCases(), light);
  // Fecha o cartão; se o caso traz outro conceito novo, abre o dele em seguida.
  // No celular a página fica rolada no meio do cartão: volta ao topo (próximo cartão ou título do caso).
  const topo = () => { try { window.scrollTo({ top: 0 }); } catch { /* sem janela */ } };
  const proximoPrimm = (adiar: string[]) =>
    setPrimm(conceptToShow(c, cardIds, loadSeenConcepts(), allCases(), progress.records, new Set([...dominados, ...adiar])));
  const fecharPrimm = () => {
    if (primm) markConceptSeen(primm);
    proximoPrimm(tentar);
    topo();
    inicio.current = Date.now();
  };
  // "Tentar sem o cartão": o cartão fica adiado (não conta como visto: se você sair sem jogar, ele volta).
  const tentarPrimeiro = () => {
    if (!primm) return;
    const t = [...tentar, primm];
    setTentar(t);
    setAdiados((a) => (a.includes(primm) ? a : [...a, primm]));
    proximoPrimm(t);
    topo();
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
        <ConceptCard card={primmCard} fechar="Entendi, ir para o caso →" onClose={fecharPrimm} onTentar={tentarPrimeiro} />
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
      {needsDesktop && (
        <div className="verdict desktop-only" role="note">
          <p>📌 Este caso é para o computador: ele pede para escrever uma consulta completa. Você pode ler a história aqui e
            resolver depois no computador.</p>
          {next && <a className="button primary" href={routeToHash({ name: 'caso', id: next.id })}>Próximo caso para o celular →</a>}
          <a className="button" href="#/">Voltar</a>
        </div>
      )}
      <div className="case-grid">
        <section className="briefing">
          <p className="story">{c.tempoLimite ? textoComTempo(c.historia, tempoPref) : c.historia}</p>
          {multi ? etapas.map((e, j) => {
            const feita = fim || j < etapa || (!!etapaFeita && j === etapa);
            if (j > etapa && !fim) return null;
            return <p key={j} className={feita ? 'question etapa feita' : 'question etapa'}>
              <strong>Etapa {j + 1} de {etapas.length}{feita ? ' ✅' : ''}:</strong> {e.pergunta}</p>;
          }) : <p className="question"><strong>Pergunta:</strong> {c.pergunta}</p>}
          {multi && retomada && !fim && <p className="muted">Você continua de onde parou: {etapa === 1 ? 'a etapa 1 já está feita' : `as etapas 1 a ${etapa} já estão feitas`}.</p>}
          {c.pistas.length > 0 && (<><h3>Pistas</h3><ul>{c.pistas.map((p) => <li key={p}>{p}</li>)}</ul></>)}
          {cartoes.length > 0 && (
            <p className="concept-buttons">
              {cartoes.map((k) => (
                <button key={k.id} className="ghost" aria-expanded={conceitoAberto === k.id}
                  onClick={() => { setAbertoSozinho(false); setConceitoAberto((x) => (x === k.id ? null : k.id)); }}>📘 {k.titulo}</button>
              ))}
            </p>
          )}
          {adiados.length > 0 && !fim && (
            <p className="muted tentar-aviso">🧗 Tentando sem o cartão de conceito: ele abre sozinho se você errar ou pedir a dica 2.</p>
          )}
          {aberto && (
            <div ref={cartaoRef} className="cartao-aberto">
              {abertoSozinho && <p className="muted tentar-aviso">📘 O cartão abriu para ajudar. Ele continua no botão Conceito.</p>}
              <ConceptCard key={aberto.id} card={aberto} fechar="Fechar conceito" onClose={() => { setConceitoAberto(null); setAbertoSozinho(false); }} />
            </div>
          )}
          {!fim && !needsDesktop && <HintPanel dicas={c.dicas} shown={hints} onShow={() => {
            const h = Math.min(3, hints + 1);
            setHints(h);
            if (multi && !review) guardarEtapa(original.id, etapa, h);
            if (!review) abrirSeTropecar(h);
          }} />}
        </section>
        {(!needsDesktop || review) && <section className="play">
          {etapaFeita && !solvedNow ? (
            <div className="verdict right etapa-certa" role="status">
              <h3>✅ Etapa {etapa + 1} de {etapas.length} certa</h3>
              {etapaFeita.previsao && <p className="previsao-comparacao">🔎 {etapaFeita.previsao}</p>}
              {etapaFeita.notas.length > 0 && <aside className="portability">{etapaFeita.notas.map((n) => <p key={n}>ℹ️ {n}</p>)}</aside>}
              {etapaFeita.resultado && <ResultTable result={etapaFeita.resultado} />}
              <p>Olhe o resultado com calma. A etapa {etapa + 2} pergunta: {etapas[etapa + 1]?.pergunta}</p>
              <button className="primary" onClick={liberarEtapa}>Ir para a etapa {etapa + 2} →</button>
            </div>
          ) : solvedNow ? (
            <div className="verdict right" role="status">
              <h3>Caso resolvido! {!review && <Stars n={estrelasAgora} />}</h3>
              {!review && <p className="dominio-linha">{c.conceitos.map((k) => <span key={k}>{textoProgressoDominio(conceptCard(k)?.titulo ?? k, progressoDominio(progress, allCases(), k))}</span>)}</p>}
              {calib && <p className="calib">{calib}</p>}
              {previsaoMsg && <p className="previsao-comparacao">🔎 {previsaoMsg}</p>}
              <p>{c.explicacao}</p>
              {c.tipo === 'achar-erro' && c.consultaErrada && c.consultaOficial && c.linhaDoErro && <LinhaCorrigida c={c} />}
              {porQue.length > 0 && (
                <>
                  <h4>Por que as outras opções não servem</h4>
                  <ul>{porQue.map(([i, t]) => <li key={i}><code>{c.opcoes![Number(i)]}</code>: {t}</li>)}</ul>
                </>
              )}
              {c.alternativa && (<><h4>Outra forma de resolver</h4><pre className="code">{c.alternativa}</pre></>)}
              {multi ? (<><h4>Solução oficial</h4>{etapas.map((e, j) => <div key={j}><p className="muted">Etapa {j + 1}</p><pre className="code">{e.tipo === 'sql' ? e.consultaOficial : ''}</pre></div>)}</>)
                : c.consultaOficial && c.tipo !== 'achar-erro' && (<><h4>Solução oficial</h4><pre className="code">{c.consultaOficial}</pre></>)}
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
                lembrar sem ajuda. O importante agora é entender:</p>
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
          ) : needsDesktop ? null : c.tipo === 'prever-saida' || c.tipo === 'logica' ? (
            <ChoiceChallenge key={`${c.id}-${tentativa}`} c={c} onResult={onResult} />
          ) : c.tipo === 'montar-pecas' ? (
            <PiecesChallenge key={c.id} c={c} onResult={(ok) => onResult(ok)} />
          ) : c.tipo === 'achar-erro' && light ? (
            <BugLineChallenge key={c.id} c={c} onResult={(ok) => onResult(ok)} />
          ) : (
            <Suspense fallback={<p className="muted">Abrindo o editor…</p>}>
              <InvestigationChallenge key={`${c.id}-${etapa}`} c={cEtapa} semente={plano?.semente ?? 1} onResult={onResult} previsaoAtiva={!light}
                sqlInicial={sqlEtapa} />
            </Suspense>
          )}
          {review && !fim && <button className="ghost" onClick={() => { if (!reviewRecorded.current) update((p) => recordReview(p, c.id, false, new Date(), plano?.variante ?? 0)); review.onDone(false); }}>Pular (conta como erro)</button>}
        </section>}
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

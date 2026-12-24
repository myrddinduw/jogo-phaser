import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { routeToHash } from '../../../app/router';
import { recordEvent } from '../../../progress/model';
import { useProgress } from '../../../progress/useProgress';
import { selecaoCaseById, type EtapaCase, type SelecaoCase, type Setor } from '../../../selecao/cases';
import type { QueryResult } from '../../../engine/types';
import { ResultTable } from '../../ResultTable';
import dadosAchados from '../../../selecao/dadosAchados.json';
import {
  apagarEstado, avancar, caseIdEtapa, consultaAchada, mostraDadosAchados, concluirEtapa, estadoAoAbrir, juntarEventos, NOMES_ETAPA, NOMES_SETOR, recomecado,
  pedeComputador, responder, salvarEstado, sessao, situacao, type EstadoCase, type RespostaEtapa,
} from '../../../selecao/casesUi';
import {
  EtapaEscolha, EtapaEstimativaView, EtapaGraficoView, EtapaIndicadoresView, EtapaRecomendacaoView,
} from './Etapas';
import './cases.css';

// Editor e DuckDB só no computador, carregados quando a etapa aparece.
const SqlEtapa = lazy(() => import('./SqlEtapa'));
const DadosPainel = lazy(() => import('./DadosPainel'));

interface Props { id: string; light: boolean }

export default function SelecaoCaseScreen({ id, light }: Props) {
  const c = selecaoCaseById(id);
  if (!c) return <p>Case não encontrado. <a href={routeToHash({ name: 'selecao-cases' })}>Voltar à Sala de Cases</a></p>;
  return <CaseView key={c.id} c={c} light={light} />;
}

/** Setor cujas tabelas o case carrega (base 'aurora': só o Aurora). */
const baseSetor = (c: SelecaoCase): Setor | undefined => (c.base === 'aurora' ? undefined : c.base);

function CaseView({ c, light }: { c: SelecaoCase; light: boolean }) {
  const { progress, update } = useProgress();
  // Sem estado salvo nesta aba, as etapas feitas vêm dos eventos (de qualquer aparelho).
  const [estado, setEstado] = useState<EstadoCase>(() => estadoAoAbrir(c, sessao(), progress.events, light, new Date()));
  const inicioEtapa = useRef(Date.now());
  const topo = useRef<HTMLDivElement>(null);

  useEffect(() => { salvarEstado(sessao(), estado); }, [estado]);
  // Etapas que chegam pela sincronização (feitas em outro aparelho) entram no estado.
  useEffect(() => { setEstado((e) => juntarEventos(c, e, progress.events)); }, [c, progress.events]);
  useEffect(() => { inicioEtapa.current = Date.now(); }, [estado.atual]);

  // Resultado final do case: um evento, uma vez, quando todas as etapas estão feitas.
  const sit = situacao(c, estado);
  useEffect(() => {
    if (sit !== 'resolvido' || estado.finalRegistrado) return;
    const agora = new Date();
    const dicas = Object.values(estado.respostas).reduce((s, r) => s + (r.dicas ?? 0), 0);
    update((p) => recordEvent(p, {
      at: agora.toISOString(), caseId: c.id, tipo: 'case', conceitos: [c.setor], modo: 'case', correto: true, dicas,
      segundos: Math.max(0, Math.round((agora.getTime() - new Date(estado.inicio).getTime()) / 1000)),
    }));
    setEstado((e) => ({ ...e, finalRegistrado: true }));
  }, [sit, estado.finalRegistrado, estado.inicio, estado.respostas, c, update]);

  const i = estado.atual;
  const etapa: EtapaCase | undefined = c.etapas[i];
  const feita = i >= 0 && estado.feitas[i];
  const resposta = estado.respostas[i] ?? {};

  const salvar = (patch: RespostaEtapa) => setEstado((e) => responder(e, i, patch));
  const tentativa = (correto: boolean) => {
    if (!etapa) return;
    const agora = Date.now();
    update((p) => recordEvent(p, {
      at: new Date(agora).toISOString(), caseId: caseIdEtapa(c, i), tipo: etapa.tipo, conceitos: [c.setor], modo: 'case',
      correto, dicas: etapa.tipo === 'sql' ? (estado.respostas[i]?.dicas ?? 0) : 0,
      segundos: Math.max(0, Math.round((agora - inicioEtapa.current) / 1000)),
    }));
    inicioEtapa.current = agora;
    if (correto) setEstado((e) => concluirEtapa(e, i));
  };
  const irPara = (f: (e: EstadoCase) => EstadoCase) => {
    setEstado(f);
    topo.current?.scrollIntoView({ block: 'start' });
  };
  const proxima = () => irPara((e) => avancar(c, e, light));
  const recomecar = () => { apagarEstado(sessao(), c.id); setEstado(recomecado(c, new Date())); };

  const props = { feita, resposta, salvar, tentativa };

  return (
    <article className="case selecao-case">
      <header className="case-head">
        <p className="muted"><a href={routeToHash({ name: 'selecao-cases' })}>Sala de Cases</a> · {NOMES_SETOR[c.setor]}</p>
        <h2>{c.titulo}</h2>
      </header>
      <div className="case-grid">
        <section className="briefing">
          <p className="empresa"><strong>{c.empresa}</strong> <span className="tag">{NOMES_SETOR[c.setor]}</span></p>
          <p className="story">{c.contexto}</p>
          <Passos c={c} estado={estado} light={light}
            onClick={(k) => irPara((e) => ({ ...e, atual: k }))} />
        </section>
        <section className="play" ref={topo}>
          {i < 0 || !etapa ? (
            <Fim c={c} sit={sit} recomecar={recomecar} />
          ) : (
            <>
              <h3 className="etapa-titulo">Etapa {i + 1} de {c.etapas.length} · {NOMES_ETAPA[etapa.tipo]}</h3>
              {mostraDadosAchados(c, i) && <DadosAchados c={c} light={light} />}
              {etapa.tipo === 'pedido' || etapa.tipo === 'estrutura' ? (
                <EtapaEscolha key={i} etapa={etapa} {...props} />
              ) : etapa.tipo === 'estimativa' ? (
                <EtapaEstimativaView key={i} etapa={etapa} {...props} />
              ) : etapa.tipo === 'indicadores' ? (
                <EtapaIndicadoresView key={i} etapa={etapa} {...props} />
              ) : etapa.tipo === 'recomendacao' ? (
                <EtapaRecomendacaoView key={i} etapa={etapa} {...props} />
              ) : etapa.tipo === 'grafico' ? (
                <EtapaGraficoView key={i} etapa={etapa} {...props}
                  dados={etapa.consultaApoio && <DadosApoio sql={etapa.consultaApoio} base={baseSetor(c)} light={light} />} />
              ) : feita ? (
                <>
                  <p className="question">{etapa.pergunta}</p>
                  <div className="verdict right" role="status">
                    <p className="ok"><strong>✓ Consulta certa.</strong></p>
                    {etapa.explicacao && <p>{etapa.explicacao}</p>}
                    <h4>Solução oficial</h4>
                    <pre className="code">{etapa.consultaOficial}</pre>
                  </div>
                  <DadosAchados c={c} light={light} />
                </>
              ) : light ? (
                <>
                  <p className="question">{etapa.pergunta}</p>
                  <div className="verdict computador">
                    <p>💻 <strong>Termine esta etapa no computador.</strong> Ela pede para escrever uma consulta SQL; as outras etapas você faz aqui.</p>
                  </div>
                </>
              ) : (
                <>
                  <p className="question">{etapa.pergunta}</p>
                  <Suspense fallback={<p className="muted">Abrindo o editor…</p>}>
                    <SqlEtapa key={i} etapa={etapa} base={baseSetor(c)} inicial={resposta.texto ?? ''} dicasVistas={resposta.dicas ?? 0}
                      salvar={salvar} tentativa={tentativa} />
                  </Suspense>
                </>
              )}
              {(feita || (light && pedeComputador(c, i))) && (
                <button className="primary proxima" onClick={proxima}>
                  {!feita ? 'Continuar com as outras etapas →' : avancar(c, estado, light).atual < 0 ? 'Fechar o case →' : 'Próxima etapa →'}
                </button>
              )}
            </>
          )}
        </section>
      </div>
    </article>
  );
}

/** Etapas do case: feitas (✓, dá para rever), a atual e as que faltam. */
function Passos({ c, estado, light, onClick }: { c: SelecaoCase; estado: EstadoCase; light: boolean; onClick: (i: number) => void }) {
  return (
    <ol className="passos" aria-label="Etapas do case">
      {c.etapas.map((e, k) => {
        const feita = estado.feitas[k];
        const atual = k === estado.atual;
        const pc = light && !feita && pedeComputador(c, k);
        const cls = [feita ? 'feita' : '', atual ? 'atual' : '', pc ? 'pc' : ''].filter(Boolean).join(' ') || undefined;
        const rotulo = `${k + 1}. ${NOMES_ETAPA[e.tipo]}`;
        return (
          <li key={k} className={cls} aria-current={atual ? 'step' : undefined}>
            {feita && !atual ? <button className="ghost passo" onClick={() => onClick(k)}>✓ {rotulo}</button>
              : <span className="passo">{feita ? '✓ ' : pc ? '💻 ' : ''}{rotulo}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function DadosApoio({ sql, base, light }: { sql: string; base?: Setor; light: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <details className="dados-painel" onToggle={(e) => setAberto((e.target as HTMLDetailsElement).open)}>
      <summary>Os dados do painel</summary>
      <pre className="code">{sql}</pre>
      {light ? <p className="muted">No computador, o resultado dessa consulta aparece aqui.</p>
        : aberto && <Suspense fallback={<p className="muted">Carregando os dados…</p>}><DadosPainel sql={sql} base={base} /></Suspense>}
    </details>
  );
}

/**
 * "Os dados que você achou": o resultado da consulta oficial da etapa SQL, à vista enquanto se escolhem os indicadores e
 * se escreve a recomendação. No computador roda a consulta no DuckDB; no celular (sem DuckDB) usa o resultado pronto,
 * gerado e conferido por tests/dadosAchados.test.ts.
 */
function DadosAchados({ c, light }: { c: SelecaoCase; light: boolean }) {
  const sql = consultaAchada(c);
  if (!sql) return null;
  const pronto = (dadosAchados as Record<string, QueryResult>)[c.id];
  return (
    <section className="dados-achados" aria-label="Os dados que você achou">
      <h4>Os dados que você achou</h4>
      {light ? (pronto ? <ResultTable result={pronto} /> : <p className="muted">No computador, o resultado da consulta aparece aqui.</p>)
        : <Suspense fallback={<p className="muted">Carregando os dados…</p>}><DadosPainel sql={sql} base={baseSetor(c)} /></Suspense>}
    </section>
  );
}

function Fim({ c, sit, recomecar }: { c: SelecaoCase; sit: ReturnType<typeof situacao>; recomecar: () => void }) {
  const lista = <a className="button" href={routeToHash({ name: 'selecao-cases' })}>Voltar à Sala de Cases</a>;
  if (sit === 'falta-computador') {
    return (
      <div className="verdict computador" role="status">
        <h3>Falta só a etapa SQL</h3>
        <p>💻 As outras etapas estão feitas. Abra este case no computador para escrever a consulta e fechar o case.</p>
        {lista}
      </div>
    );
  }
  return (
    <div className="verdict right" role="status">
      <h3>Case resolvido!</h3>
      <p>Você passou pelas {c.etapas.length} etapas: entendeu o pedido, montou as hipóteses, estimou, foi aos dados,
        escolheu os indicadores e escreveu a recomendação.</p>
      {lista}
      <button className="ghost" onClick={recomecar}>Refazer o case</button>
    </div>
  );
}

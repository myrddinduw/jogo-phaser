import { useCallback, useRef, useState } from 'react';
import type { Case } from '../content/schema';
import { amostraNoErro, compareResults, type AmostraDiferenca } from '../engine/compare';
import { DiffDoErro } from './DiffDoErro';
import { PORTABILITY_NOTES, portabilityNotes, type PortabilityId } from '../engine/portability';
import { MSG_CANCELADA } from '../engine/serialRunner';
import type { QueryResult, RunQuery, Verdict } from '../engine/types';
import { ResultTable } from './ResultTable';
import { emptyResultHint } from './logic';
import { SchemaPanel } from './SchemaPanel';
import { auroraSchema } from '../data/schema';
import { tabelasVisiveis } from './missoes/telaDeMissao';
import { SqlEditor } from './SqlEditor';
import { ROTULOS_CONFIANCA, type Confianca, type ProgressEvent } from '../progress/model';
import {
  FAIXAS_LINHAS, comparacaoPrevisao, deveMostrarPrevisao, marcarPularPrevisao, pularPrevisaoNaSessao, type FaixaLinhas,
} from './previsao';

/** resultado e sql: o que foi entregue (a investigação em etapas mostra o resultado e leva a consulta para a etapa seguinte). */
export interface InvestigationExtra { notas: string[]; previsao?: ProgressEvent['previsao']; resultado?: QueryResult; sql?: string }
interface Props {
  c: Case;
  onResult: (correct: boolean, extra: InvestigationExtra) => void;
  /** Base usada para executar e conferir (2 = base B, usada na revisão). */
  semente?: 1 | 2;
  /** Pergunta "quantas linhas você espera?" antes da primeira execução (só em investigação e dados sujos). */
  previsaoAtiva?: boolean;
  /** Texto inicial do editor (a etapa seguinte começa com a consulta que passou na anterior). */
  sqlInicial?: string;
  /** Mostrar no painel as tabelas das missões (com prefixo de camada): só para quem já abriu as missões. */
  tabelasDeMissoes?: boolean;
}

type Acao = 'executar' | 'entregar';
/** Estado da previsão em ref: os botões confirmam e já executam no mesmo clique. */
interface EstadoPrevisao { faixa?: FaixaLinhas; confianca?: Confianca; confirmada: boolean; final?: ProgressEvent['previsao']; enviada: boolean }

const DECOREBA = 'Funciona na base de treino, mas não numa base parecida: sua consulta depende de valores específicos ("chumbados"). Escreva uma regra que valha para qualquer dado.';

const motor = () => import('../engine/duckBrowser');

export default function InvestigationChallenge({ c, onResult, semente = 1, previsaoAtiva = false, sqlInicial, tabelasDeMissoes = false }: Props) {
  const [sqlText, setSqlText] = useState(sqlInicial ?? (c.tipo === 'achar-erro' ? c.consultaErrada! : '-- escreva sua consulta aqui\n'));
  const [busy, setBusy] = useState<null | 'executando' | 'conferindo'>(null);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [veredito, setVeredito] = useState<Verdict | null>(null);
  const [diff, setDiff] = useState<AmostraDiferenca | null>(null);
  const [notas, setNotas] = useState<string[]>([]);
  // A nota de LIMIT aparece só na primeira vez neste caso.
  const ignorar = useRef<PortabilityId[]>([]);
  const busyRef = useRef(false);
  const prev = useRef<EstadoPrevisao>({ confirmada: false, enviada: false });
  const [pedindo, setPedindo] = useState<Acao | null>(null);
  const [escolha, setEscolha] = useState<{ faixa?: FaixaLinhas; confianca?: Confianca }>({});
  const [comparacao, setComparacao] = useState<string | null>(null);
  const [avisoVazio, setAvisoVazio] = useState<string | null>(null);
  const jaRodou = useRef(false);

  /** true se ainda precisa da previsão antes de rodar (abre o passo e não roda). */
  const segurarParaPrever = (acao: Acao): boolean => {
    const mostrar = deveMostrarPrevisao({
      tipo: c.tipo, ativa: previsaoAtiva, pulou: pularPrevisaoNaSessao(), jaRodou: jaRodou.current, jaPreveu: prev.current.confirmada,
    });
    if (!mostrar) return false;
    // Com a faixa já escolhida, o atalho de teclado confirma.
    if (pedindo && prev.current.faixa) { prev.current.confirmada = true; setPedindo(null); return false; }
    setPedindo(acao);
    return true;
  };
  /** Primeiro resultado depois da previsão: compara e guarda para o evento. */
  const resolverPrevisao = (linhas: number) => {
    const p = prev.current;
    if (!p.confirmada || p.final || !p.faixa) return;
    p.final = { faixa: p.faixa, linhas, ...(p.confianca !== undefined ? { confianca: p.confianca } : {}) };
    setComparacao(comparacaoPrevisao(p.final, linhas));
  };
  /** A previsão vai só no primeiro evento depois de resolvida. */
  const previsaoDoEvento = (): ProgressEvent['previsao'] | undefined => {
    const p = prev.current;
    if (!p.final || p.enviada) return undefined;
    p.enviada = true;
    return p.final;
  };

  const runner = useCallback(async (seed: 1 | 2): Promise<RunQuery> => (await motor()).getBrowserRunner(seed), []);
  const amostra = useCallback(async (sql: string) => (await runner(semente))(sql), [runner, semente]);

  const avaliarPortabilidade = (sql: string): string[] => {
    const n = portabilityNotes(sql, { ignorar: ignorar.current });
    if (n.includes(PORTABILITY_NOTES.limit)) ignorar.current = [...ignorar.current, 'limit'];
    setNotas(n);
    return n;
  };

  const comecar = (b: 'executando' | 'conferindo'): boolean => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(b); setErro(null); setVeredito(null); setDiff(null);
    return true;
  };
  const terminar = () => { busyRef.current = false; setBusy(null); };

  const executar = async () => {
    if (busyRef.current || segurarParaPrever('executar')) return;
    if (!comecar('executando')) return;
    jaRodou.current = true;
    const sql = sqlText;
    try {
      const run = await runner(semente);
      const r = await run(sql);
      setResult(r);
      setAvisoVazio(emptyResultHint(sql, r.rows.length));
      resolverPrevisao(r.rows.length);
      avaliarPortabilidade(sql);
    } catch (e) {
      // Cancelar (também durante a carga do banco) volta ao estado de antes: o resultado anterior fica.
      if ((e as Error).message !== MSG_CANCELADA) setResult(null);
      setErro((e as Error).message);
    } finally { terminar(); }
  };

  const entregar = async () => {
    if (busyRef.current || segurarParaPrever('entregar')) return;
    if (!comecar('conferindo')) return;
    jaRodou.current = true;
    const sql = sqlText;
    try {
      const run = await runner(semente);
      const mine = await run(sql);
      setResult(mine);
      setAvisoVazio(emptyResultHint(sql, mine.rows.length));
      resolverPrevisao(mine.rows.length);
      const oficial = await run(c.consultaOficial!);
      let v = compareResults(mine, oficial, c.correcao);
      // Amostra da diferença: só na base de treino, fora do sem_diff e com a oficial de mais de 3 linhas.
      const amostraErro = amostraNoErro(v, oficial, mine, c.correcao, { semente, semDiff: c.semDiff === true });
      // Na base de treino, a conferência anti-decoreba roda também na base B. Na revisão já estamos nela.
      if (v.ok && c.correcao.antiDecoreba && semente === 1) {
        const runB = await runner(2);
        const vb = compareResults(await runB(sql), await runB(c.consultaOficial!), c.correcao);
        if (!vb.ok) v = { ok: false, problemas: [DECOREBA] };
      }
      setVeredito(v);
      setDiff(amostraErro);
      const n = avaliarPortabilidade(sql);
      const previsao = previsaoDoEvento();
      onResult(v.ok, { notas: n, resultado: mine, sql, ...(previsao ? { previsao } : {}) });
    } catch (e) {
      setErro((e as Error).message);
    } finally { terminar(); }
  };

  const cancelar = async () => { (await motor()).cancelBrowserQueries(); };

  const escolher = (e: { faixa?: FaixaLinhas; confianca?: Confianca }) => {
    const nova = { ...escolha, ...e };
    setEscolha(nova);
    prev.current.faixa = nova.faixa;
    prev.current.confianca = nova.confianca;
  };
  const rodarComPrevisao = () => {
    const acao = pedindo;
    prev.current.confirmada = true;
    setPedindo(null);
    void (acao === 'entregar' ? entregar() : executar());
  };
  const pular = () => {
    const acao = pedindo;
    marcarPularPrevisao();
    setPedindo(null);
    void (acao === 'entregar' ? entregar() : executar());
  };

  return (
    <section className="workbench">
      {semente === 2 && <p className="muted">Revisão na base B: os dados são outros, a regra é a mesma.</p>}
      <SqlEditor initial={sqlText} onChange={setSqlText} onRun={() => void executar()} onSubmit={() => void entregar()} />
      {notas.length > 0 && (
        <aside className="portability" aria-label="Notas de portabilidade">
          {notas.map((n) => <p key={n}>ℹ️ {n}</p>)}
        </aside>
      )}
      {pedindo ? (
        <div className="previsao" role="group" aria-label="Previsão antes de rodar">
          <p className="previsao-titulo"><strong>Antes de rodar: quantas linhas você espera?</strong></p>
          <div className="chips">
            {FAIXAS_LINHAS.map((f) => (
              <button key={f} type="button" className={escolha.faixa === f ? 'chip on' : 'chip'} aria-pressed={escolha.faixa === f}
                onClick={() => escolher({ faixa: f })}>{f}</button>
            ))}
          </div>
          <p className="muted previsao-sub">E qual a sua confiança? (opcional)</p>
          <div className="chips">
            {ROTULOS_CONFIANCA.map((r, i) => (
              <button key={r} type="button" className={escolha.confianca === i ? 'chip on' : 'chip'} aria-pressed={escolha.confianca === i}
                onClick={() => escolher({ confianca: i as Confianca })}>{r}</button>
            ))}
          </div>
          <div className="actions">
            <button className="primary" disabled={!escolha.faixa} onClick={rodarComPrevisao}>
              {pedindo === 'entregar' ? 'Entregar com essa previsão' : '▶ Executar com essa previsão'}
            </button>
            <button className="ghost" onClick={pular}>Pular <span className="muted">(não perguntar de novo nesta sessão)</span></button>
          </div>
        </div>
      ) : (
      <div className="actions">
        <button onClick={() => void executar()} disabled={!!busy}>▶ Executar <span className="muted">(Ctrl+Enter)</span></button>
        <button className="primary" onClick={() => void entregar()} disabled={!!busy}>Entregar resposta <span className="muted">(Ctrl+Shift+Enter)</span></button>
        {busy && <button className="danger" onClick={() => void cancelar()}>■ Cancelar</button>}
        {busy && <span className="muted">{busy === 'executando' ? 'Executando…' : 'Conferindo…'} (a primeira vez carrega o banco)</span>}
      </div>
      )}
      {comparacao && <p className="previsao-comparacao" role="status">🔎 {comparacao}</p>}
      {erro && <p className="error" role="alert">{erro}</p>}
      {veredito && !veredito.ok && (
        <div className="verdict wrong" role="alert">
          <strong>Ainda não.</strong>
          <ul>{veredito.problemas.map((p) => <li key={p}>{p}</li>)}</ul>
          {diff && result && <DiffDoErro amostra={diff} colunas={result.columns} destaque={veredito.colunaSuspeita} />}
          {!diff && veredito.extras && veredito.extras.total > 0 && result && (
            <>
              <p className="muted">{veredito.extras.total === 1 ? 'A linha do seu resultado que sobra:' : 'Algumas das linhas do seu resultado que sobram:'}</p>
              <ResultTable result={{ columns: result.columns, rows: veredito.extras.amostra }} total={veredito.extras.total}
                destaque={veredito.colunaSuspeita} />
            </>
          )}
        </div>
      )}
      {avisoVazio && result && <p className="hint" role="status">💡 {avisoVazio}</p>}
      {result && <ResultTable result={result} destaque={veredito && !veredito.ok ? veredito.colunaSuspeita : undefined} />}
      <SchemaPanel run={amostra} tabelas={tabelasVisiveis(auroraSchema(), tabelasDeMissoes)} />
    </section>
  );
}

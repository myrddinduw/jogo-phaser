import { useCallback, useRef, useState } from 'react';
import type { Case } from '../content/schema';
import { compareResults } from '../engine/compare';
import { PORTABILITY_NOTES, portabilityNotes, type PortabilityId } from '../engine/portability';
import { MSG_CANCELADA } from '../engine/serialRunner';
import type { QueryResult, RunQuery, Verdict } from '../engine/types';
import { ResultTable } from './ResultTable';
import { SchemaPanel } from './SchemaPanel';
import { SqlEditor } from './SqlEditor';

export interface InvestigationExtra { notas: string[] }
interface Props {
  c: Case;
  onResult: (correct: boolean, extra: InvestigationExtra) => void;
  /** Base usada para executar e conferir (2 = base B, usada na revisão). */
  semente?: 1 | 2;
}

const DECOREBA = 'Funciona na base de treino, mas não numa base parecida: sua consulta depende de valores específicos ("chumbados"). Escreva uma regra que valha para qualquer dado.';

const motor = () => import('../engine/duckBrowser');

export default function InvestigationChallenge({ c, onResult, semente = 1 }: Props) {
  const [sqlText, setSqlText] = useState(c.tipo === 'achar-erro' ? c.consultaErrada! : '-- escreva sua consulta aqui\n');
  const [busy, setBusy] = useState<null | 'executando' | 'conferindo'>(null);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [veredito, setVeredito] = useState<Verdict | null>(null);
  const [notas, setNotas] = useState<string[]>([]);
  // A nota de LIMIT aparece só na primeira vez neste caso.
  const ignorar = useRef<PortabilityId[]>([]);
  const busyRef = useRef(false);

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
    setBusy(b); setErro(null); setVeredito(null);
    return true;
  };
  const terminar = () => { busyRef.current = false; setBusy(null); };

  const executar = async () => {
    if (!comecar('executando')) return;
    const sql = sqlText;
    try {
      const run = await runner(semente);
      setResult(await run(sql));
      avaliarPortabilidade(sql);
    } catch (e) {
      // Cancelar (também durante a carga do banco) volta ao estado de antes: o resultado anterior fica.
      if ((e as Error).message !== MSG_CANCELADA) setResult(null);
      setErro((e as Error).message);
    } finally { terminar(); }
  };

  const entregar = async () => {
    if (!comecar('conferindo')) return;
    const sql = sqlText;
    try {
      const run = await runner(semente);
      const mine = await run(sql);
      setResult(mine);
      let v = compareResults(mine, await run(c.consultaOficial!), c.correcao);
      // Na base de treino, a conferência anti-decoreba roda também na base B. Na revisão já estamos nela.
      if (v.ok && c.correcao.antiDecoreba && semente === 1) {
        const runB = await runner(2);
        const vb = compareResults(await runB(sql), await runB(c.consultaOficial!), c.correcao);
        if (!vb.ok) v = { ok: false, problemas: [DECOREBA] };
      }
      setVeredito(v);
      const n = avaliarPortabilidade(sql);
      onResult(v.ok, { notas: n });
    } catch (e) {
      setErro((e as Error).message);
    } finally { terminar(); }
  };

  const cancelar = async () => { (await motor()).cancelBrowserQueries(); };

  return (
    <section className="workbench">
      {semente === 2 && <p className="muted">Revisão na base B: os dados são outros, a regra é a mesma.</p>}
      <SqlEditor initial={sqlText} onChange={setSqlText} onRun={() => void executar()} onSubmit={() => void entregar()} />
      {notas.length > 0 && (
        <aside className="portability" aria-label="Notas de portabilidade">
          {notas.map((n) => <p key={n}>ℹ️ {n}</p>)}
        </aside>
      )}
      <div className="actions">
        <button onClick={() => void executar()} disabled={!!busy}>▶ Executar <span className="muted">(Ctrl+Enter)</span></button>
        <button className="primary" onClick={() => void entregar()} disabled={!!busy}>Entregar resposta <span className="muted">(Ctrl+Shift+Enter)</span></button>
        {busy && <button className="danger" onClick={() => void cancelar()}>■ Cancelar</button>}
        {busy && <span className="muted">{busy === 'executando' ? 'Executando…' : 'Conferindo…'} (a primeira vez carrega o banco)</span>}
      </div>
      {erro && <p className="error" role="alert">{erro}</p>}
      {veredito && !veredito.ok && (
        <div className="verdict wrong" role="alert">
          <strong>Ainda não.</strong>
          <ul>{veredito.problemas.map((p) => <li key={p}>{p}</li>)}</ul>
          {veredito.extras && veredito.extras.total > 0 && result && (
            <>
              <p className="muted">{veredito.extras.total === 1 ? 'A linha do seu resultado que sobra:' : 'Algumas das linhas do seu resultado que sobram:'}</p>
              <ResultTable result={{ columns: result.columns, rows: veredito.extras.amostra }} total={veredito.extras.total}
                destaque={veredito.colunaSuspeita} />
            </>
          )}
        </div>
      )}
      {result && <ResultTable result={result} destaque={veredito && !veredito.ok ? veredito.colunaSuspeita : undefined} />}
      <SchemaPanel run={amostra} />
    </section>
  );
}

import { useState } from 'react';
import type { Case } from '../content/schema';
import { compareResults } from '../engine/compare';
import type { QueryResult, RunQuery } from '../engine/types';
import { ResultTable } from './ResultTable';
import { SchemaPanel } from './SchemaPanel';
import { SqlEditor } from './SqlEditor';

interface Props { c: Case; onResult: (correct: boolean) => void }

const DECOREBA = 'Funciona na base de treino, mas não numa base parecida: sua consulta depende de valores específicos ("chumbados"). Escreva uma regra que valha para qualquer dado.';

async function runners(): Promise<{ get: (seed: 1 | 2) => Promise<RunQuery> }> {
  const m = await import('../engine/duckBrowser');
  return { get: m.getBrowserRunner };
}

export default function InvestigationChallenge({ c, onResult }: Props) {
  const [sqlText, setSqlText] = useState(c.tipo === 'achar-erro' ? c.consultaErrada! : '-- escreva sua consulta aqui\n');
  const [busy, setBusy] = useState<null | 'executando' | 'conferindo'>(null);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [problemas, setProblemas] = useState<string[] | null>(null);

  const executar = async () => {
    setBusy('executando'); setErro(null); setProblemas(null);
    try {
      const run = await (await runners()).get(1);
      setResult(await run(sqlText));
    } catch (e) {
      setResult(null); setErro((e as Error).message);
    } finally { setBusy(null); }
  };

  const entregar = async () => {
    setBusy('conferindo'); setErro(null); setProblemas(null);
    try {
      const { get } = await runners();
      const runA = await get(1);
      const mine = await runA(sqlText);
      setResult(mine);
      let v = compareResults(mine, await runA(c.consultaOficial!), c.correcao);
      if (v.ok && c.correcao.antiDecoreba) {
        const runB = await get(2);
        const vb = compareResults(await runB(sqlText), await runB(c.consultaOficial!), c.correcao);
        if (!vb.ok) v = { ok: false, problemas: [DECOREBA] };
      }
      setProblemas(v.ok ? [] : v.problemas);
      onResult(v.ok);
    } catch (e) {
      setErro((e as Error).message);
    } finally { setBusy(null); }
  };

  return (
    <section className="workbench">
      <SqlEditor initial={sqlText} onChange={setSqlText} onRun={executar} />
      <div className="actions">
        <button onClick={executar} disabled={!!busy}>▶ Executar <span className="muted">(Ctrl+Enter)</span></button>
        <button className="primary" onClick={entregar} disabled={!!busy}>Entregar resposta</button>
        {busy && <span className="muted">{busy === 'executando' ? 'Executando…' : 'Conferindo…'} (a primeira vez carrega o banco)</span>}
      </div>
      {erro && <p className="error" role="alert">{erro}</p>}
      {problemas && problemas.length > 0 && (
        <div className="verdict wrong" role="alert">
          <strong>Ainda não.</strong>
          <ul>{problemas.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      {result && <ResultTable result={result} />}
      <SchemaPanel />
    </section>
  );
}

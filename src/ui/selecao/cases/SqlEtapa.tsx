import { useCallback, useMemo, useRef, useState } from 'react';
import { auroraSchema, type TableSchema } from '../../../data/schema';
import { setorTables } from '../../../data/setores/index';
import { compareResults } from '../../../engine/compare';
import { PORTABILITY_NOTES, portabilityNotes, type PortabilityId } from '../../../engine/portability';
import { MSG_CANCELADA } from '../../../engine/serialRunner';
import type { QueryResult, RunQuery, Verdict } from '../../../engine/types';
import type { EtapaSql, Setor } from '../../../selecao/cases';
import { ResultTable } from '../../ResultTable';
import { SchemaPanel } from '../../SchemaPanel';
import { SqlEditor } from '../../SqlEditor';

interface Props {
  etapa: EtapaSql;
  /** Setor cujas tabelas entram junto com o Aurora (sem setor: só o Aurora). */
  base?: Setor;
  inicial: string;
  dicasVistas: number;
  salvar: (patch: { texto?: string; dicas?: number }) => void;
  tentativa: (correto: boolean) => void;
}

const DECOREBA = 'Funciona na base de treino, mas não numa base parecida: sua consulta depende de valores específicos ("chumbados"). Escreva uma regra que valha para qualquer dado.';
const motor = () => import('../../../engine/duckBrowser');

/** Tabelas que o case usa: as do setor e, no banco, também as do Aurora (que o setor completa). */
function tabelasDaBase(base: Setor | undefined): TableSchema[] {
  if (!base) return auroraSchema();
  const setor = setorTables(base, 1).map((t) => ({ name: t.name, columns: t.columns }));
  return base === 'banco' ? [...setor, ...auroraSchema()] : setor;
}

/** Etapa SQL de um case: editor + Executar/Entregar com o motor do Projeto 1, na base do case (carregada sob demanda). */
export default function SqlEtapa({ etapa, base, inicial, dicasVistas, salvar, tentativa }: Props) {
  const [sqlText, setSqlText] = useState(inicial || '-- escreva sua consulta aqui\n');
  const [busy, setBusy] = useState<null | 'executando' | 'conferindo'>(null);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [veredito, setVeredito] = useState<Verdict | null>(null);
  const [notas, setNotas] = useState<string[]>([]);
  const ignorar = useRef<PortabilityId[]>([]);
  const busyRef = useRef(false);
  const tabelas = useMemo(() => tabelasDaBase(base), [base]);

  const runner = useCallback(async (seed: 1 | 2): Promise<RunQuery> => (await motor()).getBrowserRunner(seed, base), [base]);
  const amostra = useCallback(async (sql: string) => (await runner(1))(sql), [runner]);

  const avaliarPortabilidade = (sql: string) => {
    const n = portabilityNotes(sql, { ignorar: ignorar.current });
    if (n.includes(PORTABILITY_NOTES.limit)) ignorar.current = [...ignorar.current, 'limit'];
    setNotas(n);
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
      setResult(await (await runner(1))(sql));
      avaliarPortabilidade(sql);
    } catch (e) { // Cancelar (também durante a carga do banco) volta ao estado de antes: o resultado anterior fica.
      if ((e as Error).message !== MSG_CANCELADA) setResult(null);
      setErro((e as Error).message); } finally { terminar(); }
  };

  const entregar = async () => {
    if (!comecar('conferindo')) return;
    const sql = sqlText;
    try {
      const run = await runner(1);
      const mine = await run(sql);
      setResult(mine);
      let v = compareResults(mine, await run(etapa.consultaOficial), etapa.correcao);
      // Conferência anti-decoreba: a mesma consulta precisa acertar também na base B (semente 2).
      if (v.ok && etapa.correcao.antiDecoreba) {
        const runB = await runner(2);
        if (!compareResults(await runB(sql), await runB(etapa.consultaOficial), etapa.correcao).ok) v = { ok: false, problemas: [DECOREBA] };
      }
      setVeredito(v);
      avaliarPortabilidade(sql);
      tentativa(v.ok);
    } catch (e) { setErro((e as Error).message); } finally { terminar(); }
  };

  const cancelar = async () => { (await motor()).cancelBrowserQueries(); };

  return (
    <section className="workbench">
      <SqlEditor initial={sqlText} tabelas={tabelas} onChange={(v) => { setSqlText(v); salvar({ texto: v }); }}
        onRun={() => void executar()} onSubmit={() => void entregar()} />
      {notas.length > 0 && (
        <aside className="portability" aria-label="Notas de portabilidade">{notas.map((n) => <p key={n}>ℹ️ {n}</p>)}</aside>
      )}
      <div className="actions">
        <button onClick={() => void executar()} disabled={!!busy}>▶ Executar <span className="muted">(Ctrl+Enter)</span></button>
        <button className="primary" onClick={() => void entregar()} disabled={!!busy}>Entregar resposta <span className="muted">(Ctrl+Shift+Enter)</span></button>
        {busy && <button className="danger" onClick={() => void cancelar()}>■ Cancelar</button>}
        {busy && <span className="muted">{busy === 'executando' ? 'Executando…' : 'Conferindo…'} (a primeira vez carrega a base)</span>}
      </div>
      {etapa.dicas.length > 0 && (
        <section className="hints">
          {etapa.dicas.slice(0, dicasVistas).map((d, i) => <p key={i} className="hint"><strong>Dica {i + 1}:</strong> {d}</p>)}
          {dicasVistas < etapa.dicas.length && (
            <button className="ghost" onClick={() => salvar({ dicas: dicasVistas + 1 })}>Ver dica {dicasVistas + 1} de {etapa.dicas.length}</button>
          )}
        </section>
      )}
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
      <SchemaPanel run={amostra} tabelas={tabelas} titulo="Tabelas da base do case" />
    </section>
  );
}

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { allCases } from '../../content';
import { camadaDaTabela } from '../../data/camadas';
import { auroraSchema } from '../../data/schema';
import { PORTABILITY_NOTES, portabilityNotes, type PortabilityId } from '../../engine/portability';
import { MSG_CANCELADA } from '../../engine/serialRunner';
import type { QueryResult } from '../../engine/types';
import { estadoDaCarreira, missoesAbertas } from '../../progress/carreira';
import { safeStorage } from '../../progress/store';
import { useProgress } from '../../progress/useProgress';
import { ResultTable } from '../../ui/ResultTable';
import { SqlEditor } from '../../ui/SqlEditor';
import { emptyResultHint } from '../../ui/logic';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { MIN_PAINEL, limitarDivisor, passoDoTeclado } from './divisor';
import { CHAVE_RASCUNHO, RASCUNHO_INICIAL, guardarRascunho, lerRascunho } from './rascunho';
import './terminal.css';

const motor = () => import('../../engine/duckBrowser');
/** Espera antes de guardar o rascunho depois da última tecla. */
const ESPERA_RASCUNHO_MS = 400;
/** Fração da área dividida que fica com o editor quando a janela abre. */
const FRACAO_INICIAL = 0.45;
const TECLAS_DIVISOR = ['ArrowUp', 'ArrowDown', 'Home', 'End'] as const;
type TeclaDivisor = (typeof TECLAS_DIVISOR)[number];
const ehTeclaDivisor = (k: string): k is TeclaDivisor => (TECLAS_DIVISOR as readonly string[]).includes(k);

interface Execucao { result: QueryResult; segundos: number; avisoVazio: string | null; notas: string[] }

export interface PropsTerminal extends PropsConteudoJanela {
  /** Onde o rascunho fica guardado (padrão: o do Terminal SQL); o Servidor de dados tem o seu. */
  chaveRascunho?: string;
  /** Texto do editor na primeira abertura. */
  rascunhoInicial?: string;
  /** Troca a lista lateral padrão (selo + banco de treinamento) por outra. */
  lateral?: ReactNode;
  /** Linha de rodapé embaixo do editor. */
  rodape?: string;
  /** Conferência antes de executar (o Servidor checa a permissão de leitura): devolve a mensagem de erro ou null. */
  antesDeExecutar?: (sql: string) => string | null;
}

/**
 * Terminal SQL livre do AuroraOS: explora o banco de treinamento (semente 1) sem corrigir nada. As tabelas das
 * missões (com camada) só aparecem na lista e no autocompletar com o Portal de Dados aberto.
 */
export function Terminal({ abrir, ativa, chaveRascunho = CHAVE_RASCUNHO, rascunhoInicial = RASCUNHO_INICIAL, lateral, rodape, antesDeExecutar }: PropsTerminal) {
  const { progress } = useProgress();
  const selo = useMemo(() => estadoDaCarreira(progress, allCases()).selo, [progress]);
  const comMissoes = useMemo(() => missoesAbertas(progress, allCases()), [progress]);
  const tabelas = useMemo(() => (comMissoes ? auroraSchema() : auroraSchema().filter((t) => camadaDaTabela(t.name) === null)), [comMissoes]);

  // Rascunho: lido uma vez; guardado com uma pequena espera e na hora de fechar a janela.
  const [inicial] = useState(() => lerRascunho(safeStorage(), chaveRascunho, rascunhoInicial));
  const sqlRef = useRef(inicial);
  const timer = useRef<number | null>(null);
  const guardarAgora = useCallback(() => {
    if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; }
    guardarRascunho(safeStorage(), sqlRef.current, chaveRascunho);
  }, [chaveRascunho]);
  const mudou = useCallback((sql: string) => {
    sqlRef.current = sql;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(guardarAgora, ESPERA_RASCUNHO_MS);
  }, [guardarAgora]);
  useEffect(() => guardarAgora, [guardarAgora]);

  // Execução.
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [exec, setExec] = useState<Execucao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const ignorar = useRef<PortabilityId[]>([]);
  const conferir = useRef(antesDeExecutar);
  conferir.current = antesDeExecutar;

  const executar = useCallback(async () => {
    if (busyRef.current) return;
    const sql = sqlRef.current;
    const recusa = conferir.current?.(sql) ?? null;
    if (recusa) { setExec(null); setErro(recusa); return; }
    busyRef.current = true;
    setBusy(true); setErro(null);
    try {
      const run = await (await motor()).getBrowserRunner(1);
      const t0 = performance.now();
      const result = await run(sql);
      const segundos = (performance.now() - t0) / 1000;
      // A nota de LIMIT aparece só na primeira vez nesta janela.
      const notas = portabilityNotes(sql, { ignorar: ignorar.current });
      if (notas.includes(PORTABILITY_NOTES.limit)) ignorar.current = [...ignorar.current, 'limit'];
      setExec({ result, segundos, avisoVazio: emptyResultHint(sql, result.rows.length), notas });
    } catch (e) {
      // Cancelar volta ao estado de antes: o resultado anterior fica.
      if ((e as Error).message !== MSG_CANCELADA) setExec(null);
      setErro((e as Error).message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);
  const cancelar = async () => { (await motor()).cancelBrowserQueries(); };

  // Divisor: guardado como fração da altura (acompanha o redimensionamento), preso por limitarDivisor.
  const [soEditor, setSoEditor] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const [altura, setAltura] = useState(0);
  const [fracao, setFracao] = useState(FRACAO_INICIAL);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    setAltura(el.clientHeight);
    const obs = new ResizeObserver(() => setAltura(el.clientHeight));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const posicao = altura > 0 ? limitarDivisor(fracao * altura, altura) : 0;
  const mover = (y: number) => { if (altura > 0) setFracao(limitarDivisor(y, altura) / altura); };

  const arrastando = useRef(false);
  const descer = (e: PointerEvent<HTMLDivElement>) => {
    arrastando.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const arrastar = (e: PointerEvent<HTMLDivElement>) => {
    if (!arrastando.current || !area.current) return;
    mover(e.clientY - area.current.getBoundingClientRect().top);
  };
  const soltar = (e: PointerEvent<HTMLDivElement>) => {
    arrastando.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const teclaDivisor = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!ehTeclaDivisor(e.key) || altura <= 0) return;
    e.preventDefault();
    mover(passoDoTeclado(posicao, e.key, altura));
  };

  const [aberta, setAberta] = useState<string | null>(null);
  const segundos = exec ? exec.segundos.toFixed(2).replace('.', ',') : '';

  return (
    <div className="os-terminal-janela">
      <div className="os-terminal" data-ativa={ativa ? 'sim' : 'nao'}>
        {lateral ?? <aside className="os-terminal-lateral" aria-label={comMissoes ? 'Tabelas do banco de treinamento e das camadas' : 'Tabelas do banco de treinamento'}>
          <p className="os-terminal-selo"><span>{selo}</span></p>
          <h3>{comMissoes ? 'Banco de treinamento e camadas' : 'Banco de treinamento'}</h3>
          <ul>
            {tabelas.map((t) => (
              <li key={t.name}>
                <div className="os-terminal-tabela">
                  <button
                    type="button" className="os-terminal-expandir" aria-expanded={aberta === t.name}
                    aria-label={`Colunas de ${t.name}`} onClick={() => setAberta(aberta === t.name ? null : t.name)}
                  >{aberta === t.name ? '▾' : '▸'}</button>
                  <button type="button" className="os-terminal-nome" title="Abrir nos Arquivos" onClick={() => abrir('arquivos', { tabela: t.name })}>
                    {t.name}
                  </button>
                </div>
                {aberta === t.name && (
                  <ul className="os-terminal-colunas">
                    {t.columns.map((c) => <li key={c.name}><code>{c.name}</code> <span>{c.type}</span></li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </aside>}

        <div className="os-terminal-principal">
          <div className="os-terminal-acoes" role="toolbar" aria-label="Ações do Terminal">
            <button type="button" className="primary" onClick={() => void executar()} disabled={busy}>▶ Executar (Ctrl+Enter)</button>
            <button type="button" onClick={() => void cancelar()} disabled={!busy}>■ Cancelar</button>
            <button type="button" aria-pressed={soEditor} onClick={() => setSoEditor(!soEditor)}>Só editor</button>
            {busy && <span className="muted" role="status">executando…</span>}
          </div>

          <div className={'os-terminal-area' + (soEditor ? ' os-terminal-so-editor' : '')} ref={area}>
            <div className="os-terminal-editor" style={soEditor ? undefined : { height: posicao || undefined }}>
              <SqlEditor initial={inicial} onChange={mudou} onRun={() => void executar()} tabelas={tabelas} />
            </div>
            {!soEditor && (
              <>
                <div
                  className="os-terminal-divisor" role="separator" aria-orientation="horizontal" tabIndex={0}
                  aria-label="Divisor entre o editor e o resultado (setas, Home e End)"
                  aria-valuemin={altura > 0 ? Math.min(MIN_PAINEL, altura / 2) : 0}
                  aria-valuemax={altura > 0 ? Math.max(altura - MIN_PAINEL, altura / 2) : 0}
                  aria-valuenow={Math.round(posicao)}
                  onPointerDown={descer} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar}
                  onKeyDown={teclaDivisor}
                />
                <div className="os-terminal-resultado" aria-live="polite">
                  {erro && <p className="os-terminal-erro" role="alert">{erro}</p>}
                  {exec && (
                    <>
                      <p className="os-terminal-tempo muted">✓ executada em {segundos} s</p>
                      {exec.avisoVazio && <p className="os-terminal-nota">{exec.avisoVazio}</p>}
                      {exec.notas.map((n) => <p key={n} className="os-terminal-nota">{n}</p>)}
                      <ResultTable result={exec.result} />
                    </>
                  )}
                  {!exec && !erro && <p className="muted">Escreva uma consulta e tecle Ctrl+Enter para ver o resultado aqui.</p>}
                </div>
              </>
            )}
          </div>

          <p className="os-terminal-rodape">{rodape ?? 'Conectado: banco de treinamento (semente 1) · Somente SELECT e WITH'}</p>
        </div>
      </div>
    </div>
  );
}

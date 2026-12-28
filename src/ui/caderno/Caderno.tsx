/**
 * Caderno (notebook) completo: células de texto e de SQL, executar uma ou todas, mover, duplicar, apagar, gráfico
 * opcional, exportar (.json e .md) e importar (.json). Usado na janela do AuroraOS e em #/caderno no computador; no
 * modo leve quem abre é o CadernoScreen, sem este arquivo (que traz o editor e o DuckDB).
 * As consultas rodam no mesmo motor e com a mesma guarda do Terminal (getBrowserRunner(1) → runSelect: só SELECT e
 * WITH, mesmo limite de linhas). Os cadernos ficam só no aparelho (guardados.ts).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { allCases } from '../../content';
import { camadaDaTabela } from '../../data/camadas';
import { auroraSchema } from '../../data/schema';
import { MSG_CANCELADA } from '../../engine/serialRunner';
import { missoesAbertas } from '../../progress/carreira';
import { safeStorage } from '../../progress/store';
import { useProgress } from '../../progress/useProgress';
import { escolherGrafico } from '../../caderno/grafico';
import { guardarCadernos, lerCadernos, type EstadoCadernos } from '../../caderno/guardados';
import { CADERNOS_GUIADOS, cadernoDoGuiado, type CadernoGuiado } from '../../caderno/guiados';
import {
  apagarCelula, duplicarCelula, editarCelula, moverCelula, novaCelula, novoCaderno, type Caderno as TCaderno, type Celula,
  type CelulaCodigo, type CelulaTexto, type MudancaCelula, type TipoCelula,
} from '../../caderno/modelo';
import { cadernoParaJson, cadernoParaMarkdown, importarCaderno, nomeDoArquivo, type ResultadoCelula } from '../../caderno/serializacao';
import { ResultTable } from '../ResultTable';
import { SqlEditor } from '../SqlEditor';
import { baixarTexto } from '../exportCsv';
import { GraficoCelula } from './GraficoCelula';
import { Markdown } from './Markdown';
import './caderno.css';

const motor = () => import('../../engine/duckBrowser');
const ESPERA_GUARDAR_MS = 400;
const MAX_ARQUIVO = 1_000_000;

interface Execucao { resultado: ResultadoCelula; segundos?: number }

const novoId = (existentes: TCaderno[]): string => {
  let id = `cad-${Date.now().toString(36)}`;
  for (let n = 2; existentes.some((c) => c.id === id); n++) id = `cad-${Date.now().toString(36)}-${n}`;
  return id;
};
const rotuloTipo = (c: Celula) => (c.tipo === 'texto' ? 'Texto' : c.linguagem.toUpperCase());

function CelulaDeTexto({ c, editando, setEditando, mudar }: { c: CelulaTexto; editando: boolean; setEditando: (v: boolean) => void; mudar: (m: MudancaCelula) => void }) {
  const tecla = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); setEditando(false); }
  };
  if (editando) {
    return (
      <textarea
        className="caderno-texto-editor" value={c.texto} rows={Math.min(14, Math.max(3, c.texto.split('\n').length + 1))}
        aria-label="Texto da célula (markdown simples; Ctrl+Enter mostra o texto pronto)" autoFocus
        onFocus={() => setEditando(true)} onChange={(e) => mudar({ texto: e.target.value })} onKeyDown={tecla}
      />
    );
  }
  return c.texto.trim() ? <Markdown texto={c.texto} /> : <p className="muted">Célula de texto vazia. Toque em Editar para escrever.</p>;
}

function Resultado({ id, c, exec, mudar }: { id: string; c: CelulaCodigo; exec: Execucao | undefined; mudar: (m: MudancaCelula) => void }) {
  if (!exec) return null;
  const r = exec.resultado;
  if (r.tipo === 'erro') return <p className="caderno-erro" role="alert">{r.mensagem}</p>;
  const g = escolherGrafico(r.result);
  return (
    <div className="caderno-resultado">
      {exec.segundos !== undefined && <p className="caderno-tempo">✓ executada em {exec.segundos.toFixed(2).replace('.', ',')} s</p>}
      <ResultTable result={r.result} />
      {g ? (
        <>
          <button type="button" className="caderno-botao-grafico" aria-pressed={c.grafico} onClick={() => mudar({ grafico: !c.grafico })}>
            📊 {c.grafico ? 'Esconder o gráfico' : 'Mostrar o gráfico'}
          </button>
          {c.grafico && <GraficoCelula id={`${id}-graf`} g={g} />}
        </>
      ) : (
        <p className="muted caderno-dica-grafico">Gráfico: aparece quando o resultado tem 2 colunas, uma delas numérica, e até 60 linhas.</p>
      )}
    </div>
  );
}

export default function Caderno() {
  const { progress } = useProgress();
  const comMissoes = useMemo(() => missoesAbertas(progress, allCases()), [progress]);
  const tabelas = useMemo(() => (comMissoes ? auroraSchema() : auroraSchema().filter((t) => camadaDaTabela(t.name) === null)), [comMissoes]);

  const [estado, setEstado] = useState<EstadoCadernos>(() => {
    const e = lerCadernos(safeStorage());
    return { ...e, aberto: e.aberto ?? e.cadernos[0]?.id ?? null };
  });
  // Muda quando o caderno inteiro troca (abrir outro, importar): os editores remontam com o texto novo.
  const [geracao, setGeracao] = useState(0);
  const [execs, setExecs] = useState<Record<string, Execucao | undefined>>({});
  const [rodando, setRodando] = useState<string | null>(null);
  const [editandoTexto, setEditandoTexto] = useState<Set<string>>(new Set());
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmarApagar, setConfirmarApagar] = useState(false);

  const caderno = estado.cadernos.find((c) => c.id === estado.aberto) ?? null;
  const ref = useRef(estado);
  ref.current = estado;

  // Guardar no aparelho com uma pequena espera; na saída, na hora.
  const timer = useRef<number | null>(null);
  const guardarAgora = useCallback(() => {
    if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; }
    if (!guardarCadernos(safeStorage(), ref.current)) setAviso('Não deu para guardar no aparelho (sem espaço?). Exporte o caderno em .json para não perder.');
  }, []);
  useEffect(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(guardarAgora, ESPERA_GUARDAR_MS);
  }, [estado, guardarAgora]);
  useEffect(() => guardarAgora, [guardarAgora]);

  const trocarAberto = (cadernos: TCaderno[], aberto: string | null) => {
    setEstado({ cadernos, aberto });
    setExecs({});
    setEditandoTexto(new Set());
    setConfirmarApagar(false);
    setGeracao((g) => g + 1);
  };
  const mudarCaderno = (f: (c: TCaderno) => TCaderno) => {
    setEstado((e) => ({ ...e, cadernos: e.cadernos.map((c) => (c.id === e.aberto ? f(c) : c)) }));
  };

  const criarEmBranco = () => {
    const c = novoCaderno(novoId(estado.cadernos), 'Caderno sem título', new Date().toISOString());
    trocarAberto([...estado.cadernos, c], c.id);
    setAviso('Caderno novo criado.');
  };
  const abrirGuiado = (g: CadernoGuiado) => {
    const existente = estado.cadernos.find((c) => c.guiado === g.id);
    if (existente) { trocarAberto(estado.cadernos, existente.id); setAviso(`Caderno guiado "${g.titulo}" aberto.`); return; }
    const c = cadernoDoGuiado(g, novoId(estado.cadernos), new Date().toISOString());
    trocarAberto([...estado.cadernos, c], c.id);
    setAviso(`Caderno guiado "${g.titulo}" aberto. Execute as células na ordem ou use "Executar todas".`);
  };
  const apagarCaderno = () => {
    if (!caderno) return;
    const resto = estado.cadernos.filter((c) => c.id !== caderno.id);
    trocarAberto(resto, resto[0]?.id ?? null);
    setAviso(`Caderno "${caderno.titulo}" apagado deste aparelho.`);
  };

  const executar = useCallback(async (id: string): Promise<boolean> => {
    const c = ref.current.cadernos.find((x) => x.id === ref.current.aberto);
    const cel = c?.celulas.find((x) => x.id === id);
    if (!cel || cel.tipo !== 'codigo') return true;
    setRodando(id);
    try {
      const run = await (await motor()).getBrowserRunner(1);
      const t0 = performance.now();
      const result = await run(cel.codigo);
      setExecs((e) => ({ ...e, [id]: { resultado: { tipo: 'ok', result }, segundos: (performance.now() - t0) / 1000 } }));
      return true;
    } catch (e) {
      const mensagem = (e as Error).message;
      setExecs((x) => ({ ...x, [id]: { resultado: { tipo: 'erro', mensagem } } }));
      return mensagem !== MSG_CANCELADA;
    } finally {
      setRodando(null);
    }
  }, []);
  const executarTodas = async () => {
    if (!caderno) return;
    for (const c of caderno.celulas) {
      if (c.tipo !== 'codigo' || !c.codigo.trim()) continue;
      if (!(await executar(c.id))) break; // cancelada: para aqui
    }
    setAviso('Todas as células SQL foram executadas.');
  };
  const cancelar = async () => { (await motor()).cancelBrowserQueries(); };

  const exportar = (ext: 'json' | 'md') => {
    if (!caderno) return;
    const resultados = Object.fromEntries(Object.entries(execs).map(([k, v]) => [k, v?.resultado]));
    const ok = ext === 'json'
      ? baixarTexto(cadernoParaJson(caderno), nomeDoArquivo(caderno, 'json'), 'application/json;charset=utf-8')
      : baixarTexto(cadernoParaMarkdown(caderno, resultados), nomeDoArquivo(caderno, 'md'), 'text/markdown;charset=utf-8');
    setAviso(ok ? `Download do ${ext === 'json' ? '.json' : '.md'} iniciado.` : 'O download não foi permitido aqui.');
  };
  const importar = async (e: ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    if (arquivo.size > MAX_ARQUIVO) { setAviso('O arquivo passa de 1 MB: não parece um caderno.'); return; }
    const r = importarCaderno(await arquivo.text());
    if (!r.ok) { setAviso(r.erro); return; }
    const c = { ...r.caderno, id: novoId(estado.cadernos) };
    trocarAberto([...estado.cadernos, c], c.id);
    setAviso(`Caderno "${c.titulo}" importado${r.descartadas ? `; ${r.descartadas} ${r.descartadas === 1 ? 'célula malformada ficou' : 'células malformadas ficaram'} de fora` : ''}.`);
  };

  const editarTexto = (id: string, sim: boolean) => setEditandoTexto((s) => {
    const n = new Set(s);
    if (sim) n.add(id); else n.delete(id);
    return n;
  });
  const acrescentar = (tipo: TipoCelula) => {
    if (!caderno) return;
    const novo = novaCelula(caderno, tipo);
    const id = novo.celulas[novo.celulas.length - 1].id;
    mudarCaderno(() => novo);
    if (tipo === 'texto') editarTexto(id, true);
  };

  const guiados = (
    <div className="caderno-guiados">
      {CADERNOS_GUIADOS.map((g) => (
        <button key={g.id} type="button" onClick={() => abrirGuiado(g)}>📘 Abrir o guiado: {g.titulo}</button>
      ))}
    </div>
  );

  return (
    <div className="caderno">
      <p className="muted caderno-intro">Texto e consultas SQL no banco de treinamento (semente 1), só SELECT e WITH, como no Terminal. Os cadernos ficam só neste aparelho: exporte em .json para levar a outro.</p>

      <div className="caderno-barra" role="toolbar" aria-label="Cadernos">
        {estado.cadernos.length > 0 && (
          <label className="caderno-escolha">Caderno aberto{' '}
            <select value={estado.aberto ?? ''} onChange={(e) => trocarAberto(estado.cadernos, e.target.value)}>
              {estado.cadernos.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
            </select>
          </label>
        )}
        <button type="button" onClick={criarEmBranco}>＋ Novo caderno</button>
        <label className="button caderno-importar">⬆ Importar .json
          <input type="file" accept=".json,application/json" onChange={(e) => void importar(e)} />
        </label>
      </div>
      {guiados}

      {aviso && <p className="caderno-aviso" role="status">{aviso}</p>}

      {!caderno && <p className="muted">Nenhum caderno ainda. Comece pelo guiado ou crie um em branco.</p>}

      {caderno && (
        <>
          <div className="caderno-barra" role="toolbar" aria-label="Ações do caderno aberto">
            <button type="button" className="primary" onClick={() => void executarTodas()} disabled={rodando !== null}>▶▶ Executar todas</button>
            <button type="button" onClick={() => void cancelar()} disabled={rodando === null}>■ Cancelar</button>
            <button type="button" onClick={() => exportar('json')}>⬇ Exportar .json</button>
            <button type="button" onClick={() => exportar('md')}>⬇ Exportar .md</button>
            {confirmarApagar
              ? <button type="button" className="caderno-perigo" onClick={apagarCaderno}>Confirmar: apagar o caderno</button>
              : <button type="button" onClick={() => setConfirmarApagar(true)}>🗑 Apagar caderno</button>}
            {rodando && <span className="muted" role="status">executando…</span>}
          </div>

          <label className="caderno-titulo">Título{' '}
            <input type="text" value={caderno.titulo} maxLength={120} onChange={(e) => mudarCaderno((c) => ({ ...c, titulo: e.target.value }))} />
          </label>

          <ol className="caderno-celulas" key={`${caderno.id}-${geracao}`}>
            {caderno.celulas.map((c, i) => {
              const total = caderno.celulas.length;
              const nome = `célula ${i + 1}`;
              const mudar = (m: MudancaCelula) => mudarCaderno((cad) => editarCelula(cad, c.id, m));
              const editando = c.tipo === 'texto' && (editandoTexto.has(c.id) || !c.texto.trim());
              return (
                <li key={c.id} className={`caderno-celula caderno-celula-${c.tipo}`} data-celula={c.id}>
                  <div className="caderno-celula-acoes" role="toolbar" aria-label={`Ações da ${nome} (${rotuloTipo(c)})`}>
                    <span className="caderno-celula-tipo">[{i + 1}] {rotuloTipo(c)}</span>
                    {c.tipo === 'codigo'
                      ? <button type="button" className="primary" onClick={() => void executar(c.id)} disabled={rodando !== null}>▶ Executar (Ctrl+Enter)</button>
                      : <button type="button" onClick={() => editarTexto(c.id, !editando)} disabled={!c.texto.trim()}>{editando ? 'Ver o texto (Ctrl+Enter)' : '✎ Editar'}</button>}
                    <button type="button" aria-label={`Subir a ${nome}`} title="Subir" onClick={() => mudarCaderno((cad) => moverCelula(cad, c.id, -1))} disabled={i === 0}>↑</button>
                    <button type="button" aria-label={`Descer a ${nome}`} title="Descer" onClick={() => mudarCaderno((cad) => moverCelula(cad, c.id, 1))} disabled={i === total - 1}>↓</button>
                    <button type="button" aria-label={`Duplicar a ${nome}`} title="Duplicar" onClick={() => mudarCaderno((cad) => duplicarCelula(cad, c.id))}>⧉</button>
                    <button type="button" aria-label={`Apagar a ${nome}`} title="Apagar" onClick={() => mudarCaderno((cad) => apagarCelula(cad, c.id))}>🗑</button>
                  </div>
                  {c.tipo === 'texto'
                    ? <CelulaDeTexto c={c} editando={editando} setEditando={(v) => editarTexto(c.id, v)} mudar={mudar} />
                    : (
                      <>
                        <SqlEditor initial={c.codigo} onChange={(codigo) => mudar({ codigo })} onRun={() => void executar(c.id)} tabelas={tabelas} />
                        {rodando === c.id && <p className="muted" role="status">executando…</p>}
                        <Resultado id={`caderno-${caderno.id}-${c.id}`} c={c} exec={execs[c.id]} mudar={mudar} />
                      </>
                    )}
                </li>
              );
            })}
          </ol>

          <div className="caderno-barra" role="toolbar" aria-label="Acrescentar célula">
            <button type="button" onClick={() => acrescentar('texto')}>＋ Célula de texto</button>
            <button type="button" onClick={() => acrescentar('codigo')}>＋ Célula SQL</button>
          </div>
        </>
      )}
    </div>
  );
}

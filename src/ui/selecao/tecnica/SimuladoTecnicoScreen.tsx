import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gerarQuestao } from '../../../aptidao';
import { allCases, allExpressa } from '../../../content/index';
import { simuladosTecnicosRecentes } from '../../../selecao/historicoTecnico';
import { allSelecaoCases, selecaoCaseById, type Escolha } from '../../../selecao/cases';
import { cartaoTecnico, cartoesTecnicos } from '../../../selecao/entrevista';
import {
  DURACAO_TECNICO, autoavaliar, avisoDeTempo, entregaSql, entregarTecnico, fontesDoSimulado, iniciarTecnico, irParaItem,
  pausarTecnico, registrarSimuladoTecnico, responderEscolha, resultadoDoItem, retomarTecnico, rotuloDoTipo,
  tempoRestanteTecnico, textoDoTempo, ultimoSimuladoTecnico, verificarTempoTecnico,
  type EstadoTecnico, type ItemTecnico, type RespostaTecnica,
} from '../../../selecao/simuladoTecnico';
import { useProgress } from '../../../progress/useProgress';
import { formatClock, ordemDasOpcoes } from '../../logic';
import { MiniTables } from '../../MiniTable';
import { Cartao } from '../entrevista/Cartoes';
import { QuestaoView } from '../testes/QuestaoView';
import { RelatorioTecnicoView } from './RelatorioTecnico';
import { casoDoItem } from './itens';
import { apagarSimuladoTecnico, carregarSimuladoTecnico, salvarSimuladoTecnico } from './estadoSalvo';
import '../testes/testes.css';
import '../entrevista/entrevista.css';
import './tecnica.css';

// O editor e o DuckDB só carregam quando aparece um item de SQL (nunca no celular).
const InvestigationChallenge = lazy(() => import('../../InvestigationChallenge'));

const AVISO_FINAL = 60;
type Relogio = () => number;

/** Hora atual pelo relógio injetado, atualizada a cada `ms` enquanto `ativo` (e ao voltar para a aba). */
function useAgora(relogio: Relogio, ativo: boolean, ms = 250): number {
  const [agora, setAgora] = useState(relogio);
  useEffect(() => {
    if (!ativo) return;
    const tick = () => setAgora(relogio());
    tick();
    const id = window.setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [relogio, ativo, ms]);
  return agora;
}

/** Relógio visível + o tempo em texto; a região viva só fala nas marcas (a cada 5 min e no último minuto). */
function Relogio({ estado, relogio }: { estado: EstadoTecnico; relogio: Relogio }) {
  const resta = tempoRestanteTecnico(estado, useAgora(relogio, !estado.entregue && estado.pausadoEm === undefined));
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => { const marca = avisoDeTempo(resta); if (marca) setAviso(marca); }, [resta]);
  const pausado = estado.pausadoEm !== undefined;
  return (
    <div className="tec-relogio">
      <p className={resta <= AVISO_FINAL ? 'timer low sim-relogio' : 'timer sim-relogio'} role="timer" aria-label={`Tempo restante: ${textoDoTempo(resta)}`}>
        <span aria-hidden="true">⏱ {formatClock(resta)}</span>
      </p>
      <p className="muted tec-tempo-texto">{pausado ? `Pausado. ${textoDoTempo(resta)}.` : `${textoDoTempo(resta)}.`}</p>
      <p className="sr-only" role="status" aria-live="polite">{aviso ?? ''}</p>
    </div>
  );
}

/** Opções (texto) com a ordem embaralhada por item; tocar já responde (dá para trocar até entregar). */
function Opcoes({ id, opcoes, escolha, onEscolher }: { id: string; opcoes: string[]; escolha?: number; onEscolher: (i: number) => void }) {
  const ordem = useMemo(() => ordemDasOpcoes(id, opcoes), [id, opcoes]);
  return (
    <div className="options" role="radiogroup">
      {ordem.map((i) => (
        <button key={i} type="button" role="radio" aria-checked={escolha === i}
          className={escolha === i ? 'option selected' : 'option'} onClick={() => onEscolher(i)}>{opcoes[i]}</button>
      ))}
    </div>
  );
}

interface ItemProps {
  item: ItemTecnico; resposta: RespostaTecnica; n: number; total: number;
  onEscolha: (i: number, correto: boolean) => void; onCartao: (sabia: boolean) => void;
}

/** Itens de escolha e o cartão técnico (o de SQL fica sempre montado: ver ItemSql). */
function ItemView({ item, resposta, n, total, onEscolha, onCartao }: ItemProps) {
  if (item.tipo === 'escolha') {
    const c = casoDoItem(item);
    if (!c?.opcoes) return <p>Este caso não existe mais. Siga para o próximo item.</p>;
    return (
      <section className="choice">
        <h3>{c.titulo}</h3>
        {c.pergunta && <p className="question">{c.pergunta}</p>}
        <MiniTables tabelas={[c.tabela, c.tabela2]} />
        {c.consulta && <pre className="code">{c.consulta}</pre>}
        <p><strong>{c.tipo === 'prever-saida' ? 'O que essa consulta retorna?' : 'Qual é a resposta?'}</strong></p>
        <Opcoes id={c.id} opcoes={c.opcoes} escolha={resposta.escolha} onEscolher={(i) => onEscolha(i, i === c.resposta)} />
      </section>
    );
  }
  if (item.tipo === 'apt') {
    const q = gerarQuestao(item.categoria, item.seed, item.dificuldade);
    return <QuestaoView q={q} escolha={resposta.escolha ?? null} onEscolher={(i) => onEscolha(i, i === q.resposta)} />;
  }
  if (item.tipo === 'case') {
    const sc = selecaoCaseById(item.caseId);
    const etapa = sc?.etapas[item.etapa] as (Escolha & { tipo: string }) | undefined;
    if (!sc || !etapa || !('opcoes' in etapa)) return <p>Este case não existe mais. Siga para o próximo item.</p>;
    return (
      <section className="choice">
        <h3>{sc.empresa}: {sc.titulo}</h3>
        <p>{sc.contexto}</p>
        <p className="question"><strong>{etapa.pergunta}</strong></p>
        <Opcoes id={etapa.pergunta} opcoes={etapa.opcoes} escolha={resposta.escolha} onEscolher={(i) => onEscolha(i, i === etapa.resposta)} />
      </section>
    );
  }
  if (item.tipo === 'tec') {
    const c = cartaoTecnico(item.cartaoId);
    if (!c) return <p>Este cartão não existe mais. Siga para o próximo item.</p>;
    return (
      <div className="entrevista">
        {resposta.tentativas > 0 && <p className="muted" role="status">Você marcou: {resposta.correto ? 'Eu sabia' : 'Não sabia'}. Pode responder de novo.</p>}
        <Cartao key={resposta.tentativas} c={c} idioma="pt" n={n} total={total} novo={false} onMarcar={(sabia) => onCartao(sabia)} />
      </div>
    );
  }
  return null;
}

/** Item de SQL: enunciado e o editor na base B. Fica montado (escondido) ao trocar de item, para não perder a consulta. */
function ItemSql({ item, resposta, visivel, light, onEntrega }: {
  item: Extract<ItemTecnico, { tipo: 'sql' }>; resposta: RespostaTecnica; visivel: boolean; light: boolean; onEntrega: (ok: boolean) => void;
}) {
  const c = casoDoItem(item);
  return (
    <section hidden={!visivel} className="tec-sql">
      {!c ? <p>Este caso não existe mais. Siga para o próximo item.</p> : (<>
        <h3>{c.titulo}</h3>
        <p className="question">{c.pergunta}</p>
        {resposta.correto && <p className="verdict right" role="status">✅ Certo. Siga para o próximo item.</p>}
        {light ? <p className="muted">📌 Este item pede o computador.</p> : (
          <Suspense fallback={<p className="muted">Carregando o editor…</p>}>
            <InvestigationChallenge c={c} semente={2} onResult={(ok) => onEntrega(ok)} />
          </Suspense>
        )}
      </>)}
    </section>
  );
}

function ConfirmarEntrega({ respondidos, total, onEntregar, onCancelar }: {
  respondidos: number; total: number; onEntregar: () => void; onCancelar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    const antes = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (d && !d.open && typeof d.showModal === 'function') d.showModal();
    return () => { if (d?.open) d.close(); antes?.focus(); };
  }, []);
  const semResposta = total - respondidos;
  return (
    <dialog ref={ref} className="sim-confirmar" aria-labelledby="tec-confirmar-titulo" onCancel={(e) => { e.preventDefault(); onCancelar(); }}>
      <h3 id="tec-confirmar-titulo">Entregar o simulado?</h3>
      <p>Você respondeu {respondidos} de {total}.{semResposta > 0 ? ` ${semResposta} sem resposta ficam como não respondidos.` : ''}</p>
      <button type="button" autoFocus onClick={onCancelar}>Continuar respondendo</button>
      <button type="button" className="primary" onClick={onEntregar}>Entregar agora</button>
    </dialog>
  );
}

const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/**
 * Simulado de entrevista técnica (#/selecao/entrevista-tecnica): 30 min, 2 SQL, 1 conceito de estatística e 1 case
 * curto. `relogio` é injetável (padrão Date.now); o estado vai para o sessionStorage a cada mudança.
 */
export default function SimuladoTecnicoScreen({ light = false, relogio = Date.now }: { light?: boolean; relogio?: Relogio }) {
  const { progress, update } = useProgress();
  const [estado, setEstado] = useState<EstadoTecnico | null>(() => carregarSimuladoTecnico());
  const [confirmando, setConfirmando] = useState(false);

  const mudar = useCallback((f: (e: EstadoTecnico) => EstadoTecnico) => {
    setEstado((e) => {
      if (!e) return e;
      const n = f(e);
      if (n !== e) salvarSimuladoTecnico(n);
      return n;
    });
  }, []);

  const correndo = !!estado && !estado.entregue && estado.pausadoEm === undefined;
  useEffect(() => {
    if (!correndo) return;
    const tick = () => { const t = relogio(); mudar((e) => verificarTempoTecnico(e, t)); };
    tick();
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [correndo, mudar, relogio]);

  // Entregue: grava histórico, eventos e revisões uma vez só.
  useEffect(() => {
    if (!estado?.entregue || estado.registrado) return;
    const e = estado;
    update((p) => registrarSimuladoTecnico(p, e, new Date(e.fim ?? relogio())));
    mudar((x) => ({ ...x, registrado: true }));
    setConfirmando(false);
  }, [estado, update, mudar, relogio]);

  const atual = estado?.atual;
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    window.scrollTo(0, 0);
  }, [atual]);

  const comecar = () => {
    const t = relogio();
    const fontes = fontesDoSimulado(progress, allCases(), allExpressa(), cartoesTecnicos(), allSelecaoCases(), light);
    const e = iniciarTecnico(t % 1_000_000_007, fontes, ultimoSimuladoTecnico(progress), t, light);
    salvarSimuladoTecnico(e);
    setEstado(e);
  };
  const descartar = () => { apagarSimuladoTecnico(); setEstado(null); };

  if (estado?.entregue) return <RelatorioTecnicoView estado={estado} onNovo={descartar} />;

  if (!estado) {
    const historico = simuladosTecnicosRecentes(progress.simuladosTecnicos).slice(0, 5);
    return (
      <section className="apt-painel tec-intro">
        <p><a href="#/selecao">← Centro de Seleção</a></p>
        <h2>Simulado de entrevista técnica</h2>
        <p className="muted">Opcional, como o simulado da Sala de Testes: o cronômetro só existe aqui.</p>
        <ul>
          <li>{light ? '2 questões de SQL em formato de escolha (prever a saída ou lógica), já que o celular não roda o banco'
            : '2 questões de SQL: casos que você já resolveu, agora na base B, ou casos da trilha expressa'}.</li>
          <li>1 conceito de estatística (cartão técnico ou questão de escolha) e 1 case curto da Sala de Cases.</li>
          <li>{DURACAO_TECNICO / 60} minutos. Quando o tempo acaba, o simulado é entregue do jeito que estiver: o que ficou sem resposta conta como não respondido, não como erro.</li>
          <li>Você pode pausar (o relógio para e o relatório avisa que houve pausa), pular e voltar.</li>
          <li>No fim, um relatório com o que você acertou, o tempo por item e o que revisar. O que você errar entra na sua Revisão.</li>
        </ul>
        <button type="button" className="primary" onClick={comecar}>Começar o simulado</button>
        {historico.length > 0 && (<>
          <h3>Seus últimos simulados</h3>
          <ul className="tec-historico">
            {historico.map((h) => {
              const certos = h.itens.filter((i) => i.resultado === 'certo').length;
              return <li key={h.id}>{fmtData(h.fim)}: {certos} de {h.itens.length} certos{h.motivo === 'tempo' ? ' · tempo esgotado' : ''}{h.pausas > 0 ? ' · com pausa' : ''}</li>;
            })}
          </ul>
        </>)}
      </section>
    );
  }

  const pausado = estado.pausadoEm !== undefined;
  const respondidos = estado.respostas.filter((r) => r.tentativas > 0).length;
  const item = estado.itens[estado.atual];

  return (
    <section className="simulado tec-simulado">
      <header className="sim-topo">
        <Relogio estado={estado} relogio={relogio} />
        <p className="sim-contagem">Item {estado.atual + 1} de {estado.itens.length} · {rotuloDoTipo(item)} · {respondidos} respondidos</p>
        <nav className="sim-numeros" aria-label="Itens">
          {estado.itens.map((it, i) => {
            const st = resultadoDoItem(estado.respostas[i]) === 'sem-resposta' ? 'pendente' : 'respondida';
            return (
              <button key={i} type="button" className={`sim-num ${st}${i === estado.atual ? ' atual' : ''}`} disabled={pausado}
                aria-current={i === estado.atual ? 'step' : undefined} aria-label={`Item ${i + 1}, ${rotuloDoTipo(it)}, ${st === 'pendente' ? 'sem resposta' : 'respondido'}`}
                onClick={() => mudar((e) => irParaItem(e, i, relogio()))}>{i + 1}</button>
            );
          })}
        </nav>
      </header>

      {pausado && (
        <div className="tec-pausa" role="status">
          <h3>Simulado pausado</h3>
          <p>O relógio está parado e o item fica escondido. O relatório vai dizer que houve pausa.</p>
          <button type="button" className="primary" onClick={() => mudar((e) => retomarTecnico(e, relogio()))}>Retomar</button>
        </div>
      )}

      {estado.itens.map((it, i) => it.tipo === 'sql' && (
        <ItemSql key={i} item={it} resposta={estado.respostas[i]} visivel={!pausado && i === estado.atual} light={light}
          onEntrega={(ok) => mudar((e) => (e.atual === i ? entregaSql(e, ok, relogio()) : e))} />
      ))}
      {!pausado && item.tipo !== 'sql' && (
        <ItemView key={estado.atual} item={item} resposta={estado.respostas[estado.atual]} n={estado.atual + 1} total={estado.itens.length}
          onEscolha={(i, ok) => mudar((e) => responderEscolha(e, i, ok, relogio()))}
          onCartao={(sabia) => mudar((e) => autoavaliar(e, sabia, relogio()))} />
      )}

      <div className="actions sim-acoes">
        <button type="button" disabled={pausado || estado.atual === 0} onClick={() => mudar((e) => irParaItem(e, e.atual - 1, relogio()))}>← Anterior</button>
        <button type="button" disabled={pausado || estado.atual === estado.itens.length - 1} onClick={() => mudar((e) => irParaItem(e, e.atual + 1, relogio()))}>Próximo →</button>
        {!pausado && <button type="button" onClick={() => mudar((e) => pausarTecnico(e, relogio()))}>⏸ Pausar</button>}
        <button type="button" className="primary" onClick={() => setConfirmando(true)}>Entregar</button>
      </div>
      {confirmando && (
        <ConfirmarEntrega respondidos={respondidos} total={estado.itens.length}
          onEntregar={() => mudar((e) => entregarTecnico(e, relogio()))} onCancelar={() => setConfirmando(false)} />
      )}
    </section>
  );
}

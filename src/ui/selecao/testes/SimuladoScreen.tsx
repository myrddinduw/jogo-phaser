import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CONFIG_SIMULADO, entregar, iniciarSimulado, irPara, pular, questaoDoItem, registrarSimulado, responder,
  tempoRestante, verificarTempo, voltar, type EstadoSimulado, type TipoSimulado,
} from '../../../aptidao/simulado';
import { CATEGORIAS } from '../../../aptidao/categorias';
import { useProgress } from '../../../progress/useProgress';
import { formatClock } from '../../logic';
import { QuestaoView } from './QuestaoView';
import { Resultado } from './Resultado';
import { apagarSimulado, carregarSimulado, salvarSimulado } from './estadoSalvo';
import './testes.css';

const AVISO_FINAL = 60;

/** Hora atual, atualizada a cada `ms` enquanto `ativo` (e ao voltar para a aba). Só re-renderiza quem usa. */
function useAgora(ativo: boolean, ms = 250): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ativo) return;
    const tick = () => setAgora(Date.now());
    tick();
    const id = window.setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [ativo, ms]);
  return agora;
}

/** O relógio do topo: o único pedaço da tela que muda 4 vezes por segundo. */
function Relogio({ estado }: { estado: EstadoSimulado }) {
  const resta = tempoRestante(estado, useAgora(!estado.entregue));
  return (
    <p className={resta <= AVISO_FINAL ? 'timer low sim-relogio' : 'timer sim-relogio'} role="timer"
      aria-label={`Tempo restante: ${formatClock(resta)}`}>⏱ {formatClock(resta)}</p>
  );
}

/** Aviso do último minuto (verifica a cada segundo). */
function AvisoFinal({ estado }: { estado: EstadoSimulado }) {
  const resta = tempoRestante(estado, useAgora(!estado.entregue, 1000));
  if (resta > AVISO_FINAL || resta <= 0) return null;
  return <p className="sim-aviso" role="alert">Falta menos de 1 minuto. Questões em branco contam como erro.</p>;
}

/**
 * Confirmação de entrega num <dialog> modal nativo: prende o foco, começa em "Continuar respondendo" (a opção segura),
 * Esc cancela e, ao fechar, o foco volta ao botão que abriu.
 */
function ConfirmarEntrega({ respondidas, total, onEntregar, onCancelar }: {
  respondidas: number; total: number; onEntregar: () => void; onCancelar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    const antes = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (d && !d.open && typeof d.showModal === 'function') d.showModal();
    return () => {
      if (d?.open) d.close();
      antes?.focus();
    };
  }, []);
  const emBranco = total - respondidas;
  return (
    <dialog ref={ref} className="sim-confirmar" aria-labelledby="sim-confirmar-titulo"
      onCancel={(e) => { e.preventDefault(); onCancelar(); }}>
      <h3 id="sim-confirmar-titulo">Entregar o simulado?</h3>
      <p>Você respondeu {respondidas} de {total}.{emBranco > 0 ? ` ${emBranco} em branco contam como erro.` : ''}</p>
      <button type="button" autoFocus onClick={onCancelar}>Continuar respondendo</button>
      <button type="button" className="primary" onClick={onEntregar}>Entregar agora</button>
    </dialog>
  );
}

/** Simulado cronometrado (#/selecao/simulado/10 ou /20). O estado vai para o sessionStorage a cada mudança. */
export default function SimuladoScreen({ tipo, light = false }: { tipo: TipoSimulado; light?: boolean }) {
  const { update } = useProgress();
  const [estado, setEstado] = useState<EstadoSimulado | null>(() => carregarSimulado());
  const [confirmando, setConfirmando] = useState(false);

  const mudar = useCallback((f: (e: EstadoSimulado) => EstadoSimulado) => {
    setEstado((e) => {
      if (!e) return e;
      const n = f(e);
      if (n !== e) salvarSimulado(n);
      return n;
    });
  }, []);

  const emAndamento = !!estado && !estado.entregue;

  // Ao zerar o tempo, entrega sozinho. Sem mudança, verificarTempo devolve o mesmo estado e a tela não re-renderiza
  // (o relógio visível é o componente Relogio).
  useEffect(() => {
    if (!emAndamento) return;
    const tick = () => { const t = Date.now(); mudar((e) => verificarTempo(e, t)); };
    tick();
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [emAndamento, mudar]);

  // Entregue: grava eventos e revisões uma vez só.
  useEffect(() => {
    if (!estado?.entregue || estado.registrado) return;
    const e = estado;
    update((p) => registrarSimulado(p, e, new Date(e.fim ?? Date.now())));
    mudar((x) => ({ ...x, registrado: true }));
    setConfirmando(false);
  }, [estado, update, mudar]);

  // Questão nova: volta ao topo (no celular a questão anterior pode ter rolado a tela).
  const atual = estado?.atual;
  const primeira = useRef(true);
  const numeros = useRef<HTMLElement>(null);
  useEffect(() => {
    // No celular a barra de números rola de lado: mantém a questão atual à vista.
    const nav = numeros.current, b = nav?.querySelector<HTMLElement>('.atual');
    if (nav && b && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = b.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2;
    if (primeira.current) { primeira.current = false; return; }
    window.scrollTo(0, 0);
  }, [atual]);

  const comecar = () => {
    const t = Date.now();
    const e = iniciarSimulado(tipo, t % 1_000_000_007, t);
    salvarSimulado(e);
    setEstado(e);
  };
  const descartar = () => { apagarSimulado(); setEstado(null); };

  const { questoes, duracao } = CONFIG_SIMULADO[tipo];

  if (estado && !estado.entregue && estado.tipo !== tipo) {
    return (
      <section className="apt-painel">
        <h2>Simulado em andamento</h2>
        <p>Você tem um simulado de {estado.tipo} min em andamento, com {formatClock(tempoRestante(estado, Date.now()))} sobrando.</p>
        <a className="button primary" href={`#/selecao/simulado/${estado.tipo}`}>Continuar o de {estado.tipo} min</a>
        <button type="button" className="danger" onClick={descartar}>Descartar e começar o de {tipo} min</button>
      </section>
    );
  }

  if (estado?.entregue && estado.tipo === tipo) {
    return <Resultado estado={estado} onNovo={descartar} />;
  }

  if (!estado || estado.entregue) {
    return (
      <section className="apt-painel">
        <p><a href="#/selecao/testes">← Sala de Testes</a></p>
        <h2>Simulado de {tipo} min</h2>
        <ul>
          <li>{questoes} questões das {CATEGORIAS.length} categorias, da mais fácil para a mais difícil.</li>
          <li>{duracao / 60} minutos no total. Quando o tempo acabar, o simulado é entregue do jeito que estiver.</li>
          <li>Você pode pular e voltar; questão em branco conta como erro na nota.</li>
          <li>{light ? 'Tocar' : 'Escolher'} uma opção já responde e passa para a próxima; dá para voltar e trocar.</li>
        </ul>
        <button type="button" className="primary" onClick={comecar}>Começar agora</button>
      </section>
    );
  }

  const q = questaoDoItem(estado.itens[estado.atual]);
  const respondidas = estado.respostas.filter((r) => r !== null).length;

  return (
    <section className="simulado">
      <header className="sim-topo">
        <Relogio estado={estado} />
        <p className="sim-contagem">Questão {estado.atual + 1} de {estado.itens.length} · {respondidas} respondidas</p>
        <nav className="sim-numeros" aria-label="Questões" ref={numeros}>
          {estado.itens.map((_, i) => {
            const st = estado.respostas[i] !== null ? 'respondida' : estado.pulos[i] ? 'pulada' : 'pendente';
            return (
              <button key={i} type="button" className={`sim-num ${st}${i === estado.atual ? ' atual' : ''}`}
                aria-current={i === estado.atual ? 'step' : undefined}
                aria-label={`Questão ${i + 1}, ${st}`} onClick={() => mudar((e) => irPara(e, i, Date.now()))}>{i + 1}</button>
            );
          })}
        </nav>
      </header>
      <AvisoFinal estado={estado} />
      <QuestaoView key={estado.atual} q={q} escolha={estado.respostas[estado.atual]}
        onEscolher={(i) => mudar((e) => responder(e, i, Date.now()))} />
      <div className="actions sim-acoes">
        <button type="button" onClick={() => mudar((e) => voltar(e, Date.now()))} disabled={estado.atual === 0}>← Voltar</button>
        <button type="button" onClick={() => mudar((e) => pular(e, Date.now()))}>Pular →</button>
        <button type="button" className="primary" onClick={() => setConfirmando(true)}>Entregar</button>
      </div>
      {confirmando && (
        <ConfirmarEntrega respondidas={respondidas} total={estado.itens.length}
          onEntregar={() => mudar((e) => entregar(e, Date.now()))} onCancelar={() => setConfirmando(false)} />
      )}
    </section>
  );
}

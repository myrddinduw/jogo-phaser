import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CONFIG_SIMULADO, entregar, iniciarSimulado, irPara, pular, questaoDoItem, registrarSimulado, responder,
  tempoRestante, verificarTempo, voltar, type EstadoSimulado, type TipoSimulado,
} from '../../../aptidao/simulado';
import { useProgress } from '../../../progress/useProgress';
import { formatClock } from '../../logic';
import { QuestaoView } from './QuestaoView';
import { Resultado } from './Resultado';
import { apagarSimulado, carregarSimulado, salvarSimulado } from './estadoSalvo';
import './testes.css';

const AVISO_FINAL = 60;

/** Simulado cronometrado (#/selecao/simulado/10 ou /20). O estado vai para o sessionStorage a cada mudança. */
export default function SimuladoScreen({ tipo }: { tipo: TipoSimulado }) {
  const { update } = useProgress();
  const [estado, setEstado] = useState<EstadoSimulado | null>(() => carregarSimulado());
  const [agora, setAgora] = useState(() => Date.now());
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

  // Relógio: o tempo que sobra sai de `inicio` e de agora; ao zerar, entrega sozinho.
  useEffect(() => {
    if (!emAndamento) return;
    const tick = () => { const t = Date.now(); setAgora(t); mudar((e) => verificarTempo(e, t)); };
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
    setAgora(t);
    setEstado(e);
  };
  const descartar = () => { apagarSimulado(); setEstado(null); };

  const { questoes, duracao } = CONFIG_SIMULADO[tipo];

  if (estado && !estado.entregue && estado.tipo !== tipo) {
    return (
      <section className="apt-painel">
        <h2>Simulado em andamento</h2>
        <p>Você tem um simulado de {estado.tipo} min em andamento, com {formatClock(tempoRestante(estado, agora))} sobrando.</p>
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
          <li>{questoes} questões das 7 categorias, da mais fácil para a mais difícil.</li>
          <li>{duracao / 60} minutos no total. Quando o tempo acabar, o simulado é entregue do jeito que estiver.</li>
          <li>Você pode pular e voltar; questão em branco conta como erro na nota.</li>
          <li>Tocar numa opção já responde e passa para a próxima; dá para voltar e trocar.</li>
        </ul>
        <button type="button" className="primary" onClick={comecar}>Começar agora</button>
      </section>
    );
  }

  const resta = tempoRestante(estado, agora);
  const q = questaoDoItem(estado.itens[estado.atual]);
  const respondidas = estado.respostas.filter((r) => r !== null).length;
  const emBranco = estado.itens.length - respondidas;

  return (
    <section className="simulado">
      <header className="sim-topo">
        <p className={resta <= AVISO_FINAL ? 'timer low sim-relogio' : 'timer sim-relogio'} role="timer"
          aria-label={`Tempo restante: ${formatClock(resta)}`}>⏱ {formatClock(resta)}</p>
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
      {resta <= AVISO_FINAL && resta > 0 && (
        <p className="sim-aviso" role="alert">Falta menos de 1 minuto. Questões em branco contam como erro.</p>
      )}
      <QuestaoView key={estado.atual} q={q} escolha={estado.respostas[estado.atual]}
        onEscolher={(i) => mudar((e) => responder(e, i, Date.now()))} />
      <div className="actions sim-acoes">
        <button type="button" onClick={() => mudar((e) => voltar(e, Date.now()))} disabled={estado.atual === 0}>← Voltar</button>
        <button type="button" onClick={() => mudar((e) => pular(e, Date.now()))}>Pular →</button>
        <button type="button" className="primary" onClick={() => setConfirmando(true)}>Entregar</button>
      </div>
      {confirmando && (
        <div className="sim-confirmar" role="dialog" aria-modal="true" aria-labelledby="sim-confirmar-titulo">
          <div className="caixa">
            <h3 id="sim-confirmar-titulo">Entregar o simulado?</h3>
            <p>Você respondeu {respondidas} de {estado.itens.length}.{emBranco > 0 ? ` ${emBranco} em branco contam como erro.` : ''}</p>
            <button type="button" className="primary" onClick={() => mudar((e) => entregar(e, Date.now()))}>Entregar agora</button>
            <button type="button" onClick={() => setConfirmando(false)}>Continuar respondendo</button>
          </div>
        </div>
      )}
    </section>
  );
}

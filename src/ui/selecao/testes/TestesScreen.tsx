import { useEffect, useState } from 'react';
import { CATEGORIAS, ROTULOS, gerarQuestao } from '../../../aptidao';
import type { CategoriaAptidao, Dificuldade, Questao } from '../../../aptidao/types';
import {
  MIN_RESPOSTAS_PONTO_FRACO, acertoRecente, ajustarTreino, eventoDaResposta, novaSemente, pontoFraco, tempoRestante,
  treinoInicial, type EstadoTreino,
} from '../../../aptidao/simulado';
import { localDay, recordEvent, type Confianca, type Progress } from '../../../progress/model';
import { progressoTreinoSessao } from '../../../aptidao/treinoSessao';
import { useProgress } from '../../../progress/useProgress';
import { Confidence } from '../../Confidence';
import { formatClock } from '../../logic';
import { QuestaoView } from './QuestaoView';
import { apagarSimulado, carregarSimulado } from './estadoSalvo';
import './testes.css';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/**
 * Sala de Testes (#/selecao/testes) e, com `categoria`, o treino livre (#/selecao/treino/<categoria>). Com `sessao`
 * (aberto pela Sessão de hoje), o treino termina quando o item da Trilha fica feito e volta à Sessão; com `umaQuestao`
 * (item do modo Seleção), termina na 1ª questão.
 */
export default function TestesScreen({ categoria, sessao, umaQuestao }: { categoria?: CategoriaAptidao; sessao?: boolean; umaQuestao?: boolean }) {
  return categoria ? <Treino key={categoria} categoria={categoria} sessao={!!sessao} meta={umaQuestao ? 1 : undefined} /> : <Sala />;
}

function Sala() {
  const { progress } = useProgress();
  const hoje = localDay(new Date());
  const acerto = acertoRecente(progress, hoje);
  const fraco = pontoFraco(progress, hoje);
  const salvo = carregarSimulado();
  const andamento = salvo && !salvo.entregue && tempoRestante(salvo, Date.now()) > 0 ? salvo : null;
  // Um resultado antigo não deve aparecer no lugar de um simulado novo.
  const novoSimulado = () => { if (carregarSimulado()?.entregue) apagarSimulado(); };

  return (
    <section className="apt-sala">
      <h2>Sala de Testes</h2>
      <p className="muted">Raciocínio cronometrado, como nos testes das seleções de estágio: sequências, matrizes,
        porcentagem, tabelas e gráficos, lógica, dedução, velocidade e métricas de modelo
        (matriz de confusão, precisão, recall).</p>

      {andamento && (
        <p className="apt-andamento">
          Você tem um simulado de {andamento.tipo} min em andamento.{' '}
          <a className="button primary" href={`#/selecao/simulado/${andamento.tipo}`}>Continuar</a>
        </p>
      )}

      <h3>Simulados</h3>
      <div className="apt-botoes">
        <a className="button primary" href="#/selecao/simulado/10" onClick={novoSimulado}>Simulado de 10 min (12 questões)</a>
        <a className="button primary" href="#/selecao/simulado/20" onClick={novoSimulado}>Simulado de 20 min (25 questões)</a>
      </div>

      <h3>Treinar meu ponto fraco</h3>
      {fraco ? (
        <p>
          <a className="button" href={`#/selecao/treino/${fraco}`}>Treinar meu ponto fraco: {ROTULOS[fraco]}</a>
          <span className="muted apt-fraco-taxa">{pct(acerto[fraco].taxa!)} de acerto nos últimos 7 dias</span>
        </p>
      ) : (
        <p className="muted">Para achar o seu ponto fraco, responda pelo menos {MIN_RESPOSTAS_PONTO_FRACO} questões de
          uma categoria nos últimos 7 dias (num simulado ou no treino livre).</p>
      )}

      <h3>Treino livre por categoria</h3>
      <ul className="apt-categorias">
        {CATEGORIAS.map((c) => {
          const a = acerto[c];
          return (
            <li key={c}>
              <a href={`#/selecao/treino/${c}`}>
                <span className="nome">{ROTULOS[c]}</span>
                <span className="bar" aria-hidden="true"><span style={{ width: a.taxa === null ? 0 : pct(a.taxa) }} /></span>
                <span className="muted">{a.taxa === null ? 'sem respostas na semana' : `${a.acertos}/${a.respostas} (${pct(a.taxa)})`}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="muted">Acerto dos últimos 7 dias. No treino, a dificuldade sobe depois de 2 acertos seguidos e desce
        depois de 2 erros.</p>
    </section>
  );
}

const ROTULO_NIVEL: Record<Dificuldade, string> = { 1: 'fácil', 2: 'médio', 3: 'difícil' };

function novaQuestao(p: Progress, c: CategoriaAptidao, base: string, d: Dificuldade): Questao {
  return gerarQuestao(c, novaSemente(p, c, base, d), d);
}

/** Treino livre: uma questão por vez, explicação logo depois de responder, cronômetro só informativo. */
function Treino({ categoria, sessao, meta }: { categoria: CategoriaAptidao; sessao: boolean; meta?: number }) {
  const { progress, update } = useProgress();
  const [base] = useState(() => String(Date.now()));
  const [n, setN] = useState(0);
  const [treino, setTreino] = useState<EstadoTreino>(() => treinoInicial());
  const [q, setQ] = useState(() => novaQuestao(progress, categoria, `${base}|0`, 1));
  const [sel, setSel] = useState<number | null>(null);
  const [conf, setConf] = useState<Confianca | undefined>(undefined);
  const [respondida, setRespondida] = useState<{ correto: boolean; aviso: string | null; segundos: number } | null>(null);
  const [inicio, setInicio] = useState(() => Date.now());
  const [agora, setAgora] = useState(() => Date.now());
  const [placar, setPlacar] = useState({ acertos: 0, total: 0 });

  useEffect(() => {
    if (respondida) return;
    const id = window.setInterval(() => setAgora(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [respondida]);

  const confirmar = () => {
    if (sel === null || respondida) return;
    const t = Date.now();
    const segundos = (t - inicio) / 1000;
    const correto = sel === q.resposta;
    update((p) => recordEvent(p, eventoDaResposta(q, sel, segundos, new Date(t), conf)));
    const novo = ajustarTreino(treino, correto);
    const aviso = novo.dificuldade > treino.dificuldade ? `Dois acertos seguidos: a próxima é de nível ${ROTULO_NIVEL[novo.dificuldade]}.`
      : novo.dificuldade < treino.dificuldade ? `Dois erros seguidos: a próxima volta para o nível ${ROTULO_NIVEL[novo.dificuldade]}.` : null;
    setTreino(novo);
    setPlacar((x) => ({ acertos: x.acertos + (correto ? 1 : 0), total: x.total + 1 }));
    setRespondida({ correto, aviso, segundos });
  };

  const proxima = () => {
    const k = n + 1;
    setN(k);
    setQ(novaQuestao(progress, categoria, `${base}|${k}`, treino.dificuldade));
    setSel(null); setConf(undefined); setRespondida(null);
    const t = Date.now();
    setInicio(t); setAgora(t);
    window.scrollTo(0, 0);
  };

  const daSessao = sessao ? progressoTreinoSessao(progress, categoria, localDay(new Date()), meta) : null;

  const decorrido = Math.max(0, Math.floor(((respondida ? inicio + respondida.segundos * 1000 : agora) - inicio) / 1000));

  return (
    <section className="apt-treino">
      <p>{sessao ? <a href="#/">← Sessão de hoje</a> : <a href="#/selecao/testes">← Sala de Testes</a>}</p>
      <h2>Treino: {ROTULOS[categoria]}</h2>
      <p className="muted">
        {daSessao && <>Sessão de hoje: {daSessao.feitas} de {daSessao.meta} · </>}
        Nível {ROTULO_NIVEL[q.dificuldade]} · {placar.total ? `${placar.acertos} de ${placar.total} ${daSessao ? 'certas' : 'nesta sessão'} · ` : ''}
        <span className="timer-info" aria-label={`Tempo nesta questão: ${formatClock(decorrido)}`}>⏱ {formatClock(decorrido)}</span>
      </p>
      <QuestaoView key={q.id} q={q} escolha={sel} revelar={!!respondida}
        onEscolher={(i) => { if (!respondida) setSel(i); }} />
      {!respondida && (
        <>
          {sel !== null && <Confidence value={conf} onChange={setConf} />}
          <button type="button" className="primary" onClick={confirmar} disabled={sel === null}>Confirmar resposta</button>
        </>
      )}
      {respondida && (
        <div className={respondida.correto ? 'verdict right' : 'verdict wrong'} role="status">
          <h3>{respondida.correto ? 'Certo!' : `Não é essa. A certa é a ${String.fromCharCode(65 + q.resposta)}.`}</h3>
          <p>{q.explicacao}</p>
          {respondida.aviso && <p><strong>{respondida.aviso}</strong></p>}
          {daSessao?.fim ? (
            <p className="apt-fim-sessao">
              <strong>{daSessao.meta} de {daSessao.meta} ✓</strong>{' '}
              <a className="button primary" href="#/">Voltar à Sessão de hoje</a>
            </p>
          ) : <button type="button" className="primary" onClick={proxima}>Próxima questão</button>}
        </div>
      )}
    </section>
  );
}

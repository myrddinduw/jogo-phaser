import { useEffect, useMemo, useRef, useState } from 'react';
import { allCases, allMissoes, allRevisaoCodigo } from '../../content/index';
import { ehIdDeRevisaoCodigo } from '../../content/revisaoCodigo';
import { ROTULO_AMBIENTE } from '../../content/schema';
import { missoesAbertas } from '../../progress/carreira';
import { DISTRICTS } from '../../map/districts';
import { localDay } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { CaseScreen } from '../../ui/CaseScreen';
import { Stars } from '../../ui/Stars';
import type { PropsConteudoJanela } from '../janelas/tipos';
import {
  buscarEmails, contagens, emailsDoCorreio, filtrarPasta, leituraDoCaso, type Email, type Pasta,
} from './caixa';
import { chamadosDoCorreio, type Chamado } from './chamados';
import { emailsDaRevisaoCodigo, type EmailDeRevisao } from './revisaoDeCodigo';
import './correio.css';

const nomeDoAndar = (n: number) => DISTRICTS.find((d) => d.numero === n)?.nome ?? `Andar ${n}`;
const iniciais = (s: string) => s.slice(0, 2).toUpperCase();
const mesmaPasta = (a: Pasta, b: Pasta) => a.tipo === b.tipo && (a.tipo !== 'andar' || (b.tipo === 'andar' && a.andar === b.andar));
const ROTULO_PASTA: Record<Exclude<Pasta['tipo'], 'andar'>, string> = {
  entrada: 'Caixa de entrada', resolvidos: 'Resolvidos', revisar: 'Para revisar hoje', chamados: 'Chamados do Portal',
  'revisao-codigo': 'Revisão de código',
};
const nomeDaPasta = (p: Pasta) => (p.tipo === 'andar' ? `${p.andar} · ${nomeDoAndar(p.andar)}` : ROTULO_PASTA[p.tipo]);

/**
 * Correio interno: pastas | lista | leitura. O caso é resolvido aqui mesmo, com a CaseScreen inteira no painel de
 * leitura; os links dela ("Próximo caso →") viram pedidos de janela pela ponte de rotas da casca. Com as missões
 * abertas, a pasta "Chamados do Portal" lista as missões como chamados da área que pediu; o chamado só se lê aqui e
 * leva ao Pipeline, onde a missão é jogada. A pasta "Revisão de código" traz os pedidos de colegas (r-NN), jogados
 * aqui mesmo como os casos; `#/revisao-codigo` abre o Correio nela e `#/caso/r-NN` abre o pedido.
 */
export function Correio({ params, abrir }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const cases = allCases();
  const hoje = localDay(new Date());
  const emails = useMemo(() => emailsDoCorreio(progress, cases, hoje), [progress, cases, hoje]);
  const conta = useMemo(() => contagens(emails), [emails]);
  const abertas = missoesAbertas(progress, cases);
  const chamados = useMemo(() => chamadosDoCorreio(progress, allMissoes(), abertas), [progress, abertas]);
  const revisoes = useMemo(() => emailsDaRevisaoCodigo(progress, allRevisaoCodigo()), [progress]);
  const ehRevisao = !!params.caso && ehIdDeRevisaoCodigo(params.caso);
  const [pasta, setPasta] = useState<Pasta>(
    params.missao ? { tipo: 'chamados' } : params.andar ? { tipo: 'andar', andar: params.andar }
      : params.pasta === 'revisao-codigo' || ehRevisao ? { tipo: 'revisao-codigo' } : { tipo: 'entrada' },
  );
  const [termo, setTermo] = useState('');
  // Janela estreita (meia tela): mostra a lista ou a leitura; abrir um e-mail passa para a leitura.
  const [lendo, setLendo] = useState(!!params.caso);
  const leituraRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (params.andar) setPasta({ tipo: 'andar', andar: params.andar }); }, [params.andar]);
  useEffect(() => { if (params.missao) { setPasta({ tipo: 'chamados' }); setLendo(true); } }, [params.missao]);
  useEffect(() => { if (params.pasta === 'revisao-codigo' && !params.caso) { setPasta({ tipo: 'revisao-codigo' }); setLendo(false); } }, [params.pasta, params.caso]);
  useEffect(() => { if (ehRevisao) setPasta({ tipo: 'revisao-codigo' }); }, [ehRevisao, params.caso]);
  useEffect(() => {
    if (params.caso) setLendo(true);
    // Caso novo começa do topo: a leitura e, se a rolagem estiver na moldura, os elementos acima dela.
    for (let el: HTMLElement | null = leituraRef.current; el; el = el.parentElement) {
      if (el.scrollTop > 0) el.scrollTop = 0;
      if (el.classList.contains('os-correio')) break;
    }
  }, [params.caso, params.missao]);

  const lista = buscarEmails(filtrarPasta(emails, pasta), termo);
  const leitura = leituraDoCaso(emails, params.caso, progress, cases);
  const andares = Object.keys(conta.porAndar).map(Number).sort((a, b) => a - b);
  const andarTrancado = emails.find((e) => e.estado === 'trancado')?.andar;
  const abrirEmail = (e: Email) => { setLendo(true); abrir('correio', { caso: e.caseId }); };
  const abrirChamado = (ch: Chamado) => { setLendo(true); abrir('correio', { missao: ch.missaoId }); };
  const chamadoAberto = params.missao ? chamados.find((ch) => ch.missaoId === params.missao) : undefined;
  const novos = chamados.filter((ch) => ch.estado === 'novo').length;

  const botaoPasta = (p: Pasta, rotulo: string, n: string | number) => (
    <li key={rotulo}>
      <button type="button" className={'os-correio-pasta' + (mesmaPasta(p, pasta) ? ' on' : '')}
        aria-current={mesmaPasta(p, pasta) ? 'true' : undefined} onClick={() => { setPasta(p); setLendo(false); }}>
        <span>{rotulo}</span><span className="os-correio-num">{n}</span>
      </button>
    </li>
  );

  return (
    <div className="os-correio">
      <div className="os-correio-grade" data-lendo={lendo ? 'sim' : 'nao'}>
        <nav className="os-correio-pastas" aria-label="Pastas do correio">
          <ul>
            {botaoPasta({ tipo: 'entrada' }, ROTULO_PASTA.entrada, conta.entrada)}
            {botaoPasta({ tipo: 'resolvidos' }, ROTULO_PASTA.resolvidos, conta.resolvidos)}
            {botaoPasta({ tipo: 'revisar' }, ROTULO_PASTA.revisar, conta.revisar)}
            {abertas && botaoPasta({ tipo: 'chamados' }, ROTULO_PASTA.chamados, novos)}
            {botaoPasta({ tipo: 'revisao-codigo' }, ROTULO_PASTA['revisao-codigo'], `${revisoes.filter((e) => e.estado === 'resolvido').length}/${revisoes.length}`)}
          </ul>
          <h3 className="os-correio-secao">Por andar</h3>
          <ul>
            {andares.map((n) => botaoPasta({ tipo: 'andar', andar: n }, `${n} · ${nomeDoAndar(n)}`,
              n === andarTrancado ? '🔒' : `${conta.porAndar[n].resolvidos}/${conta.porAndar[n].total}`))}
          </ul>
        </nav>

        <section className="os-correio-lista" aria-label={nomeDaPasta(pasta)}>
          <input type="search" className="os-correio-busca" placeholder="Buscar caso, remetente ou conceito"
            aria-label="Buscar caso, remetente ou conceito" value={termo} onChange={(ev) => setTermo(ev.target.value)} />
          {pasta.tipo === 'revisao-codigo' ? (
            <ListaDeRevisoes emails={buscarRevisoes(revisoes, termo)} aberto={params.caso} termo={termo}
              onAbrir={(e) => { setLendo(true); abrir('correio', { caso: e.caseId }); }} />
          ) : pasta.tipo === 'chamados' ? (
            chamados.length === 0
              ? <p className="muted os-correio-vazio">Nenhum chamado por enquanto.</p>
              : (
                <ul>
                  {chamados.map((ch) => (
                    <li key={ch.missaoId}>
                      <button type="button" onClick={() => abrirChamado(ch)}
                        className={'os-correio-item os-correio-' + (ch.estado === 'novo' ? 'novo' : 'resolvido') + (ch.missaoId === params.missao ? ' on' : '')}
                        aria-current={ch.missaoId === params.missao ? 'true' : undefined}>
                        <span className="os-correio-linha">
                          <span className="os-correio-remetente">{ch.estado === 'novo' && <span className="os-correio-ponto" aria-label="não lido">● </span>}{ch.remetente}</span>
                          {ch.estrelas > 0 && <Stars n={ch.estrelas} />}
                        </span>
                        <span className="os-correio-linha">
                          <span className="os-correio-assunto">{ch.assunto}</span>
                          <span className="os-correio-selo">{ch.chamado}</span>
                        </span>
                        <span className="os-correio-previa">{ch.previa}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
          ) : lista.length === 0
            ? <p className="muted os-correio-vazio">{termo.trim() ? 'Nenhum e-mail com esse termo.' : 'Nada nesta pasta por enquanto.'}</p>
            : (
              <ul>
                {lista.map((e) => (
                  <li key={e.caseId}>
                    <button type="button" onClick={() => abrirEmail(e)}
                      className={'os-correio-item os-correio-' + e.estado + (e.caseId === params.caso ? ' on' : '')}
                      aria-current={e.caseId === params.caso ? 'true' : undefined}>
                      <span className="os-correio-linha">
                        <span className="os-correio-remetente">{e.estado === 'novo' && <span className="os-correio-ponto" aria-label="não lido">● </span>}{e.remetente}</span>
                        {e.estrelas > 0 && <Stars n={e.estrelas} />}
                      </span>
                      <span className="os-correio-linha">
                        <span className="os-correio-assunto">{e.chefe && '🎯 '}{e.assunto}</span>
                        {e.estado === 'trancado'
                          ? <span className="os-correio-selo">🔒 andar {e.andar}</span>
                          : e.estrelas === 0 && <span className="os-correio-selo">dif. {e.dificuldade} · ~{e.minutos} min</span>}
                      </span>
                      {e.estado === 'revisar' && <span className="os-correio-selo os-correio-selo-revisar">revisar hoje</span>}
                      <span className="os-correio-previa">{e.previa}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
        </section>

        <div className="os-correio-leitura" ref={leituraRef} data-rolagem-principal="">
          <button type="button" className="button os-correio-voltar" onClick={() => setLendo(false)}>← Caixa de entrada</button>
          {params.missao ? <LeituraDoChamado ch={chamadoAberto} abrir={abrir} id={params.missao} />
            : ehRevisao ? <LeituraDaRevisao e={revisoes.find((e) => e.caseId === params.caso)} /> : <>
          {leitura.tipo === 'nenhum' && <p className="muted os-correio-vazio">Escolha um e-mail para ler.</p>}
          {leitura.tipo === 'lacrado' && (
            <div className="os-correio-lacrado">
              {leitura.email && <Cabecalho e={leitura.email} />}
              <h2>🔒 Mensagem lacrada</h2>
              <p>{leitura.texto}</p>
            </div>
          )}
          {leitura.tipo === 'caso' && (
            <>
              <Cabecalho e={leitura.email} />
              <CaseScreen key={leitura.email.caseId} id={leitura.email.caseId} light={false} />
            </>
          )}
          </>}
        </div>
      </div>
    </div>
  );
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function buscarRevisoes(emails: EmailDeRevisao[], termo: string): EmailDeRevisao[] {
  const t = semAcento(termo);
  return t ? emails.filter((e) => [e.assunto, e.remetente, ...e.conceitos].some((x) => semAcento(x).includes(t))) : emails;
}

/** Lista da pasta "Revisão de código": um pedido por caso r-NN, de colega de uma área. */
function ListaDeRevisoes({ emails, aberto, termo, onAbrir }: { emails: EmailDeRevisao[]; aberto?: string; termo: string; onAbrir: (e: EmailDeRevisao) => void }) {
  if (emails.length === 0) return <p className="muted os-correio-vazio">{termo.trim() ? 'Nenhum e-mail com esse termo.' : 'Nada nesta pasta por enquanto.'}</p>;
  return (
    <ul>
      {emails.map((e) => (
        <li key={e.caseId}>
          <button type="button" onClick={() => onAbrir(e)}
            className={'os-correio-item os-correio-' + e.estado + (e.caseId === aberto ? ' on' : '')}
            aria-current={e.caseId === aberto ? 'true' : undefined}>
            <span className="os-correio-linha">
              <span className="os-correio-remetente">{e.estado === 'novo' && <span className="os-correio-ponto" aria-label="não lido">● </span>}{e.remetente}</span>
              {e.estrelas > 0 && <Stars n={e.estrelas} />}
            </span>
            <span className="os-correio-linha">
              <span className="os-correio-assunto">{e.assunto}</span>
              {e.estrelas === 0 && <span className="os-correio-selo">dif. {e.dificuldade} · ~{e.minutos} min</span>}
            </span>
            <span className="os-correio-previa">{e.previa}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Pedido de revisão aberto: cabeçalho de colega e a CaseScreen com o RevisarChallenge. */
function LeituraDaRevisao({ e }: { e: EmailDeRevisao | undefined }) {
  if (!e) return <p className="muted os-correio-vazio">Escolha um e-mail para ler.</p>;
  const endereco = semAcento(e.remetente).replace(/\s+/g, '.');
  return (
    <>
      <header className="os-correio-cabecalho">
        <span className="os-correio-avatar" aria-hidden="true">{iniciais(e.remetente)}</span>
        <div>
          <p><strong>{e.remetente}</strong> <span className="muted">&lt;{endereco}@aurora.interno&gt;</span></p>
          <p className="muted">para: você · pedido de revisão de código</p>
          <p>
            {e.conceitos.map((k) => <span key={k} className="tag">{k}</span>)}
            <span className="tag">dificuldade {e.dificuldade} · ~{e.minutos} min</span>
          </p>
        </div>
        {e.estrelas > 0 && <Stars n={e.estrelas} />}
      </header>
      <CaseScreen key={e.caseId} id={e.caseId} light={false} />
    </>
  );
}

function Cabecalho({ e }: { e: Email }) {
  const endereco = e.remetente.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return (
    <header className="os-correio-cabecalho">
      <span className="os-correio-avatar" aria-hidden="true">{iniciais(e.remetente)}</span>
      <div>
        <p><strong>{e.remetente}</strong> <span className="muted">&lt;{endereco}@aurora.interno&gt;</span></p>
        <p className="muted">para: você · Andar {e.andar} · {nomeDoAndar(e.andar)}</p>
        <p>
          {e.conceitos.map((k) => <span key={k} className="tag">{k}</span>)}
          <span className="tag">dificuldade {e.dificuldade} · ~{e.minutos} min</span>
        </p>
      </div>
      {e.estrelas > 0 && <Stars n={e.estrelas} />}
    </header>
  );
}

/** O chamado aberto: remetente, endereço do chamado, selo do ambiente, a história e o caminho para o Pipeline. */
function LeituraDoChamado({ ch, id, abrir }: { ch: Chamado | undefined; id: string; abrir: PropsConteudoJanela['abrir'] }) {
  // Chamado fora da lista (Portal fechado ou id desconhecido): o Pipeline mostra o que falta ou "Missão não encontrada.".
  if (!ch) {
    return (
      <div className="os-correio-lacrado">
        <p>Este chamado não está na sua caixa.</p>
        <button type="button" className="primary" onClick={() => abrir('pipeline', { missao: id })}>Abrir no Pipeline →</button>
      </div>
    );
  }
  const missao = allMissoes().find((m) => m.id === ch.missaoId);
  return (
    <article className="os-correio-chamado">
      <header className="os-correio-cabecalho">
        <span className="os-correio-avatar" aria-hidden="true">{iniciais(ch.remetente)}</span>
        <div>
          <p><strong>{ch.remetente}</strong> <span className="muted">&lt;{ch.chamado.toLowerCase()}@aurora.interno&gt;</span></p>
          <p className="muted">para: você · chamado {ch.chamado}</p>
          <p><span className="os-correio-ambiente">{ROTULO_AMBIENTE[ch.ambiente]}</span></p>
        </div>
        {ch.estrelas > 0 && <Stars n={ch.estrelas} />}
      </header>
      <h2>{ch.assunto}</h2>
      {missao && <p className="os-correio-historia">{missao.historia}</p>}
      <p className="muted">A missão é feita no Pipeline: lá você vê as etapas e entrega cada uma.</p>
      <button type="button" className="primary" onClick={() => abrir('pipeline', { missao: ch.missaoId })}>Abrir no Pipeline →</button>
    </article>
  );
}

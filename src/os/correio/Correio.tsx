import { useEffect, useMemo, useRef, useState } from 'react';
import { allCases } from '../../content/index';
import { DISTRICTS } from '../../map/districts';
import { localDay } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { CaseScreen } from '../../ui/CaseScreen';
import { Stars } from '../../ui/Stars';
import type { PropsConteudoJanela } from '../janelas/tipos';
import {
  buscarEmails, contagens, emailsDoCorreio, filtrarPasta, leituraDoCaso, type Email, type Pasta,
} from './caixa';
import './correio.css';

const nomeDoAndar = (n: number) => DISTRICTS.find((d) => d.numero === n)?.nome ?? `Andar ${n}`;
const iniciais = (s: string) => s.slice(0, 2).toUpperCase();
const mesmaPasta = (a: Pasta, b: Pasta) => a.tipo === b.tipo && (a.tipo !== 'andar' || (b.tipo === 'andar' && a.andar === b.andar));
const ROTULO_PASTA: Record<Exclude<Pasta['tipo'], 'andar'>, string> = {
  entrada: 'Caixa de entrada', resolvidos: 'Resolvidos', revisar: 'Para revisar hoje',
};
const nomeDaPasta = (p: Pasta) => (p.tipo === 'andar' ? `${p.andar} · ${nomeDoAndar(p.andar)}` : ROTULO_PASTA[p.tipo]);

/**
 * Correio interno: pastas | lista | leitura. O caso é resolvido aqui mesmo, com a CaseScreen inteira no painel de
 * leitura; os links dela ("Próximo caso →") viram pedidos de janela pela ponte de rotas da casca.
 */
export function Correio({ params, abrir }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const cases = allCases();
  const hoje = localDay(new Date());
  const emails = useMemo(() => emailsDoCorreio(progress, cases, hoje), [progress, cases, hoje]);
  const conta = useMemo(() => contagens(emails), [emails]);
  const [pasta, setPasta] = useState<Pasta>(params.andar ? { tipo: 'andar', andar: params.andar } : { tipo: 'entrada' });
  const [termo, setTermo] = useState('');
  // Janela estreita (meia tela): mostra a lista ou a leitura; abrir um e-mail passa para a leitura.
  const [lendo, setLendo] = useState(!!params.caso);
  const leituraRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (params.andar) setPasta({ tipo: 'andar', andar: params.andar }); }, [params.andar]);
  useEffect(() => {
    if (params.caso) setLendo(true);
    // Caso novo começa do topo: a leitura e, se a rolagem estiver na moldura, os elementos acima dela.
    for (let el: HTMLElement | null = leituraRef.current; el; el = el.parentElement) {
      if (el.scrollTop > 0) el.scrollTop = 0;
      if (el.classList.contains('os-correio')) break;
    }
  }, [params.caso]);

  const lista = buscarEmails(filtrarPasta(emails, pasta), termo);
  const leitura = leituraDoCaso(emails, params.caso, progress, cases);
  const andares = Object.keys(conta.porAndar).map(Number).sort((a, b) => a - b);
  const andarTrancado = emails.find((e) => e.estado === 'trancado')?.andar;
  const abrirEmail = (e: Email) => { setLendo(true); abrir('correio', { caso: e.caseId }); };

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
          {lista.length === 0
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
        </div>
      </div>
    </div>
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

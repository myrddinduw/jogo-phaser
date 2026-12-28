/** Relatório do expediente: a Sessão de hoje vista como relatório (itens, expediente, carreira, o resumo do fim e o portfólio exportável). */
import type { MouseEvent } from 'react';
import { allCases } from '../../content/index';
import { parseRoute } from '../../app/router';
import { estadoDaCarreira } from '../../progress/carreira';
import { localDay } from '../../progress/model';
import { statusDoItem, todaySession } from '../../progress/session';
import { useProgress } from '../../progress/useProgress';
import { ResumoDaSessao, textoDoItem } from '../../ui/SessaoDeHoje';
import { ExportarPortfolio } from '../../ui/ExportarPortfolio';
import { expedienteDeHoje } from '../expediente';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { pedidoDaRota } from '../ponteDeRotas';
import { linhaDeCarreira, tituloDoRelatorio } from './textosDoRelatorio';
import './relatorio.css';

export function Relatorio({ abrir }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const cases = allCases();
  const agora = new Date();
  const hoje = localDay(agora);
  const s = todaySession(progress, hoje, false, cases, { trilha: true });
  const exp = expedienteDeHoje(s, progress, agora);
  const carreira = estadoDaCarreira(progress, cases);

  /** O link do item abre a janela certa do AuroraOS direto (sem passar pelo hash). */
  const irPara = (href: string) => (ev: MouseEvent) => {
    const pedido = pedidoDaRota(parseRoute(href));
    if (!pedido) return;
    ev.preventDefault();
    abrir(pedido.janela, pedido.params);
  };

  return (
    <div className="os-relatorio">
      <h2>{tituloDoRelatorio(s)}</h2>
      <p className="os-relatorio-expediente">
        <span>{exp.texto}</span>
        <progress max={1} value={exp.fracao} aria-label="Itens do expediente feitos" />
      </p>
      <p className="os-relatorio-carreira">💼 {linhaDeCarreira(carreira)}</p>
      {carreira.promocaoPendente && (
        <p><button type="button" className="primary" onClick={() => abrir('promocao')}>Conversa com a gerência marcada →</button></p>
      )}
      {s.itens.length > 0 && (
        <ol className="os-relatorio-itens">
          {s.itens.map((i) => {
            const { titulo, href } = textoDoItem(i);
            const st = statusDoItem(i, progress);
            return (
              <li key={`${i.kind}:${i.caseId}`}>
                <span aria-label={st.rotulo}>{st.icone}</span>{' '}
                <a href={href} onClick={irPara(href)}>{titulo}</a>
                {i.done && st.estrelas > 0 && <span className="muted"> · {'★'.repeat(st.estrelas)}</span>}
              </li>
            );
          })}
        </ol>
      )}
      {s.concluida && <ResumoDaSessao s={s} progress={progress} today={hoje} cases={cases} />}
      <ExportarPortfolio />
    </div>
  );
}

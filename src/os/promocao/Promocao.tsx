/**
 * Conversa com a gerência (promoção): uma cerimônia, sem reprovação. Mostra o que quem joga domina por andar e as
 * perguntas do roteiro; ao concluir, as perguntas técnicas entram na revisão espaçada e a promoção fica marcada como vista.
 */
import { useState } from 'react';
import { allCases, conceptCard } from '../../content/index';
import { concluirPromocao, estadoDaCarreira, type IdPromocao } from '../../progress/carreira';
import { masteredConcepts } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { andaresDoPredio } from '../predio/andares';
import { perguntasDoRoteiro, ROTEIROS } from './roteiro';
import './promocao.css';

export function Promocao({ abrir, fechar }: PropsConteudoJanela) {
  const { progress, update } = useProgress();
  const cases = allCases();
  const pendente = estadoDaCarreira(progress, cases).promocaoPendente;
  const [concluida, setConcluida] = useState<IdPromocao | null>(null);

  if (concluida) {
    const r = ROTEIROS[concluida];
    return (
      <div className="os-promocao os-promocao-fim">
        <h2>Parabéns: agora seu cargo é {r.novoCargo} 🎉</h2>
        <p>As perguntas da conversa foram para a sua revisão. Elas voltam na Agenda nos próximos dias.</p>
        <p className="os-promocao-anuncio">📣 {r.anuncio}</p>
        <div className="os-promocao-acoes">
          {concluida === 'promocao-1' && (
            <button type="button" className="primary" onClick={() => abrir('portal')}>Abrir o Portal de Dados</button>
          )}
          <button type="button" className={concluida === 'promocao-1' ? undefined : 'primary'} onClick={() => abrir('agenda')}>Abrir a Agenda</button>
          <button type="button" onClick={fechar}>Voltar ao expediente</button>
        </div>
      </div>
    );
  }

  if (!pendente) return <div className="os-promocao"><p>Nenhuma conversa marcada agora.</p></div>;

  const r = ROTEIROS[pendente];
  const perguntas = perguntasDoRoteiro(r);
  const dominados = masteredConcepts(progress, cases);
  const andares = andaresDoPredio(progress, cases).filter((a) => a.conceitosDominados > 0);
  const concluir = () => {
    update((p) => concluirPromocao(p, pendente, r.cartoesTecnicos, new Date()));
    setConcluida(pendente);
  };

  return (
    <div className="os-promocao">
      <h2>{r.titulo}</h2>
      <p>A gerência quer conversar sobre o seu trabalho. Não é prova: ninguém reprova aqui. É um momento para olhar o que você já domina e treinar as perguntas que costumam aparecer na próxima etapa.</p>

      <h3>O que você domina</h3>
      <ul className="os-promocao-andares">
        {andares.map((a) => (
          <li key={a.numero}>
            <strong>{a.numero}º andar · {a.nome}</strong>{a.consolidado && ' 🏅'} — {a.conceitosDominados} de {a.conceitos} conceitos
            <div className="os-promocao-tags">
              {[...new Set(cases.filter((c) => c.distrito === a.numero).flatMap((c) => c.conceitos))]
                .filter((k) => dominados.has(k))
                .map((k) => <span key={k} className="tag">✓ {conceptCard(k)?.titulo ?? k}</span>)}
            </div>
          </li>
        ))}
      </ul>

      <h3>Perguntas da conversa</h3>
      <p className="muted">Pense em como você responderia em voz alta. As respostas de referência ficam na Sala de Entrevista.</p>
      <ol className="os-promocao-perguntas">
        {perguntas.map((q) => (
          <li key={q.id}><span className="tag">{q.tipo === 'tecnica' ? 'Técnica' : 'Comportamental'}</span> {q.texto}</li>
        ))}
      </ol>

      <div className="os-promocao-acoes">
        <button type="button" className="primary" onClick={concluir}>Guardar as perguntas na minha revisão e concluir</button>
      </div>
    </div>
  );
}

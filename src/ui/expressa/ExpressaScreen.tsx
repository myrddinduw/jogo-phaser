/** Trilha expressa de entrevista no site e no celular: a lista em `#/expressa` e a seção da Home. */
import { allExpressa } from '../../content/index';
import type { Progress } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { routeToHash } from '../../app/router';
import { Stars } from '../Stars';
import { NOME_DA_EXPRESSA, resumoDaExpressa, TEXTO_DA_EXPRESSA } from './telaDaExpressa';

/** Os 8 casos em ordem, com os conceitos e as estrelas; no celular, todos ficam com 📌 (pedem consulta). */
export function ListaDaExpressa({ progress, light }: { progress: Progress; light: boolean }) {
  const { itens } = resumoDaExpressa(progress, allExpressa(), light);
  return (
    <ol className="case-list expressa-lista">
      {itens.map((i) => (
        <li key={i.id}>
          <a href={routeToHash({ name: 'caso', id: i.id })} className={i.paraComputador ? 'desk' : undefined}>
            <span className="case-title">{i.titulo}</span>
            <span className="muted">{i.temas}{i.paraComputador ? ' · 📌 para o computador' : ''}</span>
            <Stars n={i.estrelas} />
          </a>
        </li>
      ))}
    </ol>
  );
}

/** Seção da Home: o que é a trilha, quantos casos você já resolveu e o botão para a lista. */
export function SecaoDaExpressa({ progress, light }: { progress: Progress; light: boolean }) {
  const { resolvidos, total } = resumoDaExpressa(progress, allExpressa(), light);
  return (
    <section className="district expressa" id="expressa">
      <h2>📌 {NOME_DA_EXPRESSA}</h2>
      <p className="muted">{TEXTO_DA_EXPRESSA}</p>
      <p className="muted">{resolvidos} de {total} casos resolvidos{light ? ' · no celular, os casos ficam 📌 para o computador' : ''}</p>
      <a className="button" href={routeToHash({ name: 'expressa' })}>Abrir a trilha expressa</a>
    </section>
  );
}

export default function ExpressaScreen({ light }: { light: boolean }) {
  const { progress } = useProgress();
  return (
    <section className="district expressa">
      <h2>📌 {NOME_DA_EXPRESSA}</h2>
      <p className="muted">{TEXTO_DA_EXPRESSA}</p>
      <ListaDaExpressa progress={progress} light={light} />
      {light && <p className="muted">Versão leve: os casos da trilha pedem consultas e ficam para o computador. Você pode ler cada um aqui.</p>}
      <p><a href="#/">Voltar ao início</a></p>
    </section>
  );
}

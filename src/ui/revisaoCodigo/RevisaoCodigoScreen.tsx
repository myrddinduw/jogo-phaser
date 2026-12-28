/** Revisão de código de colega no site e no celular: a lista em `#/revisao-codigo` e a seção da Home. */
import { allRevisaoCodigo } from '../../content/index';
import type { Progress } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { routeToHash } from '../../app/router';
import { Stars } from '../Stars';
import { NOME_DA_REVISAO_CODIGO, resumoDaRevisaoCodigo, TEXTO_DA_REVISAO_CODIGO } from './telaDaRevisaoCodigo';

/** Os 6 casos em ordem, com a colega que pediu e as estrelas; todos jogam no celular (tocar na linha). */
export function ListaDaRevisaoCodigo({ progress }: { progress: Progress }) {
  const { itens } = resumoDaRevisaoCodigo(progress, allRevisaoCodigo());
  return (
    <ol className="case-list revisao-codigo-lista">
      {itens.map((i) => (
        <li key={i.id}>
          <a href={routeToHash({ name: 'caso', id: i.id })}>
            <span className="case-title">{i.titulo}</span>
            <span className="muted">📝 Pedido de {i.colega}</span>
            <Stars n={i.estrelas} />
          </a>
        </li>
      ))}
    </ol>
  );
}

/** Seção da Home: o que é, quantos casos você já revisou e o botão para a lista. */
export function SecaoDaRevisaoCodigo({ progress }: { progress: Progress }) {
  const { resolvidos, total } = resumoDaRevisaoCodigo(progress, allRevisaoCodigo());
  return (
    <section className="district revisao-codigo" id="revisao-codigo">
      <h2>📝 {NOME_DA_REVISAO_CODIGO}</h2>
      <p className="muted">{TEXTO_DA_REVISAO_CODIGO}</p>
      <p className="muted">{resolvidos} de {total} revisões feitas</p>
      <a className="button" href={routeToHash({ name: 'revisao-codigo' })}>Abrir os pedidos de revisão</a>
    </section>
  );
}

export default function RevisaoCodigoScreen() {
  const { progress } = useProgress();
  return (
    <section className="district revisao-codigo">
      <h2>📝 {NOME_DA_REVISAO_CODIGO}</h2>
      <p className="muted">{TEXTO_DA_REVISAO_CODIGO}</p>
      <ListaDaRevisaoCodigo progress={progress} />
      <p><a href="#/">Voltar ao início</a></p>
    </section>
  );
}

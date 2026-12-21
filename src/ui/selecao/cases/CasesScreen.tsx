import { routeToHash } from '../../../app/router';
import { useProgress } from '../../../progress/useProgress';
import { allSelecaoCases } from '../../../selecao/cases';
import { etapasFeitasPorEventos, NOMES_ETAPA, NOMES_SETOR } from '../../../selecao/casesUi';
import './cases.css';

/** Sala de Cases: os 8 estudos de caso, com setor, empresa fictícia e as etapas já resolvidas. */
export default function CasesScreen({ light }: { light: boolean }) {
  const { progress } = useProgress();
  return (
    <article className="sala-cases">
      <header className="case-head">
        <h2>Sala de Cases</h2>
        <p className="muted">
          Estudos de caso como os de processo seletivo: entender o pedido, montar hipóteses, estimar, ir aos dados,
          escolher indicadores e recomendar.{light ? ' No celular você faz todas as etapas menos a de SQL.' : ''}
        </p>
      </header>
      <ul className="cases-lista">
        {allSelecaoCases().map((c) => {
          const feitas = etapasFeitasPorEventos(c, progress.events);
          const n = feitas.filter(Boolean).length;
          return (
            <li key={c.id}>
              <a href={routeToHash({ name: 'selecao-case', id: c.id })}>
                <span className="cases-setor tag">{NOMES_SETOR[c.setor]}</span>
                <span className="cases-titulo"><strong>{c.titulo}</strong><span className="muted">{c.empresa}</span></span>
                <span className="cases-etapas" aria-label={`${n} de ${feitas.length} etapas resolvidas`}>
                  {c.etapas.map((e, k) => (
                    <span key={k} className={feitas[k] ? 'ponto feito' : 'ponto'} title={`${k + 1}. ${NOMES_ETAPA[e.tipo]}${feitas[k] ? ' ✓' : ''}`} />
                  ))}
                  <span className="muted">{n === feitas.length ? '✓ resolvido' : `${n}/${feitas.length}`}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

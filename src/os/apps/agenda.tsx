import { useMemo } from 'react';
import { localDay } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { ReviewScreen } from '../../ui/ReviewScreen';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { semanaDaAgenda } from '../agenda/semana';
import '../agenda/agenda.css';

/** Agenda: a faixa da semana (revisões por dia) acima da Revisão do site, sem mudança nela. */
export default function Agenda({ params }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const hoje = localDay(new Date());
  const semana = useMemo(() => semanaDaAgenda(progress.reviews, hoje), [progress.reviews, hoje]);
  return (
    <div className="os-agenda">
      <ol className="os-agenda-semana" aria-label="Revisões da semana">
        {semana.map((d) => (
          <li key={d.dia} className={'os-agenda-dia' + (d.hoje ? ' os-agenda-hoje' : '') + (d.n === 0 ? ' os-agenda-livre' : '')}
            aria-current={d.hoje ? 'date' : undefined}>
            <span className="os-agenda-rotulo">{d.rotulo}</span>
            <span className="os-agenda-n">{d.n === 0 ? 'livre' : `${d.n} ${d.n === 1 ? 'revisão' : 'revisões'}`}</span>
          </li>
        ))}
      </ol>
      <div className="os-agenda-revisao">
        <ReviewScreen key={params.item ?? 'fila'} light={false} item={params.item} />
      </div>
    </div>
  );
}

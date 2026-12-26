import { ehRotaDeSelecao } from '../../app/router';
import { TelasSelecao } from '../../app/TelasSelecao';
import type { PropsConteudoJanela } from '../janelas/tipos';

/** Intranet RH: a Trilha de Seleção do site (Centro, testes, cases, entrevista), sem mudança nas telas. */
export default function Rh({ params }: PropsConteudoJanela) {
  const rota = params.rota && ehRotaDeSelecao(params.rota) ? params.rota : { name: 'selecao' as const };
  return <TelasSelecao route={rota} light={false} />;
}

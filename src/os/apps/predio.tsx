import type { PropsConteudoJanela } from '../janelas/tipos';
import { Predio } from '../predio/Predio';

/** Abrir de novo com outro andar remonta o painel no andar pedido. */
export default function AppPredio(props: PropsConteudoJanela) {
  return <Predio key={props.params.andar ?? props.params.distrito ?? 'predio'} {...props} />;
}

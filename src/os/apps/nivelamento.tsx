import { PlacementScreen } from '../../ui/PlacementScreen';
import type { PropsConteudoJanela } from '../janelas/tipos';

/** Nivelamento de um andar (padrão: o 1), com a tela do site sem mudança. */
export default function Nivelamento({ params }: PropsConteudoJanela) {
  const d = params.distrito ?? 1;
  return <PlacementScreen key={d} distrito={d} />;
}

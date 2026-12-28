import ObservatorioScreen from '../../ui/observatorio/ObservatorioScreen';
import type { PropsConteudoJanela } from '../janelas/tipos';
import '../observatorio/observatorio.css';

/** Observatório: os experimentos de estatística por simulação do site, sem mudança na tela. */
export default function AppObservatorio(_props: PropsConteudoJanela) {
  return <div className="os-observatorio-corpo"><ObservatorioScreen light={false} /></div>;
}

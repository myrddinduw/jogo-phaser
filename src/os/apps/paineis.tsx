import PaineisScreen from '../../ui/paineis/PaineisScreen';
import type { PropsConteudoJanela } from '../janelas/tipos';
import '../paineis/paineis.css';

/** Painéis: montar o painel de cada pedido no estilo BI e ler a crítica, a mesma tela do site. */
export default function AppPaineis(_props: PropsConteudoJanela) {
  return <div className="os-paineis-corpo"><PaineisScreen light={false} /></div>;
}

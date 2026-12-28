import CentralDeModelos from '../../ui/modelos/CentralDeModelos';
import type { PropsConteudoJanela } from '../janelas/tipos';

/** Central de Modelos: a mesma tela do site (`#/modelos`), sem mudança. */
export default function AppModelos(_: PropsConteudoJanela) {
  return <CentralDeModelos light={false} />;
}

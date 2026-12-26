import type { PropsConteudoJanela } from '../janelas/tipos';
import { Portal } from '../portal/Portal';

/** Janela "Portal de Dados" do AuroraOS: catálogo por camada e chamados das áreas. */
export default function AppPortal(props: PropsConteudoJanela) {
  return <Portal {...props} />;
}

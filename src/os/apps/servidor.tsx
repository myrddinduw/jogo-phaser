import type { PropsConteudoJanela } from '../janelas/tipos';
import { Servidor } from '../servidor/Servidor';

/** Janela "Servidor de dados" do AuroraOS (Portal de Dados). */
export default function AppServidor(props: PropsConteudoJanela) {
  return <Servidor {...props} />;
}

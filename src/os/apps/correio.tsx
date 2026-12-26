import type { PropsConteudoJanela } from '../janelas/tipos';
import { Correio } from '../correio/Correio';

/** Janela "Correio interno" do AuroraOS (carregada sob demanda pelo registro da casca). */
export default function JanelaCorreio(props: PropsConteudoJanela) {
  return <Correio {...props} />;
}

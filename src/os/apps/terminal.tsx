import type { PropsConteudoJanela } from '../janelas/tipos';
import { Terminal } from '../terminal/Terminal';

/** Janela "Terminal SQL" do AuroraOS (carregada sob demanda pelo registro da casca). */
export default function TerminalApp(props: PropsConteudoJanela) {
  return <Terminal {...props} />;
}

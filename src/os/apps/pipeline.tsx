import type { PropsConteudoJanela } from '../janelas/tipos';
import { Pipeline } from '../pipeline/Pipeline';

/** Janela "Pipeline" do AuroraOS: a esteira das etapas da missão e a tela para jogá-la. */
export default function AppPipeline(props: PropsConteudoJanela) {
  return <Pipeline {...props} />;
}

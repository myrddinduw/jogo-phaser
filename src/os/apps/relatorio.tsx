import type { PropsConteudoJanela } from '../janelas/tipos';
import { Relatorio } from '../relatorio/Relatorio';

export default function AppRelatorio(props: PropsConteudoJanela) {
  return <Relatorio {...props} />;
}

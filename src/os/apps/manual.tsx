import type { PropsConteudoJanela } from '../janelas/tipos';
import { Manual } from '../manual/Manual';

export default function AppManual(props: PropsConteudoJanela) {
  return <Manual {...props} />;
}

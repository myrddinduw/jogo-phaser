import type { PropsConteudoJanela } from '../janelas/tipos';
import { Promocao } from '../promocao/Promocao';

export default function AppPromocao(props: PropsConteudoJanela) {
  return <Promocao {...props} />;
}

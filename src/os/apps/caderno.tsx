import Caderno from '../../ui/caderno/Caderno';
import type { PropsConteudoJanela } from '../janelas/tipos';
import '../caderno/caderno.css';

/** Caderno (notebook) de SQL: a mesma tela de #/caderno no computador, dentro da janela. */
export default function AppCaderno(_props: PropsConteudoJanela) {
  return <div className="os-caderno-corpo"><Caderno /></div>;
}

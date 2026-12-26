import type { PropsConteudoJanela } from '../janelas/tipos';

/** Marcador provisório (Parte 2, Onda A): o conteúdo desta janela entra na Onda B. */
export default function Servidor(_props: PropsConteudoJanela) {
  return <div className="os-janela-aviso"><p><strong>Esta janela abre com o Portal de Dados.</strong></p></div>;
}

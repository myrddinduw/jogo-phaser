/**
 * As telas do site voltam ao topo com `window.scrollTo(0, 0)` (cartão de conceito fechado, próxima revisão, próxima
 * questão). No AuroraOS a página não rola: quem rola é o corpo da janela (e a leitura do Correio). Enquanto o
 * AuroraOS está montado, o pedido de topo vira topo das áreas marcadas com `data-rolagem-principal` da janela ativa.
 */
export const ATRIBUTO_ROLAGEM = 'data-rolagem-principal';

export function ehPedidoDeTopo(args: unknown[]): boolean {
  const [a, b] = args;
  if (typeof a === 'number') return b === 0;
  if (a && typeof a === 'object') return (a as ScrollToOptions).top === 0;
  return false;
}

/** Troca window.scrollTo enquanto o AuroraOS está aberto; devolve a função que desfaz. */
export function desviarRolagemParaJanela(w: Window): () => void {
  const original = w.scrollTo;
  const desvio = function (this: Window, ...args: unknown[]) {
    if (ehPedidoDeTopo(args)) {
      w.document.querySelectorAll<HTMLElement>(`.os-janela.os-ativa [${ATRIBUTO_ROLAGEM}]`).forEach((el) => { el.scrollTop = 0; });
    }
    return (original as (...a: unknown[]) => void).apply(this, args);
  } as typeof w.scrollTo;
  w.scrollTo = desvio;
  return () => { if (w.scrollTo === desvio) w.scrollTo = original; };
}

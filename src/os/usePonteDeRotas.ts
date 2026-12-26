import { useEffect, useRef } from 'react';
import { parseRoute } from '../app/router';
import type { ParamsJanela, TipoJanela } from './janelas/tipos';
import { HASH_DO_OS, pedidoDaRota } from './ponteDeRotas';

/**
 * Ponte de rotas: os links `#/…` das telas reaproveitadas (e o Voltar do navegador) viram pedidos de janela, no
 * início e a cada `hashchange`. Depois o hash volta para `#/os` com replaceState (que não dispara hashchange), para o
 * mesmo link funcionar de novo, e o AuroraOS nunca é trocado pelo site.
 */
export function usePonteDeRotas(abrir: (j: TipoJanela, p: ParamsJanela) => void): void {
  const ref = useRef(abrir);
  ref.current = abrir;
  useEffect(() => {
    const atender = () => {
      // `#/site` digitado na barra de endereço: recarrega e a escolha da casca (escolherCasca) volta ao site.
      if (location.hash === '#/site') { location.reload(); return; }
      const pedido = pedidoDaRota(parseRoute(location.hash));
      if (pedido) ref.current(pedido.janela, pedido.params);
      if (location.hash !== HASH_DO_OS) history.replaceState(history.state, '', HASH_DO_OS);
    };
    atender();
    window.addEventListener('hashchange', atender);
    return () => window.removeEventListener('hashchange', atender);
  }, []);
}

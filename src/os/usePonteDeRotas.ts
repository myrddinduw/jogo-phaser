import { useEffect, useRef } from 'react';
import type { ParamsJanela, TipoJanela } from './janelas/tipos';
import { HASH_DO_OS, acaoDaPonte } from './ponteDeRotas';

/**
 * Ponte de rotas: os links `#/…` das telas reaproveitadas (e o Voltar do navegador) viram pedidos de janela, no
 * início e a cada `hashchange`; `#/` (o início do site) mostra a Sessão de hoje. Depois o hash volta para `#/os` com
 * replaceState (que não dispara hashchange), para o mesmo link funcionar de novo, e o AuroraOS nunca é trocado pelo
 * site.
 */
export function usePonteDeRotas(abrir: (j: TipoJanela, p: ParamsJanela) => void, mostrarSessao: () => void): void {
  const ref = useRef({ abrir, mostrarSessao });
  ref.current = { abrir, mostrarSessao };
  useEffect(() => {
    const atender = (comeco: boolean) => {
      const acao = acaoDaPonte(location.hash, comeco);
      // `#/site` digitado na barra de endereço: recarrega e a escolha da casca (escolherCasca) volta ao site.
      if (acao?.tipo === 'site') { location.reload(); return; }
      if (acao?.tipo === 'janela') ref.current.abrir(acao.janela, acao.params);
      if (acao?.tipo === 'sessao') ref.current.mostrarSessao();
      if (location.hash !== HASH_DO_OS) history.replaceState(history.state, '', HASH_DO_OS);
    };
    atender(true);
    const aoMudar = () => atender(false);
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);
}

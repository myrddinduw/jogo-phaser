import { useEffect, useRef } from 'react';
import type { ParamsJanela, TipoJanela } from './janelas/tipos';
import { HASH_DO_OS, acaoDaPonte } from './ponteDeRotas';

/**
 * Ponte de rotas: os links `#/…` das telas reaproveitadas (e o Voltar do navegador) viram pedidos de janela, no
 * início e a cada `hashchange`; `#/` (o início do site) mostra a Sessão de hoje, e o Voltar entre duas entradas `#/os`
 * (só `popstate`, sem `hashchange`) também. Depois o hash volta para `#/os` com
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
    // O popstate vem antes do hashchange: aqui não se mexe no hash, senão o hashchange de um link já veria `#/os`.
    const aoVoltar = () => {
      if (acaoDaPonte(location.hash, false, 'popstate')?.tipo === 'sessao') ref.current.mostrarSessao();
    };
    window.addEventListener('hashchange', aoMudar);
    window.addEventListener('popstate', aoVoltar);
    return () => {
      window.removeEventListener('hashchange', aoMudar);
      window.removeEventListener('popstate', aoVoltar);
    };
  }, []);
}

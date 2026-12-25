import { useEffect, useRef } from 'react';
import type { Route } from './router';
import { tituloDaAba, tituloDaTela, NOME_DO_JOGO } from './tituloTela';

/**
 * <h1> da tela (só para leitor de tela: as telas já têm o título visível em <h2>), document.title da tela e foco
 * no título ao trocar de tela, para o leitor de tela anunciar a tela nova (WCAG 2.4.2 e 2.4.3).
 */
export function TituloDaTela({ route }: { route: Route }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const primeira = useRef(true);
  const chave = JSON.stringify(route);
  useEffect(() => {
    document.title = tituloDaAba(route);
    if (primeira.current) { primeira.current = false; return; } // ao abrir a página, o foco fica onde o navegador põe
    ref.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return <h1 className="sr-only" tabIndex={-1} ref={ref}>{tituloDaTela(route) || NOME_DO_JOGO}</h1>;
}

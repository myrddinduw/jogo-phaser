import { useEffect } from 'react';
import type { Case } from '../content/schema';
import { agendarPreaquecimento, casoPrecisaDeBanco } from '../engine/preaquecerBanco';

/** Na tela do caso: pré-aquece o banco no ocioso se o caso executa SQL no computador (nunca no modo leve). */
export function usePreaquecerBanco(c: Case, leve: boolean, semente: 1 | 2 = 1): void {
  const precisa = casoPrecisaDeBanco(c.tipo, leve);
  useEffect(() => {
    if (!precisa) return;
    return agendarPreaquecimento(async () => (await import('../engine/duckBrowser')).getBrowserRunner(semente));
  }, [precisa, semente]);
}

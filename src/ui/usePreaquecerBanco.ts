import { useEffect } from 'react';
import type { Case } from '../content/schema';
import { agendarEmSequencia, sementesParaPreaquecer } from '../engine/preaquecerBanco';

/**
 * Na tela do caso: pré-aquece o banco no ocioso se o caso executa SQL no computador (nunca no modo leve) e, quando a
 * entrega certa confere a base de conferência (anti-decoreba), também a semente 2, depois da primeira. Cada carga
 * espera a anterior: editor → semente da tela → semente 2.
 */
export function usePreaquecerBanco(c: Case, leve: boolean, semente: 1 | 2 = 1): void {
  const chave = sementesParaPreaquecer(c.tipo, c.correcao.antiDecoreba, leve, semente).join(',');
  useEffect(() => {
    if (!chave) return;
    const sementes = chave.split(',').map((s) => Number(s) as 1 | 2);
    // O editor primeiro (o mesmo import do lazy da CaseScreen): o .wasm (36 MB) não disputa a rede com ele.
    return agendarEmSequencia([
      () => import('./InvestigationChallenge'),
      ...sementes.map((s) => async () => (await import('../engine/duckBrowser')).getBrowserRunner(s)),
    ]);
  }, [chave]);
}

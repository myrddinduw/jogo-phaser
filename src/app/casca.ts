/**
 * Qual casca abre: o site de sempre ou o AuroraOS (computador do banco). O app Electron (preload expõe
 * `window.detetiveDesktop`) sempre abre o AuroraOS; no navegador, `#/os` abre o AuroraOS e marca a aba
 * (sessionStorage) para os links `#/…` das telas seguirem nele, e `#/site` volta ao site e apaga a marca.
 */
export type Casca = 'os' | 'site';
export const CHAVE_CASCA = 'detetive.casca';

type Sessao = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function rodandoNoDesktop(w: { detetiveDesktop?: { plataforma?: string } } | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  return w?.detetiveDesktop?.plataforma === 'desktop';
}

export function escolherCasca(e: { desktop: boolean; hash: string; sessao?: Sessao }): Casca {
  if (e.desktop) return 'os';
  // Sessão que lança erro (armazenamento bloqueado) vale como sem sessão.
  const tentar = <T>(f: () => T): T | undefined => { try { return f(); } catch { return undefined; } };
  if (e.hash === '#/site') {
    tentar(() => e.sessao?.removeItem(CHAVE_CASCA));
    return 'site';
  }
  if (e.hash.startsWith('#/os')) {
    tentar(() => e.sessao?.setItem(CHAVE_CASCA, 'os'));
    return 'os';
  }
  return tentar(() => e.sessao?.getItem(CHAVE_CASCA)) === 'os' ? 'os' : 'site';
}

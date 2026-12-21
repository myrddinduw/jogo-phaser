import { authParamsIn } from '../app/router';

/**
 * Aviso para quando a volta do login por link (PKCE) não termina em sessão.
 * No fluxo PKCE o navegador que pede o link guarda um verificador; só ele consegue trocar o ?code= pela sessão.
 * Aberto noutro navegador (ou noutro aparelho), o supabase-js nem tenta a troca: fica o código sem sessão e sem erro.
 */
export const MSG_LINK_OUTRO_NAVEGADOR = 'O login não foi concluído: este link de acesso abriu num navegador diferente daquele em que você o pediu. '
  + 'Abra o link no mesmo navegador (e no mesmo aparelho) em que você pediu, ou peça um novo link em Perfil.';
export const MSG_LINK_VENCIDO = 'Este link de acesso venceu ou já foi usado. Peça um novo link em Perfil e abra-o no mesmo navegador em que você pediu.';
export const MSG_LINK_FALHOU = 'Não consegui concluir o login pelo link. Abra o link no mesmo navegador em que você pediu, ou peça um novo link em Perfil.';

export interface ErroDeLogin { name?: string; code?: string; message?: string }

export function avisoDoLinkDeLogin(o: { search: string; erro: ErroDeLogin | null; temSessao: boolean }): string | null {
  if (!authParamsIn(o.search) || o.temSessao) return null;
  const q = new URLSearchParams(o.search.startsWith('?') ? o.search.slice(1) : o.search);
  const texto = `${q.get('error_code') ?? ''} ${q.get('error_description') ?? ''} ${o.erro?.code ?? ''} ${o.erro?.message ?? ''}`.toLowerCase();
  if (o.erro?.name === 'AuthPKCECodeVerifierMissingError' || texto.includes('code_verifier') || texto.includes('code verifier')) {
    return MSG_LINK_OUTRO_NAVEGADOR;
  }
  if (/otp_expired|expired/.test(texto)) return MSG_LINK_VENCIDO;
  if (!o.erro && !q.has('error') && !q.has('error_code') && q.has('code')) return MSG_LINK_OUTRO_NAVEGADOR;
  return MSG_LINK_FALHOU;
}

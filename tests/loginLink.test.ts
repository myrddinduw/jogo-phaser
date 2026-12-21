import { describe, expect, it } from 'vitest';
import { avisoDoLinkDeLogin, MSG_LINK_OUTRO_NAVEGADOR, MSG_LINK_VENCIDO, MSG_LINK_FALHOU } from '../src/progress/loginLink';

describe('avisoDoLinkDeLogin (volta do login por link, PKCE)', () => {
  it('sem parâmetros de login na URL: nada a dizer', () => {
    expect(avisoDoLinkDeLogin({ search: '', erro: null, temSessao: false })).toBeNull();
    expect(avisoDoLinkDeLogin({ search: '?x=1', erro: null, temSessao: false })).toBeNull();
  });
  it('login concluído: nada a dizer', () => {
    expect(avisoDoLinkDeLogin({ search: '?code=abc', erro: null, temSessao: true })).toBeNull();
  });
  it('código sem sessão e sem erro: o link abriu noutro navegador (sem o verificador do PKCE)', () => {
    expect(avisoDoLinkDeLogin({ search: '?code=abc', erro: null, temSessao: false })).toBe(MSG_LINK_OUTRO_NAVEGADOR);
  });
  it('erro de verificador ausente também é outro navegador', () => {
    const erro = { name: 'AuthPKCECodeVerifierMissingError', code: 'pkce_code_verifier_not_found', message: 'PKCE code verifier not found in storage.' };
    expect(avisoDoLinkDeLogin({ search: '?code=abc', erro, temSessao: false })).toBe(MSG_LINK_OUTRO_NAVEGADOR);
  });
  it('link vencido ou já usado', () => {
    expect(avisoDoLinkDeLogin({ search: '?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired', erro: { message: 'Email link is invalid or has expired' }, temSessao: false })).toBe(MSG_LINK_VENCIDO);
    expect(avisoDoLinkDeLogin({ search: '?error_code=otp_expired', erro: null, temSessao: false })).toBe(MSG_LINK_VENCIDO);
  });
  it('outra falha na troca do código', () => {
    expect(avisoDoLinkDeLogin({ search: '?code=abc', erro: { message: 'invalid flow state, no valid flow state found' }, temSessao: false })).toBe(MSG_LINK_FALHOU);
  });
  it('as mensagens falam com quem joga por "você" e pedem o mesmo navegador', () => {
    for (const m of [MSG_LINK_OUTRO_NAVEGADOR, MSG_LINK_VENCIDO, MSG_LINK_FALHOU]) {
      expect(m).toMatch(/você/);
      expect(m).toMatch(/mesmo navegador/);
    }
  });
});

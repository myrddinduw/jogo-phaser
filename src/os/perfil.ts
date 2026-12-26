import type { Tema } from './temas';

export const CHAVE_PERFIL = 'detetive.os.perfil';
/** Evento da janela disparado depois de salvar o perfil (a casca escuta para trocar tema e crachá). */
export const EVENTO_PERFIL = 'detetive-os-perfil';
export const MAX_NOME = 40;

/** Perfil do crachá, só neste aparelho (não vai para o progresso nem para a nuvem). */
export interface PerfilLocal { nome: string; tema: Tema; criadoEm: string }

export function validarNome(nome: string): string | null {
  const n = nome.trim();
  if (!n) return 'Escreva o nome que vai no crachá.';
  if ([...n].length > MAX_NOME) return 'Use até 40 caracteres.';
  return null;
}

/** Lê o perfil salvo; qualquer coisa estranha (JSON quebrado, sem nome, armazenamento bloqueado) dá null, e a casca mostra o login. */
export function lerPerfil(kv: Pick<Storage, 'getItem'>): PerfilLocal | null {
  try {
    const v: unknown = JSON.parse(kv.getItem(CHAVE_PERFIL) ?? 'null');
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (typeof o.nome !== 'string' || validarNome(o.nome) !== null) return null;
    return {
      nome: o.nome.trim(),
      tema: o.tema === 'retro' ? 'retro' : 'corporativo',
      criadoEm: typeof o.criadoEm === 'string' ? o.criadoEm : '',
    };
  } catch {
    return null;
  }
}

export function salvarPerfil(kv: Pick<Storage, 'setItem'>, p: PerfilLocal): void {
  try { kv.setItem(CHAVE_PERFIL, JSON.stringify(p)); } catch { /* sem armazenamento: o perfil vale só nesta abertura */ }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') window.dispatchEvent(new Event(EVENTO_PERFIL));
}

export function novoPerfil(nome: string, now: Date): PerfilLocal {
  return { nome: nome.trim(), tema: 'corporativo', criadoEm: now.toISOString() };
}

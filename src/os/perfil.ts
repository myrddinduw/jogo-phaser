import { OPCOES_DE_TEMA, TEMA_PADRAO, type Tema } from './temas';

export const CHAVE_PERFIL = 'detetive.os.perfil';
/** Evento da janela disparado depois de salvar o perfil (a casca escuta para trocar tema e crachá). */
export const EVENTO_PERFIL = 'detetive-os-perfil';
export const MAX_NOME = 40;

/**
 * Perfil do crachá, só neste aparelho (não vai para o progresso nem para a nuvem). `temaEscolhido`: o tema veio de uma
 * escolha no Meu crachá. Sem ele, um "corporativo" é o padrão antigo de fábrica e passa a abrir no Clássico.
 */
export interface PerfilLocal { nome: string; tema: Tema; criadoEm: string; temaEscolhido?: true }

function temaDoPerfil(tema: unknown, escolhido: boolean): Tema {
  const t = OPCOES_DE_TEMA.find((o) => o.tema === tema)?.tema;
  if (!t || (t === 'corporativo' && !escolhido)) return TEMA_PADRAO;
  return t;
}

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
    const escolhido = o.temaEscolhido === true;
    return {
      nome: o.nome.trim(),
      tema: temaDoPerfil(o.tema, escolhido),
      criadoEm: typeof o.criadoEm === 'string' ? o.criadoEm : '',
      ...(escolhido ? { temaEscolhido: true as const } : {}),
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
  return { nome: nome.trim(), tema: TEMA_PADRAO, criadoEm: now.toISOString() };
}

/** Troca de tema pelo Meu crachá: fica marcada como escolha de quem joga. */
export function escolherTema(p: PerfilLocal, tema: Tema): PerfilLocal {
  return { ...p, tema, temaEscolhido: true };
}

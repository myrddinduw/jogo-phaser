/**
 * Cadernos guardados só no aparelho (localStorage, chave própria): não entram no progresso, na transferência nem na
 * nuvem. Na leitura, o caderno malformado fica de fora (como em `validacao.ts` para o progresso).
 */
import type { Caderno } from './modelo';
import { lerObjetoCaderno } from './serializacao';

export const CHAVE_CADERNOS = 'detetive.cadernos.v1';
type KV = Pick<Storage, 'getItem' | 'setItem'>;

export interface EstadoCadernos { cadernos: Caderno[]; aberto: string | null }

export function lerCadernos(kv: KV): EstadoCadernos {
  let dados: unknown;
  try { dados = JSON.parse(kv.getItem(CHAVE_CADERNOS) ?? 'null'); } catch { dados = null; }
  if (typeof dados !== 'object' || dados === null || !Array.isArray((dados as { cadernos?: unknown }).cadernos)) return { cadernos: [], aberto: null };
  const { cadernos: brutos, aberto } = dados as { cadernos: unknown[]; aberto?: unknown };
  const cadernos: Caderno[] = [];
  for (const b of brutos) {
    const r = lerObjetoCaderno(b);
    if (r && !cadernos.some((c) => c.id === r.caderno.id)) cadernos.push(r.caderno);
  }
  return { cadernos, aberto: typeof aberto === 'string' && cadernos.some((c) => c.id === aberto) ? aberto : null };
}

/** Devolve false quando o aparelho não deixa guardar (sem espaço ou sem armazenamento). */
export function guardarCadernos(kv: KV, e: EstadoCadernos): boolean {
  try {
    kv.setItem(CHAVE_CADERNOS, JSON.stringify(e));
    return true;
  } catch {
    return false;
  }
}

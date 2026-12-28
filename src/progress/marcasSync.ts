/**
 * Marcas da sincronização incremental, guardadas no aparelho (uma entrada por conta, numa chave só):
 * - eventosAte: maior `at` de evento já baixado da nuvem; o pull seguinte pede só `at >= eventosAte`.
 * - cheioEm: dia local do último pull completo. Uma vez por dia o pull e o envio são completos, para pegar eventos
 *   antigos que outro aparelho enviou depois de ficar sem rede (o `at` é a hora da resposta, não a do envio).
 * - progressoEnviadoAte / eventosEnviadosAte: maior updatedAt (at) já enviado, limitado ao relógio deste aparelho; o
 *   envio seguinte manda só os itens mais novos que isso.
 * Sem marcas (primeira vez, outra conta, depois de importar um progresso: zerarMarcas), tudo é completo.
 */
type KV = Pick<Storage, 'getItem' | 'setItem'>;

export const CHAVE_MARCAS = 'detetive.sync.v1';
export interface MarcasSync { eventosAte?: string; cheioEm?: string; progressoEnviadoAte?: string; eventosEnviadosAte?: string }
const CAMPOS = ['eventosAte', 'cheioEm', 'progressoEnviadoAte', 'eventosEnviadosAte'] as const;

function todas(kv: KV): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(kv.getItem(CHAVE_MARCAS) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
  } catch { return {}; }
}

/** Marcas da conta; um campo que não é texto invalida todas (volta ao completo, que é sempre seguro). */
export function lerMarcas(kv: KV, uid: string): MarcasSync {
  const m = todas(kv)[uid];
  if (!m || typeof m !== 'object') return {};
  const out: MarcasSync = {};
  for (const k of CAMPOS) {
    const v = (m as Record<string, unknown>)[k];
    if (v === undefined) continue;
    if (typeof v !== 'string' || !v) return {};
    out[k] = v;
  }
  return out;
}

export function gravarMarcas(kv: KV, uid: string, m: MarcasSync): void {
  try { kv.setItem(CHAVE_MARCAS, JSON.stringify({ ...todas(kv), [uid]: m })); } catch { /* sem espaço ou sem permissão */ }
}

/** Esquece as marcas de todas as contas: a próxima sincronização baixa e envia tudo (ex.: depois de importar). */
export function zerarMarcas(kv: KV): void {
  try { kv.setItem(CHAVE_MARCAS, '{}'); } catch { /* sem permissão */ }
}

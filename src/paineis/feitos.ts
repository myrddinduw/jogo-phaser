/** Pedidos de painel entregues, guardados só no aparelho (como `detetive.modelos.etapas`). Nada vai para o progresso. */
import { PEDIDOS } from './pedidos';

export const CHAVE_PAINEIS_FEITOS = 'detetive.paineis.feitos';
type KV = Pick<Storage, 'getItem' | 'setItem'>;

export function lerPedidosFeitos(kv: KV | undefined): string[] {
  try {
    const v: unknown = JSON.parse(kv?.getItem(CHAVE_PAINEIS_FEITOS) ?? '[]');
    if (!Array.isArray(v)) return [];
    return PEDIDOS.map((p) => p.id).filter((id) => v.includes(id));
  } catch { return []; }
}

export function marcarPedidoFeito(kv: KV | undefined, id: string): string[] {
  const feitos = lerPedidosFeitos(kv);
  const novos = PEDIDOS.map((p) => p.id).filter((x) => x === id || feitos.includes(x));
  try { kv?.setItem(CHAVE_PAINEIS_FEITOS, JSON.stringify(novos)); } catch { /* aparelho sem armazenamento: segue sem guardar */ }
  return novos;
}

/** localStorage, se houver (modo privado e testes sem DOM ficam sem). */
export function armazenamento(): KV | undefined {
  try { const s = window.localStorage; s.getItem('x'); return s; } catch { return undefined; }
}

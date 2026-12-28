/**
 * Pedidos de painel entregues, guardados só no aparelho (como `detetive.modelos.etapas`). Nada vai para o progresso.
 * Arquivo leve (a seção da Home usa): não importa os pedidos nem as séries; um teste confere IDS_DOS_PEDIDOS com PEDIDOS.
 */
export const IDS_DOS_PEDIDOS = ['segmentos', 'mensal', 'canais-taxa', 'taxa-geral', 'saldo', 'renda-limite', 'custo-aceites', 'categorias'] as const;

export const CHAVE_PAINEIS_FEITOS = 'detetive.paineis.feitos';
type KV = Pick<Storage, 'getItem' | 'setItem'>;

export function lerPedidosFeitos(kv: KV | undefined): string[] {
  try {
    const v: unknown = JSON.parse(kv?.getItem(CHAVE_PAINEIS_FEITOS) ?? '[]');
    if (!Array.isArray(v)) return [];
    return IDS_DOS_PEDIDOS.filter((id) => v.includes(id));
  } catch { return []; }
}

export function marcarPedidoFeito(kv: KV | undefined, id: string): string[] {
  const feitos = lerPedidosFeitos(kv);
  const novos = IDS_DOS_PEDIDOS.filter((x) => x === id || feitos.includes(x));
  try { kv?.setItem(CHAVE_PAINEIS_FEITOS, JSON.stringify(novos)); } catch { /* aparelho sem armazenamento: segue sem guardar */ }
  return novos;
}

/** localStorage, se houver (modo privado e testes sem DOM ficam sem). */
export function armazenamento(): KV | undefined {
  try { const s = window.localStorage; s.getItem('x'); return s; } catch { return undefined; }
}

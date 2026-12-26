/** Rascunho do Terminal livre: o texto do editor fica guardado no aparelho entre uma abertura e outra. */

export const CHAVE_RASCUNHO = 'detetive.os.terminal';
/** Texto acima disso não é guardado (o último rascunho que coube continua). */
export const LIMITE_RASCUNHO = 100_000;
export const RASCUNHO_INICIAL = '-- Terminal livre: explore o banco de treinamento\nSELECT * FROM clientes LIMIT 10;\n';

/** Guardado como `{ "sql": "…" }`; ausente, vazio, ilegível ou sem acesso ao armazenamento → o rascunho inicial. */
export function lerRascunho(kv: Pick<Storage, 'getItem'>): string {
  try {
    const bruto = kv.getItem(CHAVE_RASCUNHO);
    if (!bruto) return RASCUNHO_INICIAL;
    const v: unknown = JSON.parse(bruto);
    if (typeof v !== 'object' || v === null) return RASCUNHO_INICIAL;
    const sql = (v as { sql?: unknown }).sql;
    if (typeof sql !== 'string' || sql.trim() === '') return RASCUNHO_INICIAL;
    return sql;
  } catch {
    return RASCUNHO_INICIAL;
  }
}

/** Guarda o rascunho; texto enorme ou armazenamento cheio/bloqueado são ignorados em silêncio. */
export function guardarRascunho(kv: Pick<Storage, 'setItem'>, sql: string): void {
  if (sql.length > LIMITE_RASCUNHO) return;
  try {
    kv.setItem(CHAVE_RASCUNHO, JSON.stringify({ sql }));
  } catch {
    // Sem espaço ou sem acesso: o editor segue funcionando, só não guarda.
  }
}

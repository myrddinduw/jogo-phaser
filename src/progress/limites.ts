/**
 * Limites da nuvem (supabase/migrations/003_limites.sql) e os cortes do app que garantem nunca passar deles.
 * O banco recusa linha cujo `data` passe de LIMITE_BYTES_* bytes no texto do jsonb (octet_length(data::text)), e mais
 * de LIMITE_LINHAS_PROGRESSO linhas de progresso por pessoa. Os números precisam ser os mesmos da migração
 * (tests/limitesNuvem.test.ts confere).
 *
 * Folga: o maior item real é uma história STAR. Com os cortes de LIMITES_HISTORIA, nem uma história feita só de
 * caracteres de controle (6 bytes cada no texto do jsonb, o pior caso) chega a 90% do limite; uma história comum
 * fica abaixo de 10%. Eventos: a reflexão é cortada em MAX_REFLEXAO caracteres.
 */
export const LIMITE_BYTES_PROGRESSO = 65536;
export const LIMITE_BYTES_EVENTO = 16384;
export const LIMITE_LINHAS_PROGRESSO = 5000;

/** Cortes de uma história STAR: título, cada parte (situação, tarefa, ação, resultado), número e tamanho das palavras-chave. */
export const LIMITES_HISTORIA = { titulo: 120, parte: 2000, palavras: 20, palavra: 40 } as const;
/** Reflexão depois do acerto (o campo da tela já tem maxLength 500). */
export const MAX_REFLEXAO = 500;

/**
 * Os primeiros `n` caracteres (unidades de UTF-16) sem partir um emoji ao meio: metade de um par substituto vira
 * "\ud83d" no JSON, que o jsonb do Postgres recusa (a linha inteira falharia no envio).
 */
export function cortar(s: string, n: number): string {
  if (s.length <= n) return s;
  const c = s.charCodeAt(n - 1);
  return s.slice(0, c >= 0xd800 && c <= 0xdbff ? n - 1 : n);
}

const utf8 = new TextEncoder();

/**
 * Bytes de `v` no texto do jsonb do Postgres (o que octet_length(data::text) mede): JSON com ", " entre itens e
 * ": " depois de cada chave, textos em UTF-8 com os escapes do JSON (\", \\, \n, \u0001…). Campo undefined fica de
 * fora, como no JSON que o supabase-js envia. A ordem das chaves do jsonb muda, o tamanho não.
 */
export function tamanhoNoBanco(v: unknown): number {
  if (v === null || v === undefined) return 4;
  if (typeof v === 'string') return utf8.encode(JSON.stringify(v)).length;
  if (typeof v === 'number' || typeof v === 'boolean') return JSON.stringify(v).length;
  if (Array.isArray(v)) return 2 + v.reduce((s: number, x, i) => s + (i ? 2 : 0) + tamanhoNoBanco(x), 0);
  const campos = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  return 2 + campos.reduce((s, [k, x], i) => s + (i ? 2 : 0) + tamanhoNoBanco(k) + 2 + tamanhoNoBanco(x), 0);
}

/** O item cabe na tabela da nuvem? */
export const cabeNaNuvem = (data: unknown, limite: number): boolean => tamanhoNoBanco(data) <= limite;

/**
 * Consulta aceita de quem joga, por caso e etapa, guardada só neste aparelho (localStorage, fora do progresso
 * sincronizado): é a "sua consulta" do portfólio exportável (E5). Sem ela, o portfólio usa a oficial marcada como
 * solução de referência. A entrega certa mais recente substitui a anterior.
 */
export const CHAVE_CONSULTAS = 'detetive.consultas.v1';
/** Consulta acima disso não é guardada. */
export const LIMITE_CONSULTA = 20_000;

/** caseId → (índice da etapa → SQL). */
export type ConsultasGuardadas = Record<string, Record<number, string>>;

/** Lê o que estiver guardado, descartando o que não for texto em etapa numérica; qualquer falha dá {}. */
export function lerConsultas(kv: Pick<Storage, 'getItem'>): ConsultasGuardadas {
  try {
    const v: unknown = JSON.parse(kv.getItem(CHAVE_CONSULTAS) ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: ConsultasGuardadas = {};
    for (const [id, etapas] of Object.entries(v as Record<string, unknown>)) {
      if (!etapas || typeof etapas !== 'object' || Array.isArray(etapas)) continue;
      const boas: Record<number, string> = {};
      for (const [k, sql] of Object.entries(etapas as Record<string, unknown>)) {
        if (/^\d+$/.test(k) && typeof sql === 'string' && sql.trim() && sql.length <= LIMITE_CONSULTA) boas[Number(k)] = sql;
      }
      if (Object.keys(boas).length > 0) out[id] = boas;
    }
    return out;
  } catch {
    return {};
  }
}

/** Guarda a consulta aceita da etapa; texto vazio ou enorme e armazenamento cheio/bloqueado são ignorados. */
export function guardarConsulta(kv: Pick<Storage, 'getItem' | 'setItem'>, caseId: string, etapa: number, sql: string): void {
  if (!sql.trim() || sql.length > LIMITE_CONSULTA || !Number.isInteger(etapa) || etapa < 0) return;
  const todas = lerConsultas(kv);
  todas[caseId] = { ...todas[caseId], [etapa]: sql };
  try { kv.setItem(CHAVE_CONSULTAS, JSON.stringify(todas)); } catch { /* sem espaço ou sem acesso: o portfólio usa a referência */ }
}

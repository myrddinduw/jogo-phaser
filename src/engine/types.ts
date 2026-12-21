/** Resultado de consulta: todo valor como texto, NULL como null. */
export interface QueryResult {
  columns: string[];
  types: string[];
  rows: (string | null)[][];
}

export interface CompareRules {
  ordem: boolean;
  tolerancia: number;
  nomesColunas: boolean;
}

export interface Verdict {
  ok: boolean;
  problemas: string[];
  /** Linhas do resultado de quem joga que não estão no esperado (amostra de até 5; são dela, não revelam nada). */
  extras?: { total: number; amostra: (string | null)[][] };
  /** Só a contagem das linhas esperadas que faltam. */
  faltando?: number;
  /** Índice (base 0) da primeira coluna cujos valores, como conjunto, diferem do esperado. */
  colunaSuspeita?: number;
}

/** Executa SQL cru e devolve colunas e linhas. Implementado no navegador e em Node. */
export type Exec = (sql: string) => Promise<{ columns: string[]; rows: unknown[][] }>;
export type RunQuery = (sql: string) => Promise<QueryResult>;

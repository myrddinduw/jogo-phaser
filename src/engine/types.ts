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
}

/** Executa SQL cru e devolve colunas e linhas. Implementado no navegador e em Node. */
export type Exec = (sql: string) => Promise<{ columns: string[]; rows: unknown[][] }>;
export type RunQuery = (sql: string) => Promise<QueryResult>;

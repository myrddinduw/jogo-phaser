/**
 * Caderno (notebook) do AuroraOS e de #/caderno: células de texto (markdown simples) e de código. Hoje só SQL, que roda
 * no DuckDB do jogo com a mesma guarda do Terminal; o campo `linguagem` deixa o lugar pronto para o Python (Pyodide).
 * Operações puras: cada uma devolve um caderno novo (ou o mesmo objeto, quando nada muda).
 */

/** Linguagens aceitas numa célula de código. 'python' entra aqui quando o Pyodide chegar. */
export const LINGUAGENS = ['sql'] as const;
export type Linguagem = (typeof LINGUAGENS)[number];

export interface CelulaTexto { id: string; tipo: 'texto'; texto: string }
export interface CelulaCodigo {
  id: string; tipo: 'codigo'; linguagem: Linguagem; codigo: string;
  /** Quem joga pediu o gráfico do resultado (só aparece quando o resultado serve: `escolherGrafico`). */
  grafico: boolean;
}
export type Celula = CelulaTexto | CelulaCodigo;
export type TipoCelula = Celula['tipo'];

export interface Caderno {
  id: string;
  titulo: string;
  celulas: Celula[];
  criadoEm: string;
  /** Id do caderno guiado de onde veio a cópia (content/cadernos). */
  guiado?: string;
  /** Missão de dados (m-NN) cujo fechamento é este caderno: o formato da "missão final de cada fase vira um caderno". */
  missao?: string;
}

export interface MudancaCelula { texto?: string; codigo?: string; grafico?: boolean }

/** Próximo id livre `cN` (sempre acima do maior número usado). */
export function proximoIdDeCelula(c: Pick<Caderno, 'celulas'>): string {
  let maior = 0;
  for (const x of c.celulas) {
    const m = /^c(\d+)$/.exec(x.id);
    if (m) maior = Math.max(maior, Number(m[1]));
  }
  return `c${maior + 1}`;
}

const celulaVazia = (id: string, tipo: TipoCelula): Celula =>
  tipo === 'texto' ? { id, tipo, texto: '' } : { id, tipo, linguagem: 'sql', codigo: '', grafico: false };

export function novoCaderno(id: string, titulo: string, agora: string): Caderno {
  return { id, titulo, criadoEm: agora, celulas: [celulaVazia('c1', 'codigo')] };
}

/** Célula vazia depois da posição `depoisDe` (índice); sem posição, no fim. */
export function novaCelula(c: Caderno, tipo: TipoCelula, depoisDe?: number): Caderno {
  const nova = celulaVazia(proximoIdDeCelula(c), tipo);
  const i = depoisDe === undefined ? c.celulas.length : Math.max(0, Math.min(c.celulas.length, depoisDe + 1));
  return { ...c, celulas: [...c.celulas.slice(0, i), nova, ...c.celulas.slice(i)] };
}

export function moverCelula(c: Caderno, id: string, delta: -1 | 1): Caderno {
  const i = c.celulas.findIndex((x) => x.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= c.celulas.length) return c;
  const celulas = c.celulas.slice();
  [celulas[i], celulas[j]] = [celulas[j], celulas[i]];
  return { ...c, celulas };
}

export function apagarCelula(c: Caderno, id: string): Caderno {
  return c.celulas.some((x) => x.id === id) ? { ...c, celulas: c.celulas.filter((x) => x.id !== id) } : c;
}

export function duplicarCelula(c: Caderno, id: string): Caderno {
  const i = c.celulas.findIndex((x) => x.id === id);
  if (i < 0) return c;
  const copia = { ...c.celulas[i], id: proximoIdDeCelula(c) };
  return { ...c, celulas: [...c.celulas.slice(0, i + 1), copia, ...c.celulas.slice(i + 1)] };
}

/** Muda só os campos do tipo da célula (texto na de texto; código e gráfico na de código). */
export function editarCelula(c: Caderno, id: string, m: MudancaCelula): Caderno {
  return {
    ...c,
    celulas: c.celulas.map((x) => {
      if (x.id !== id) return x;
      if (x.tipo === 'texto') return m.texto === undefined ? x : { ...x, texto: m.texto };
      return { ...x, ...(m.codigo !== undefined ? { codigo: m.codigo } : {}), ...(m.grafico !== undefined ? { grafico: m.grafico } : {}) };
    }),
  };
}

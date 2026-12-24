/** Tipos compartilhados da Sala de Testes (Projeto 2). Mudança aqui = registrar no plano. */

export type CategoriaAptidao =
  | 'sequencias' | 'matrizes' | 'porcentagem' | 'tabelas' | 'logica' | 'deducao' | 'velocidade' | 'metricas';

export type Dificuldade = 1 | 2 | 3;

export interface TabelaDados { colunas: string[]; linhas: (string | number)[][] }
export interface GraficoBarras { titulo: string; unidade?: string; barras: { rotulo: string; valor: number }[] }

export interface Questao {
  /** `${categoria}:${seed}:${dificuldade}` — estável para a mesma semente. */
  id: string;
  categoria: CategoriaAptidao;
  dificuldade: Dificuldade;
  enunciado: string;
  /** Apoio visual opcional: tabela, gráfico de barras ou figura SVG gerada pelo próprio código (matrizes). */
  tabela?: TabelaDados;
  grafico?: GraficoBarras;
  figuraSvg?: string;
  /** 4 ou 5 opções em texto; nas matrizes, `opcoesSvg` traz as figuras e `opcoes` um rótulo curto (A, B, …). */
  opcoes: string[];
  opcoesSvg?: string[];
  resposta: number;
  explicacao: string;
}

export type Gerador = (seed: number, dificuldade: Dificuldade) => Questao;

/** Tipos dos Painéis (ideia 13): pedidos de painel no estilo BI, a escolha de quem joga e a crítica. */

export type TipoGrafico = 'barras' | 'linhas' | 'pizza' | 'dispersao' | 'tabela' | 'cartao' | 'dois-eixos';
export type Ordenacao = 'natural' | 'valor-desc' | 'valor-asc';
export type Unidade = 'reais' | 'qtd' | 'pct';

/**
 * Tipo da medida, que decide as regras: `taxa` = acertos ÷ total do grupo; `soma-taxas` e `media-taxas` = a conta
 * errada (somar ou tirar a média simples das taxas de cada grupo); `par` = duas medidas por ponto (x e y).
 */
export type TipoMedida = 'soma' | 'contagem' | 'media' | 'taxa' | 'soma-taxas' | 'media-taxas' | 'par';

export interface Medida {
  id: string;
  rotulo: string;
  tipo: TipoMedida;
  unidade: Unidade;
  /** Só em `par`: nomes dos eixos x e y (as duas medidas). */
  eixos?: { x: string; y: string; unidadeX?: Unidade; unidadeY?: Unidade };
  /** Por que esta medida não responde à pergunta (entra no comentário da regra medida-fora). */
  nota?: string;
}

/** `tempo` tem ordem própria (calendário); `categoria` não tem; `individuo` = um item por cliente, cartão…; `nenhuma` = total. */
export type Natureza = 'tempo' | 'categoria' | 'individuo' | 'nenhuma';

export interface Dimensao {
  id: string;
  rotulo: string;
  natureza: Natureza;
  /** Rótulos como estão no cadastro, com grafias diferentes para a mesma categoria. */
  suja?: true;
  nota?: string;
}

export interface Escolha {
  medida: string;
  dimensao: string;
  grafico: TipoGrafico;
  ordenacao: Ordenacao;
  eixoZero: boolean;
  mostrarContagem: boolean;
}

export type IdRegra =
  | 'medida-fora' | 'dimensao-fora' | 'soma-de-taxas' | 'media-de-taxas' | 'rotulos-sujos' | 'eixo-cortado'
  | 'pizza-muitas-fatias' | 'pizza-sem-todo' | 'linha-sem-ordem' | 'tempo-fora-de-ordem' | 'dois-eixos'
  | 'dispersao-sem-par' | 'par-sem-dispersao' | 'media-sem-contagem' | 'cartao-com-dimensao' | 'grafico-de-um-valor'
  | 'itens-demais' | 'ordenar-pelo-valor' | 'grafico-alternativo';

export interface Pedido {
  id: string;
  numero: number;
  /** Área que pede (nunca pessoa com nome). */
  area: string;
  titulo: string;
  pergunta: string;
  medidas: Medida[];
  dimensoes: Dimensao[];
  graficos: TipoGrafico[];
  /** Medidas e dimensões que respondem à pergunta (as outras disparam medida-fora e dimensao-fora). */
  respondem: { medidas: string[]; dimensoes: string[] };
  recomendado: Escolha;
  /** Por que o gráfico recomendado (vai na dica grafico-alternativo). */
  porQueGrafico: string;
  /** Explicação da escolha recomendada, mostrada depois da entrega. */
  explicacao: string[];
  /** Exemplo negativo contrastado: a escolha que engana e a regra que ela ensina. */
  armadilha: { escolha: Escolha; regra: IdRegra };
}

/** Série de valores, um por rótulo, com a contagem de linhas por trás de cada valor (n do grupo). */
export interface SerieValores { tipo: 'valores'; rotulos: string[]; valores: number[]; contagens: number[] }
/** Série de pares (x, y), um por rótulo: dispersão, tabela de duas medidas e dois eixos. */
export interface SeriePares { tipo: 'pares'; rotulos: string[]; xs: number[]; ys: number[] }
export type Serie = SerieValores | SeriePares;

/** Séries por pedido, com a chave `<medida>|<dimensao>`. */
export type SeriesDosPaineis = Record<string, Record<string, Serie>>;

export type Nivel = 'grave' | 'aviso' | 'dica';
export interface Comentario { regra: IdRegra; nivel: Nivel; texto: string }
export type Veredito = 'bom' | 'ressalvas' | 'refazer';
export interface Critica { veredito: Veredito; comentarios: Comentario[] }

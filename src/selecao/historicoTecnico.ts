/**
 * Histórico do Simulado de entrevista técnica (Centro de Seleção, `#/selecao/entrevista-tecnica`). Módulo folha, sem
 * conteúdo nem geradores: a sincronização, a validação e a transferência do progresso (pacote principal) usam só isto.
 * A lógica do simulado fica em ./simuladoTecnico.ts, carregada com a tela.
 *
 * Cada simulado entregue vira um registro imutável, por id. Mescla = união por id (o mesmo id dos dois lados é o mesmo
 * simulado; para dar o mesmo resultado nos dois sentidos, vale o de maior texto serializado). Na nuvem, uma linha por
 * simulado (`simt:<id>`, com updated_at = fim), então o envio incremental funciona pela data.
 */

export type TipoItemTecnico = 'sql' | 'escolha' | 'tec' | 'apt' | 'case';
export type ResultadoItemTecnico = 'certo' | 'errado' | 'sem-resposta';

export interface ItemDoRegistroTecnico {
  /** chaveDoItem (`caso:d1-03`, `tec:est-valor-p`, `apt:metricas:123:2`, `case:telecom-churn#2`). */
  chave: string;
  tipo: TipoItemTecnico;
  resultado: ResultadoItemTecnico;
  /** Tempo gasto no item, em segundos (inteiro). */
  segundos: number;
}

export interface SimuladoTecnicoRegistro {
  id: string;
  seed: number;
  inicio: string;
  fim: string;
  /** = fim (o registro não muda depois de entregue). */
  updatedAt: string;
  motivo: 'tempo' | 'entrega';
  /** Quantas vezes você pausou (0 = sem pausa). */
  pausas: number;
  /** Feito no celular (SQL trocada por escolha). */
  leve: boolean;
  itens: ItemDoRegistroTecnico[];
}

const TIPOS: readonly string[] = ['sql', 'escolha', 'tec', 'apt', 'case'];
const RESULTADOS: readonly string[] = ['certo', 'errado', 'sem-resposta'];
const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const texto = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const naoNegativo = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;

function itemValido(x: unknown): x is ItemDoRegistroTecnico {
  return objeto(x) && texto(x.chave) && TIPOS.includes(x.tipo as string) && RESULTADOS.includes(x.resultado as string)
    && naoNegativo(x.segundos);
}

/** Registro bem formado com o id esperado (valor salvo, importado ou vindo da nuvem). */
export function simuladoTecnicoValido(id: string, x: unknown): x is SimuladoTecnicoRegistro {
  if (!objeto(x)) return false;
  return x.id === id && naoNegativo(x.seed) && texto(x.inicio) && texto(x.fim) && texto(x.updatedAt)
    && (x.motivo === 'tempo' || x.motivo === 'entrega') && naoNegativo(x.pausas) && typeof x.leve === 'boolean'
    && Array.isArray(x.itens) && x.itens.every(itemValido);
}

const copia = (r: SimuladoTecnicoRegistro): SimuladoTecnicoRegistro => ({ ...r, itens: r.itens.map((i) => ({ ...i })) });

/** União por id; comutativa e idempotente. Ausente dos dois lados = undefined (o campo não aparece). */
export function mergeSimuladosTecnicos(
  a: Record<string, SimuladoTecnicoRegistro> | undefined, b: Record<string, SimuladoTecnicoRegistro> | undefined,
): Record<string, SimuladoTecnicoRegistro> | undefined {
  if (!a && !b) return undefined;
  const out: Record<string, SimuladoTecnicoRegistro> = {};
  for (const k of [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].sort()) {
    const x = a?.[k], y = b?.[k];
    const venc = !x ? y! : !y ? x : JSON.stringify(y) > JSON.stringify(x) ? y : x;
    out[k] = copia(venc);
  }
  return out;
}

/** Registros do mais recente para o mais antigo. */
export const simuladosTecnicosRecentes = (h: Record<string, SimuladoTecnicoRegistro> | undefined): SimuladoTecnicoRegistro[] =>
  Object.values(h ?? {}).sort((a, b) => b.fim.localeCompare(a.fim) || b.id.localeCompare(a.id));

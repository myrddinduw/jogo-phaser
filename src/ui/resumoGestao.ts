/**
 * Resumo para a gestão (E4): depois do acerto nos chefes dos distritos e em algumas missões, quem joga pode escrever
 * até 3 frases — o que achou, quanto (número com unidade) e o que recomenda. O jogo nunca dá nota: mostra uma lista
 * de conferência que a própria pessoa marca, dicas que só descrevem o texto e o resumo-modelo do YAML
 * (`resumo_modelo`). Lógica pura, sem React.
 */

/** Tamanho máximo do texto guardado no progresso. */
export const LIMITE_RESUMO = 600;

/** Lista de conferência, marcada por quem joga depois de enviar. */
export const ITENS_CONFERENCIA = [
  'Tem número com unidade (R$, %, clientes, contas…)?',
  'Diz o impacto para a área?',
  'Recomenda uma ação?',
  'Cabe em 3 frases?',
] as const;

/**
 * Conta frases: cada ".", "!", "?" ou "…" seguido de espaço ou do fim fecha uma; um resto sem pontuação final conta
 * como uma. Ponto de milhar e vírgula decimal ("R$ 5.227,16") não fecham frase, porque vêm colados ao número.
 */
export function contarFrases(texto: string): number {
  const t = texto.trim();
  if (!t) return 0;
  const fins = t.match(/[.!?…]+(?=\s|$)/g)?.length ?? 0;
  return /[.!?…]$/.test(t) ? fins : fins + 1;
}

const NUMERO = /\d+(?:\.\d{3})*(?:,\d+)?/g;

/** Números do texto no formato pt-BR, como aparecem ("6.179,28", "23", "0,15"). */
export const numerosDoTexto = (texto: string): string[] => texto.match(NUMERO) ?? [];

/** Palavras que, logo depois de um número, não dizem o que ele mede ("16 de dezembro", "3 dos 5 lotes"). */
const CONECTIVOS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'as', 'os', 'em', 'no', 'na', 'nos', 'nas',
  'para', 'por', 'com', 'ou', 'que', 'se', 'ao', 'aos', 'à', 'às']);

/**
 * Dica (nunca nota): o texto tem algum número com unidade? Vale moeda antes do número (R$, US$, €), porcentagem
 * depois, ou uma palavra depois do número que não seja conectivo ("17 cadastros", "6 contas", "12 mil reais").
 */
export function temNumeroComUnidade(texto: string): boolean {
  const re = /(R\$|US\$|€)?\s*(\d+(?:\.\d{3})*(?:,\d+)?)\s*(%|[\p{L}]+)?/gu;
  for (const m of texto.matchAll(re)) {
    if (m[1]) return true;
    const depois = m[3]?.toLowerCase();
    if (!depois) continue;
    if (depois === '%') return true;
    if (depois.length >= 2 && !CONECTIVOS.has(depois)) return true;
  }
  return false;
}

export interface DicasDoResumo { frases: number; cabeEm3: boolean; numeroComUnidade: boolean; textos: string[] }

/** O que dá para dizer do texto sem julgar: quantas frases e se há número com unidade. Impacto e ação, só quem escreveu sabe. */
export function dicasDoResumo(texto: string): DicasDoResumo {
  const frases = contarFrases(texto);
  const cabeEm3 = frases > 0 && frases <= 3;
  const numeroComUnidade = temNumeroComUnidade(texto);
  const textos = [
    `Seu resumo tem ${frases} ${frases === 1 ? 'frase' : 'frases'}${cabeEm3 ? '.' : ': a gestão lê até 3 frases.'}`,
    numeroComUnidade ? 'Achei um número com unidade no texto.' : 'Não achei um número com unidade (como "R$ 1.200,00" ou "17 clientes").',
  ];
  return { frases, cabeEm3, numeroComUnidade, textos };
}

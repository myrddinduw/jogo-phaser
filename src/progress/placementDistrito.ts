/**
 * O progresso guarda um só conjunto de conceitos validados por nivelamento (`progress.placement.concepts`), mas cada
 * distrito tem o próprio nivelamento. Refazer o de um distrito troca só os conceitos dele e mantém os dos outros.
 */

/** Conceitos cobertos pelos itens de um nivelamento, na ordem em que aparecem e sem repetir. */
export function conceitosDoNivelamento(itens: { conceitos: string[] }[]): string[] {
  return [...new Set(itens.flatMap((it) => it.conceitos))];
}

/** Conceitos que ficam validados depois do nivelamento de um distrito: os de outros distritos + os validados agora. */
export function juntarNivelamento(atuais: string[], itensDoDistrito: { conceitos: string[] }[], validados: string[]): string[] {
  const doDistrito = new Set(conceitosDoNivelamento(itensDoDistrito));
  return [...new Set([...atuais.filter((c) => !doDistrito.has(c)), ...validados])];
}

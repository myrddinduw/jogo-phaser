/** Texto que as telas passam como partida do editor; no editor ele vira placeholder (cor com contraste ≥ 4,5:1). */
const PARTIDA = /^-- escreva sua consulta aqui\s*$/;
export const PLACEHOLDER_EDITOR = '-- escreva sua consulta aqui';

/** Documento inicial do CodeMirror: vazio quando a tela passou só o comentário de partida. */
export function docInicialDoEditor(initial: string): string {
  return PARTIDA.test(initial) ? '' : initial;
}

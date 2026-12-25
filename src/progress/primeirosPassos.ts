import type { Confianca, Progress } from './model';

/**
 * Primeiros passos (funções puras): cartão de boas-vindas, retomada do nivelamento interrompido e o que muda
 * depois de salvar o nivelamento.
 */

/** Boas-vindas aparecem até o primeiro caso resolvido, ou até quem joga fechar o cartão. */
export function mostrarBoasVindas(p: Progress, fechado: boolean): boolean {
  return !fechado && !Object.values(p.records).some((r) => r.solved);
}

export interface RespostaNivelamento { escolha: number; confianca: Confianca; correto: boolean }
/** O que fica guardado (por distrito) para retomar um nivelamento interrompido. */
export interface RetomadaGuardada { ids: string[]; respostas: RespostaNivelamento[] }

const respostaValida = (r: unknown): r is RespostaNivelamento => {
  const x = r as RespostaNivelamento;
  return !!x && Number.isInteger(x.escolha) && x.escolha >= 0 && [0, 1, 2].includes(x.confianca) && typeof x.correto === 'boolean';
};

/**
 * Respostas a retomar, ou null: texto ausente ou ilegível, itens do nivelamento diferentes dos guardados (o conteúdo
 * mudou), nenhuma resposta ou resposta malformada. Com todas respondidas, a tela vai direto ao resultado.
 */
export function lerRetomada(texto: string | null, itens: { id: string }[]): RespostaNivelamento[] | null {
  if (!texto) return null;
  let g: RetomadaGuardada;
  try { g = JSON.parse(texto) as RetomadaGuardada; } catch { return null; }
  if (!g || !Array.isArray(g.ids) || !Array.isArray(g.respostas)) return null;
  if (g.ids.length !== itens.length || g.ids.some((id, k) => id !== itens[k].id)) return null;
  if (g.respostas.length === 0 || g.respostas.length > itens.length || !g.respostas.every(respostaValida)) return null;
  return g.respostas;
}

/**
 * Onde a tela do nivelamento abre: com todas as perguntas respondidas (e o resultado ainda não salvo), direto no
 * resultado (i = total); senão na apresentação (i = -1), que oferece continuar se houver respostas guardadas.
 */
export function inicioDoNivelamento(retomada: RespostaNivelamento[] | null, total: number): { i: number; respostas: RespostaNivelamento[] } {
  if (retomada && total > 0 && retomada.length >= total) return { i: total, respostas: retomada };
  return { i: -1, respostas: [] };
}

const SUFIXO = 'viram treino opcional (o caso-chefe 🎯 continua valendo para abrir o próximo distrito).';

/** O que mudou ao salvar: conceitos validados antes e depois (de todos os distritos). */
export function textoMudancaNivelamento(antes: string[], depois: string[]): string {
  const novos = depois.filter((k) => !antes.includes(k)).length;
  const saiu = antes.filter((k) => !depois.includes(k)).length;
  if (novos > 0) {
    return novos === 1 ? `1 conceito marcado como dominado: os casos dele ${SUFIXO}` : `${novos} conceitos marcados como dominados: os casos deles ${SUFIXO}`;
  }
  if (saiu > 0) {
    return `Nenhum conceito novo marcado como dominado; ${saiu === 1 ? '1 deixou' : `${saiu} deixaram`} de valer pelo nivelamento e volta${saiu === 1 ? '' : 'm'} a depender dos casos.`;
  }
  return 'Nenhum conceito novo marcado como dominado: os casos continuam ensinando.';
}

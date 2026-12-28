/**
 * Revisão de código de colega: decisões puras das telas (lista em #/revisao-codigo, seção da Home e cabeçalho do
 * caso). Os casos r-NN vivem fora de allCases(); a tela de caso é a de sempre (CaseScreen) com o RevisarChallenge.
 */
import { allRevisaoCodigo } from '../../content/index';
import type { Case } from '../../content/schema';
import { stars, type Progress } from '../../progress/model';

export const NOME_DA_REVISAO_CODIGO = 'Revisão de código';
export const TEXTO_DA_REVISAO_CODIGO = 'Colegas de outras áreas mandam consultas para você revisar antes de irem para '
  + 'a diretoria. Toque nas linhas com problema e escolha o comentário de revisão certo para cada uma: JOIN que duplica, '
  + 'filtro no lugar errado, média das médias, COUNT que pula NULL e outros erros que passam despercebidos. '
  + 'Não abre andar novo: é treino à parte, e funciona no celular.';

export interface ItemDaRevisaoCodigo {
  id: string; ordem: number; titulo: string; colega: string;
  /** Quantas linhas com problema a consulta tem (a tela não mostra antes de você achar). */
  linhas: number;
  estrelas: 0 | 1 | 2 | 3;
}

export function resumoDaRevisaoCodigo(p: Progress, casos: Case[]): { itens: ItemDaRevisaoCodigo[]; resolvidos: number; total: number } {
  const itens = [...casos].sort((a, b) => a.ordem - b.ordem).map((c) => ({
    id: c.id, ordem: c.ordem, titulo: c.titulo, colega: c.revisao?.colega ?? '', linhas: c.revisao?.linhas.length ?? 0,
    estrelas: stars(p.records[c.id]),
  }));
  return { itens, resolvidos: itens.filter((i) => i.estrelas > 0).length, total: itens.length };
}

/** Linha acima do título do caso, no lugar de "Distrito N · Caso N". */
export function cabecalhoDaRevisaoCodigo(c: Pick<Case, 'ordem' | 'revisao'>): string {
  return `📝 ${NOME_DA_REVISAO_CODIGO} · ${c.revisao?.colega ?? 'colega'} · Caso ${c.ordem} de ${allRevisaoCodigo().length}`;
}

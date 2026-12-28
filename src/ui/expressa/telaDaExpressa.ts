/**
 * Trilha expressa de entrevista: decisões puras das telas (lista em #/expressa, seção da Home e cabeçalho do caso).
 * Os casos x-NN vivem fora de allCases(); a tela de caso é a de sempre (CaseScreen).
 */
import { allCases, allExpressa, allMissoes, allRevisaoCodigo, conceptCard } from '../../content/index';
import { ehIdDaExpressa } from '../../content/expressa';
import { ehIdDeRevisaoCodigo } from '../../content/revisaoCodigo';
import { isMobileFriendly, type Case } from '../../content/schema';
import { stars, type Progress } from '../../progress/model';

export const NOME_DA_EXPRESSA = 'Trilha expressa de entrevista';
export const TEXTO_DA_EXPRESSA = 'O que mais cai em teste técnico de SQL para estágio em dados: funções de janela '
  + '(ROW_NUMBER, RANK, LAG, soma acumulada, média móvel), CTE em dois passos, datas por mês e top N por grupo. '
  + 'Tudo com as tabelas do banco de treinamento. Não abre andar novo: é treino à parte.';

export interface ItemDaExpressa {
  id: string; ordem: number; titulo: string;
  /** Títulos dos cartões de conceito do caso, separados por " · ". */
  temas: string;
  estrelas: 0 | 1 | 2 | 3;
  /** No celular (modo leve), o caso pede consulta e fica para o computador. */
  paraComputador: boolean;
}

export function resumoDaExpressa(p: Progress, casos: Case[], light: boolean): { itens: ItemDaExpressa[]; resolvidos: number; total: number } {
  const itens = [...casos].sort((a, b) => a.ordem - b.ordem).map((c) => ({
    id: c.id, ordem: c.ordem, titulo: c.titulo,
    temas: c.conceitos.map((k) => conceptCard(k)?.titulo ?? k).join(' · '),
    estrelas: stars(p.records[c.id]),
    paraComputador: light && !isMobileFriendly(c),
  }));
  return { itens, resolvidos: itens.filter((i) => i.estrelas > 0).length, total: itens.length };
}

/** Linha acima do título do caso, no lugar de "Distrito N · Caso N". */
export function cabecalhoDaExpressa(c: Pick<Case, 'ordem'>): string {
  return `📌 ${NOME_DA_EXPRESSA} · Caso ${c.ordem} de ${allExpressa().length}`;
}

/** Lista em que o "Próximo caso →" procura o seguinte: a da trilha do caso (expressa, revisão de código, missões ou distritos). */
export function listaDoCaso(c: Pick<Case, 'id' | 'missao'>): Case[] {
  if (c.missao) return allMissoes();
  if (ehIdDeRevisaoCodigo(c.id)) return allRevisaoCodigo();
  return ehIdDaExpressa(c.id) ? allExpressa() : allCases();
}

/**
 * Correção da revisão de código (tipo `revisar`), lógica pura. Regras:
 * 1. Marcar: quem joga marca linhas e confere. Cada linha com problema marcada vale (fica achada, não volta a contar);
 *    cada linha certa marcada conta como um erro (entrega errada) e fica riscada. A mensagem diz quantas ainda faltam;
 *    conferir de novo só com linhas novas marcadas.
 * 2. Comentar: achadas todas, cada linha pede o comentário de revisão certo entre 3 ou 4. Comentário errado conta como
 *    erro e mostra o "por que"; na MAX_TENTATIVAS_ESCOLHA-ésima escolha errada da mesma linha o certo aparece (como nas
 *    outras escolhas) e a revisão segue. Com todas as linhas comentadas, o caso está resolvido.
 * Tolerância: a das escolhas e do toque na linha (errosToleradosDoDesafio = 0), então cada erro conta nas estrelas
 * como nos outros tipos (1 ou 2 erros: −1 ★; 3 ou mais: −2 ★; dica: −1 ★ cada, até 2; mínimo 1 ★).
 */
import type { LinhaComProblema } from '../../content/schema';
import { MAX_TENTATIVAS_ESCOLHA } from '../logic';

export interface ResultadoMarcacao { achadas: number[]; enganos: number[]; faltam: number }

/** `problemas`: linhas com problema; `marcadas`: as marcadas nesta conferência; `jaAchadas`: achadas antes. */
export function conferirMarcacao(problemas: number[], marcadas: number[], jaAchadas: number[] = []): ResultadoMarcacao {
  const ordem = [...new Set(marcadas)].sort((a, b) => a - b);
  const achadas = ordem.filter((l) => problemas.includes(l) && !jaAchadas.includes(l));
  const enganos = ordem.filter((l) => !problemas.includes(l));
  const faltam = problemas.filter((l) => !jaAchadas.includes(l) && !achadas.includes(l)).length;
  return { achadas, enganos, faltam };
}

const lista = (ns: number[]) => (ns.length === 1 ? String(ns[0]) : `${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`);

export function textoDaMarcacao(r: ResultadoMarcacao): string {
  const partes: string[] = [];
  if (r.achadas.length === 1) partes.push(`A linha ${r.achadas[0]} tem problema.`);
  else if (r.achadas.length > 1) partes.push(`As linhas ${lista(r.achadas)} têm problema.`);
  if (r.enganos.length === 1) partes.push(`A linha ${r.enganos[0]} está certa: marcar linha certa conta como erro.`);
  else if (r.enganos.length > 1) partes.push(`As linhas ${lista(r.enganos)} estão certas: marcar linha certa conta como erro.`);
  if (r.faltam === 0) partes.push('Você achou todas as linhas com problema. Agora escolha o comentário de revisão de cada uma.');
  else partes.push(`Ainda ${r.faltam === 1 ? 'falta 1 linha' : `faltam ${r.faltam} linhas`} com problema.`);
  return partes.join(' ');
}

/** `errosAntes`: escolhas erradas já feitas nesta linha. */
export function conferirComentario(l: Pick<LinhaComProblema, 'resposta' | 'porQue'>, escolhida: number, errosAntes: number): { certo: boolean; revelar: boolean; porQue: string | null } {
  if (escolhida === l.resposta) return { certo: true, revelar: false, porQue: null };
  return { certo: false, revelar: errosAntes + 1 >= MAX_TENTATIVAS_ESCOLHA, porQue: l.porQue[escolhida] ?? null };
}

/** Semente da ordem dos comentários de uma linha na tela (ordemDasOpcoes): "r-04:L6". */
export const idDoComentario = (caseId: string, linha: number): string => `${caseId}:L${linha}`;

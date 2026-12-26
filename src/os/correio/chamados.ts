/**
 * Chamados do Portal no Correio (lógica pura): cada missão de dados é um chamado da área que pediu. A missão não é
 * jogada no Correio: o chamado leva ao Pipeline.
 */
import type { Ambiente, Case } from '../../content/schema';
import { stars, type Progress } from '../../progress/model';
import { primeiraFrase } from './caixa';

export interface Chamado {
  missaoId: string; chamado: string; remetente: string; ambiente: Ambiente; assunto: string;
  previa: string; estado: 'novo' | 'resolvido'; estrelas: 0 | 1 | 2 | 3;
}

/** Os chamados, na ordem das missões; `abertas` = missoesAbertas (trancado → nenhum chamado). */
export function chamadosDoCorreio(p: Progress, missoes: Case[], abertas: boolean): Chamado[] {
  if (!abertas) return [];
  return missoes
    .filter((m): m is Case & { missao: NonNullable<Case['missao']> } => !!m.missao)
    .sort((a, b) => a.ordem - b.ordem)
    .map((m) => {
      const r = p.records[m.id];
      return {
        missaoId: m.id, chamado: m.missao.chamado, remetente: m.missao.remetente, ambiente: m.missao.ambiente,
        assunto: m.titulo, previa: primeiraFrase(m.historia), estado: r?.solved ? 'resolvido' : 'novo',
        estrelas: r?.solved ? stars(r) : 0,
      };
    });
}

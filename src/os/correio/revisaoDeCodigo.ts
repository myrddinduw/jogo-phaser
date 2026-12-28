import type { Case } from '../../content/schema';
import { stars, type Progress } from '../../progress/model';
import { primeiraFrase } from './caixa';

/**
 * Pasta "Revisão de código" do Correio (lógica pura): cada caso r-NN é um e-mail de colega de uma área pedindo a
 * revisão de uma consulta. Não entra na Caixa de entrada nem nas contagens por andar (não é caso de andar).
 */
export interface EmailDeRevisao {
  caseId: string; remetente: string; assunto: string; previa: string; estado: 'novo' | 'resolvido'; estrelas: 0 | 1 | 2 | 3;
  conceitos: string[]; dificuldade: number; minutos: number;
}

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function emailsDaRevisaoCodigo(p: Progress, casos: Case[]): EmailDeRevisao[] {
  return [...casos].sort((a, b) => a.ordem - b.ordem).map((c) => {
    const r = p.records[c.id];
    return {
      caseId: c.id, remetente: maiuscula(c.revisao?.colega ?? 'colega'), assunto: `Revisão: ${c.titulo}`,
      previa: primeiraFrase(c.historia), estado: r?.solved ? 'resolvido' : 'novo', estrelas: r?.solved ? stars(r) : 0,
      conceitos: [...c.conceitos], dificuldade: c.dificuldade, minutos: c.minutos,
    };
  });
}

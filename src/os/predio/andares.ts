import type { Case } from '../../content/schema';
import { DISTRICTS } from '../../map/districts';
import { avisosDoMapa } from '../../progress/desbloqueio';
import { consolidatedDistricts, isDistrictUnlocked, masteredConcepts, type Progress } from '../../progress/model';

/** Em obras: andar sem casos ainda (o conteúdo chega depois). */
export type EstadoAndar = 'aberto' | 'trancado' | 'em-obras';
export interface Andar {
  numero: number; nome: string; area: string; tema: string; chefe: string; estado: EstadoAndar;
  conceitos: number; conceitosDominados: number; casos: number; resolvidos: number; consolidado: boolean;
  /** O que falta para abrir (textoComoAbrir, via avisosDoMapa); null se aberto ou em obras. */
  comoAbrir: string | null;
}

/**
 * Os 13 andares do Prédio Aurora (um por distrito, do 1 ao 13), com as mesmas regras do mapa do site:
 * isDistrictUnlocked para abrir, avisosDoMapa para o que falta e consolidatedDistricts para o selo 🏅.
 */
export function andaresDoPredio(p: Progress, cases: Case[]): Andar[] {
  const dominados = masteredConcepts(p, cases);
  const consolidados = consolidatedDistricts(p, cases);
  const avisos = avisosDoMapa(p, cases);
  return DISTRICTS.map((d) => {
    const doAndar = cases.filter((c) => c.distrito === d.numero);
    const conceitos = [...new Set(doAndar.flatMap((c) => c.conceitos))];
    const estado: EstadoAndar = doAndar.length === 0 ? 'em-obras' : isDistrictUnlocked(d.numero, p, cases) ? 'aberto' : 'trancado';
    return {
      numero: d.numero, nome: d.nome, area: d.area, tema: d.tema, chefe: d.chefe, estado,
      conceitos: conceitos.length,
      conceitosDominados: conceitos.filter((k) => dominados.has(k)).length,
      casos: doAndar.length,
      resolvidos: doAndar.filter((c) => p.records[c.id]?.solved).length,
      consolidado: consolidados.has(d.numero),
      comoAbrir: estado === 'trancado' ? avisos.get(d.numero) ?? null : null,
    };
  });
}

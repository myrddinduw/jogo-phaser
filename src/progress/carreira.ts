import type { Case } from '../content/schema';
import { comoAbrirDistrito, type ComoAbrir } from './desbloqueio';
import { isDistrictUnlocked, registrarCartaoTecnico, tecId, type Progress } from './model';

/**
 * Carreira no AuroraOS (spec do computador do banco, seção 6). Fase e cargo são calculados do progresso, nunca
 * guardados: o progresso antigo, a sincronização e o código DD1. continuam iguais. O único dado novo é
 * `promocoesVistas` (as conversas de promoção que quem joga já viu).
 */
export type Fase = 1 | 2 | 3 | 4 | 5 | 6;
export interface DefFase { fase: Fase; cargo: string; selo: string; abreComDistrito: number | null }

export const FASES: readonly DefFase[] = [
  { fase: 1, cargo: 'Estágio em Dados', selo: 'TREINAMENTO', abreComDistrito: null },
  { fase: 2, cargo: 'Estágio em Dados', selo: 'HOMOLOGAÇÃO', abreComDistrito: 3 },
  { fase: 3, cargo: 'Analista de Dados Júnior', selo: 'PORTAL DE DADOS', abreComDistrito: 4 },
  { fase: 4, cargo: 'Analista de Dados Júnior', selo: 'PORTAL DE DADOS', abreComDistrito: 6 },
  { fase: 5, cargo: 'Analista de Dados Pleno', selo: 'PRODUÇÃO SOMENTE LEITURA', abreComDistrito: 10 },
  { fase: 6, cargo: 'Cientista de Dados Pleno', selo: 'PRODUÇÃO SOMENTE LEITURA', abreComDistrito: 12 },
];

export type IdPromocao = 'promocao-1' | 'promocao-2';
export const PROMOCOES: readonly { id: IdPromocao; aoChegarNaFase: Fase }[] = [
  { id: 'promocao-1', aoChegarNaFase: 3 },
  { id: 'promocao-2', aoChegarNaFase: 5 },
];

/**
 * A maior fase em que o distrito que a abre está aberto, ela e todas as anteriores: para no primeiro distrito
 * fechado, então a fase não pula (D3 dominado sem a fase 2 completa continua na fase 1).
 */
export function faseDaCarreira(p: Progress, cases: Case[]): Fase {
  let fase: Fase = 1;
  for (const f of FASES) {
    if (f.abreComDistrito !== null && !isDistrictUnlocked(f.abreComDistrito, p, cases)) break;
    fase = f.fase;
  }
  return fase;
}

/** A primeira promoção já alcançada (pela fase) que quem joga ainda não viu; null se não há. */
export function promocaoPendente(p: Progress, cases: Case[]): IdPromocao | null {
  const fase = faseDaCarreira(p, cases);
  const vistas = new Set(p.promocoesVistas ?? []);
  return PROMOCOES.find((x) => x.aoChegarNaFase <= fase && !vistas.has(x.id))?.id ?? null;
}

export interface EstadoCarreira { fase: Fase; cargo: string; selo: string; promocaoPendente: IdPromocao | null; proxima: ComoAbrir | null }

export function estadoDaCarreira(p: Progress, cases: Case[]): EstadoCarreira {
  const fase = faseDaCarreira(p, cases);
  const def = FASES[fase - 1];
  const seguinte = FASES[fase];
  return {
    fase, cargo: def.cargo, selo: def.selo,
    promocaoPendente: promocaoPendente(p, cases),
    proxima: seguinte?.abreComDistrito != null ? comoAbrirDistrito(seguinte.abreComDistrito, p, cases) : null,
  };
}

/**
 * Fim da conversa de promoção (cerimônia, sem reprovação): marca a promoção como vista e põe na revisão espaçada só
 * os cartões técnicos que ainda não têm item de revisão (os que já estão seguem como estão). Chamada de novo, não
 * muda nada (devolve o mesmo objeto).
 */
export function concluirPromocao(p: Progress, id: IdPromocao, cartoesTecnicos: string[], now: Date): Progress {
  let out = p;
  for (const c of new Set(cartoesTecnicos)) if (!out.reviews[tecId(c)]) out = registrarCartaoTecnico(out, c, false, now);
  if (!(p.promocoesVistas ?? []).includes(id)) out = { ...out, promocoesVistas: [...new Set([...p.promocoesVistas ?? [], id])].sort() };
  return out;
}

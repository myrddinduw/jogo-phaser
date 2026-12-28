import type { Case } from '../content/schema';
import { comoAbrirDistrito, textoComoAbrir, type ComoAbrir } from './desbloqueio';
import { isDistrictUnlocked, registrarCartaoTecnico, tecId, type Progress } from './model';

/**
 * Carreira no AuroraOS (spec do computador do banco, seção 6). Fase e cargo são calculados do progresso, nunca
 * guardados: o progresso antigo, a sincronização e o código DD1. continuam iguais. O único dado novo é
 * `promocoesVistas` (as conversas de promoção que quem joga já viu).
 */
export type Fase = 1 | 2 | 3 | 4 | 5 | 6;
/**
 * `selo` é o ambiente em que quem joga trabalha: TREINAMENTO (sandbox), HOMOLOGAÇÃO e PRODUÇÃO · LEITURA (produção
 * somente leitura). O Portal de Dados é um aplicativo, não um ambiente. `passagem` é o que acontece ao chegar na fase
 * (null quando o cargo não muda): a primeira é a efetivação (sai do estágio); a fase 6 é mudança de trilha, não promoção.
 */
export interface DefFase { fase: Fase; cargo: string; selo: string; abreComDistrito: number | null; passagem: string | null }

export const FASES: readonly DefFase[] = [
  { fase: 1, cargo: 'Estágio em Dados', selo: 'TREINAMENTO', abreComDistrito: null, passagem: null },
  { fase: 2, cargo: 'Estágio em Dados', selo: 'HOMOLOGAÇÃO', abreComDistrito: 3, passagem: null },
  { fase: 3, cargo: 'Analista de Dados Júnior', selo: 'PRODUÇÃO · LEITURA', abreComDistrito: 4,
    passagem: 'Efetivação: você sai do estágio e passa a Analista de Dados Júnior.' },
  { fase: 4, cargo: 'Analista de Dados Júnior', selo: 'PRODUÇÃO · LEITURA', abreComDistrito: 6, passagem: null },
  { fase: 5, cargo: 'Analista de Dados Pleno', selo: 'PRODUÇÃO · LEITURA', abreComDistrito: 10,
    passagem: 'Promoção: de Analista de Dados Júnior a Analista de Dados Pleno.' },
  { fase: 6, cargo: 'Cientista de Dados Pleno', selo: 'PRODUÇÃO · LEITURA', abreComDistrito: 12,
    passagem: 'Mudança de trilha: de Analista de Dados Pleno a Cientista de Dados Pleno.' },
];

/** A última passagem de carreira até a fase (a da própria fase ou a mais recente antes dela); null no estágio. */
export function passagemDaFase(fase: Fase): string | null {
  return FASES.slice(0, fase).reduce<string | null>((ultima, f) => f.passagem ?? ultima, null);
}

/** Ids guardados no progresso (não renomeie): promocao-1 é a efetivação; promocao-2, a promoção a Pleno. */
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

/** Fase em que o Portal de Dados (missões de dados) abre: D3 dominado e d3-18 resolvido, com as fases anteriores. */
export const FASE_DAS_MISSOES: Fase = 3;

/**
 * Desbloqueio único das missões, no site, no celular e no AuroraOS: pela fase da carreira, sem depender da conversa
 * de promoção ter sido vista.
 */
export function missoesAbertas(p: Progress, cases: Case[]): boolean {
  return faseDaCarreira(p, cases) >= FASE_DAS_MISSOES;
}

/**
 * O que falta para abrir o Portal de Dados (para links diretos antes da promoção). Fechado: o texto do primeiro
 * distrito que falta entre os que abrem as fases até a das missões (normalmente o D4, pelo D3; se a fase 2 ainda não
 * veio, o D3, pelo D2), com o Portal de Dados no lugar do nome do distrito.
 */
export function comoAbrirMissoes(p: Progress, cases: Case[]): { aberto: boolean; texto: string; fracao: number } {
  if (missoesAbertas(p, cases)) return { aberto: true, texto: 'O Portal de Dados está aberto.', fracao: 1 };
  for (const f of FASES) {
    if (f.abreComDistrito === null || f.fase > FASE_DAS_MISSOES) continue;
    const info = comoAbrirDistrito(f.abreComDistrito, p, cases);
    if (info && !info.aberto) return { aberto: false, texto: textoComoAbrir(info, { nome: 'Portal de Dados', feminino: false }), fracao: info.fracao };
  }
  // Inalcançável com o conteúdo atual (fase < 3 implica um distrito fechado acima); por garantia, nunca "aberto".
  return { aberto: false, texto: 'Para abrir o Portal de Dados: chegue a Analista de Dados Júnior.', fracao: 0 };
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

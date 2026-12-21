/**
 * Parte leve da Sala de Testes (sem geradores de questão): ids `apt:`, acerto recente, ponto fraco, estatística por
 * semana e o item da Trilha para a Sessão de hoje. Separada de simulado.ts (que reexporta tudo) para o pacote
 * principal usar sem carregar os geradores.
 */
import { CATEGORIAS } from './categorias';
import type { CategoriaAptidao } from './types';
import { addDays, localDay, type Progress } from '../progress/model';

export const aptId = (c: CategoriaAptidao): string => `apt:${c}`;
export function categoriaDeAptId(id: string): CategoriaAptidao | null {
  if (!id.startsWith('apt:')) return null;
  const c = id.slice(4) as CategoriaAptidao;
  return CATEGORIAS.includes(c) ? c : null;
}


/** Mínimo de respostas na janela para a categoria contar como ponto fraco. */
export const MIN_RESPOSTAS_PONTO_FRACO = 3;
export interface AcertoCategoria { respostas: number; acertos: number; taxa: number | null }

const eventosApt = (p: Progress) => p.events.filter((e) => e.modo === 'aptidao' && (CATEGORIAS as string[]).includes(e.tipo));

/** Acerto por categoria nos últimos 7 dias (hoje incluído), pelos eventos modo 'aptidao'. */
export function acertoRecente(p: Progress, hoje: string): Record<CategoriaAptidao, AcertoCategoria> {
  const desde = addDays(hoje, -6);
  const out = Object.fromEntries(CATEGORIAS.map((c) => [c, { respostas: 0, acertos: 0, taxa: null }])) as Record<CategoriaAptidao, AcertoCategoria>;
  for (const e of eventosApt(p)) {
    const d = localDay(new Date(e.at));
    if (d < desde || d > hoje) continue;
    const a = out[e.tipo as CategoriaAptidao];
    a.respostas++;
    if (e.correto) a.acertos++;
  }
  for (const a of Object.values(out)) a.taxa = a.respostas ? a.acertos / a.respostas : null;
  return out;
}

/** Categoria com pior acerto nos últimos 7 dias (mínimo de respostas); empate → a menos treinada; sem dados → null. */
export function pontoFraco(p: Progress, hoje: string): CategoriaAptidao | null {
  const a = acertoRecente(p, hoje);
  const cands = CATEGORIAS.filter((c) => a[c].respostas >= MIN_RESPOSTAS_PONTO_FRACO);
  if (!cands.length) return null;
  return [...cands].sort((x, y) => a[x].taxa! - a[y].taxa! || a[x].respostas - a[y].respostas || CATEGORIAS.indexOf(x) - CATEGORIAS.indexOf(y))[0];
}

export interface SemanaCategoria { semana: string; respostas: number; acertos: number; taxa: number; tempoMedio: number }

/** Segunda-feira da semana de um dia (YYYY-MM-DD). */
function segundaDa(dia: string): string {
  const [y, m, d] = dia.split('-').map(Number);
  const dow = new Date(y, m - 1, d, 12).getDay(); // 0 = domingo
  return addDays(dia, -((dow + 6) % 7));
}

/** Para o Perfil: por categoria, acerto e tempo médio (s) por semana (começando na segunda), da mais antiga à mais nova. */
export function estatisticaSemanal(p: Progress): Record<CategoriaAptidao, SemanaCategoria[]> {
  const acc = new Map<string, { respostas: number; acertos: number; segundos: number }>();
  for (const e of eventosApt(p)) {
    const k = `${e.tipo}|${segundaDa(localDay(new Date(e.at)))}`;
    const v = acc.get(k) ?? { respostas: 0, acertos: 0, segundos: 0 };
    v.respostas++; if (e.correto) v.acertos++; v.segundos += e.segundos;
    acc.set(k, v);
  }
  const out = Object.fromEntries(CATEGORIAS.map((c) => [c, [] as SemanaCategoria[]])) as Record<CategoriaAptidao, SemanaCategoria[]>;
  for (const [k, v] of acc) {
    const [c, semana] = k.split('|') as [CategoriaAptidao, string];
    out[c].push({ semana, respostas: v.respostas, acertos: v.acertos, taxa: v.acertos / v.respostas, tempoMedio: v.segundos / v.respostas });
  }
  for (const c of CATEGORIAS) out[c].sort((a, b) => a.semana.localeCompare(b.semana));
  return out;
}

export type ItemTrilha =
  | { tipo: 'revisao'; itemId: string; categoria: CategoriaAptidao }
  | { tipo: 'treino'; categoria: CategoriaAptidao; motivo: 'ponto-fraco' | 'menos-treinada'; href: string };

/**
 * Para a Sessão de hoje: 1 item da Trilha. Uma revisão `apt:` vencida (a mais antiga); senão o treino do ponto
 * fraco; sem dados para isso, o treino da categoria menos treinada na semana.
 * (Revisões `tec:` da Sala de Entrevista ficam com quem integra, pois a tela delas é outra.)
 */
export function itemDaTrilha(p: Progress, hoje: string): ItemTrilha {
  const vencida = Object.values(p.reviews)
    .filter((r) => !r.done && r.due <= hoje && categoriaDeAptId(r.caseId))
    .sort((a, b) => a.due.localeCompare(b.due) || a.caseId.localeCompare(b.caseId))[0];
  if (vencida) return { tipo: 'revisao', itemId: vencida.caseId, categoria: categoriaDeAptId(vencida.caseId)! };
  const fraco = pontoFraco(p, hoje);
  if (fraco) return { tipo: 'treino', categoria: fraco, motivo: 'ponto-fraco', href: `#/selecao/treino/${fraco}` };
  const a = acertoRecente(p, hoje);
  const menos = [...CATEGORIAS].sort((x, y) => a[x].respostas - a[y].respostas || CATEGORIAS.indexOf(x) - CATEGORIAS.indexOf(y))[0];
  return { tipo: 'treino', categoria: menos, motivo: 'menos-treinada', href: `#/selecao/treino/${menos}` };
}

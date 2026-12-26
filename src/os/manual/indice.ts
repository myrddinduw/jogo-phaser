import type { ConceptCard } from '../../content/concepts';

/** Cartões agrupados por andar (crescente), mantendo a ordem do arquivo dentro de cada andar. */
export function cartoesPorAndar(cards: ConceptCard[]): { andar: number; cartoes: ConceptCard[] }[] {
  const m = new Map<number, ConceptCard[]>();
  for (const c of cards) m.set(c.distrito, [...(m.get(c.distrito) ?? []), c]);
  return [...m].sort(([a], [b]) => a - b).map(([andar, cartoes]) => ({ andar, cartoes }));
}

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Busca por id, título e resumo, sem acento e sem caixa. Termo vazio devolve todos. */
export function buscarCartoes(cards: ConceptCard[], termo: string): ConceptCard[] {
  const t = normal(termo);
  if (!t) return cards;
  return cards.filter((c) => [c.id, c.titulo, c.resumo].some((x) => normal(x).includes(t)));
}

import { describe, expect, it } from 'vitest';
import { allConceptCards } from '../../src/content';
import { buscarCartoes, cartoesPorAndar } from '../../src/os/manual/indice';

describe('Manual do Analista: índice', () => {
  it('cartões agrupados por andar na ordem do arquivo', () => {
    const cards = allConceptCards();
    const grupos = cartoesPorAndar(cards);
    expect(grupos.map((g) => g.andar)).toEqual([...new Set(cards.map((c) => c.distrito))].sort((a, b) => a - b));
    for (const g of grupos) expect(g.cartoes.map((c) => c.id)).toEqual(cards.filter((c) => c.distrito === g.andar).map((c) => c.id));
    expect(grupos.flatMap((g) => g.cartoes)).toHaveLength(cards.length);
    // Ordem do arquivo, mesmo com os andares embaralhados na entrada.
    const invertido = cartoesPorAndar([...cards].reverse().sort((a, b) => b.distrito - a.distrito));
    expect(invertido[0].andar).toBe(1);
  });

  it('busca acha "left join" sem caixa e "anti" pelo id', () => {
    const cards = allConceptCards();
    expect(buscarCartoes(cards, 'LEFT join').map((c) => c.id)).toContain('left-join');
    expect(buscarCartoes(cards, 'anti').map((c) => c.id)).toContain('anti-join');
    expect(buscarCartoes(cards, 'nao e zero').map((c) => c.id)).toContain('null-logica');
    expect(buscarCartoes(cards, '   ')).toHaveLength(cards.length);
    expect(buscarCartoes(cards, 'xyzzy-nada')).toHaveLength(0);
  });
});

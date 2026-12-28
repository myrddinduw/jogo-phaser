import { describe, expect, it } from 'vitest';
import { cartoesTecnicos, perguntasComportamentais } from '../../src/selecao/entrevista';
import { perguntasDoRoteiro, ROTEIROS } from '../../src/os/promocao/roteiro';
import { PROMOCOES } from '../../src/progress/carreira';

describe('conversa de promoção', () => {
  it('roteiros: cartões e pergunta existem no conteúdo e somam de 3 a 5 perguntas', () => {
    const tec = new Set(cartoesTecnicos().map((c) => c.id));
    const comp = new Set(perguntasComportamentais().map((q) => q.id));
    expect(Object.keys(ROTEIROS).sort()).toEqual(PROMOCOES.map((x) => x.id).sort());
    for (const r of Object.values(ROTEIROS)) {
      for (const id of r.cartoesTecnicos) expect(tec.has(id), `${r.id}: cartão ${id}`).toBe(true);
      expect(comp.has(r.comportamental), `${r.id}: pergunta ${r.comportamental}`).toBe(true);
      const perguntas = perguntasDoRoteiro(r);
      expect(perguntas.length).toBeGreaterThanOrEqual(3);
      expect(perguntas.length).toBeLessThanOrEqual(5);
      for (const q of perguntas) expect(q.texto.trim().length).toBeGreaterThan(10);
      expect(perguntas.at(-1)!.tipo).toBe('comportamental');
    }
  });
  it('promocao-1 é a efetivação (sai do estágio), sem citar lei nem prazo', () => {
    const r = ROTEIROS['promocao-1'];
    expect(r.titulo).toBe('Conversa de efetivação: Analista de Dados Júnior');
    expect(r.fim).toBe('Efetivação concluída: agora seu cargo é Analista de Dados Júnior 🎉');
    expect(`${r.titulo} ${r.fim} ${r.anuncio}`).not.toMatch(/promo/i);
    expect(ROTEIROS['promocao-2'].titulo).toBe('Conversa de promoção: Analista de Dados Pleno');
    expect(ROTEIROS['promocao-2'].fim).toBe('Parabéns: agora seu cargo é Analista de Dados Pleno 🎉');
    for (const x of Object.values(ROTEIROS)) expect(`${x.titulo} ${x.fim} ${x.anuncio}`).not.toMatch(/\blei\b|\d|\bano|\bmes|prazo/i);
  });

  it('promocao-1 anuncia o Portal aberto, sem "em breve"', () => {
    const r = ROTEIROS['promocao-1'];
    expect(r.novoCargo).toBe('Analista de Dados Júnior');
    expect(r.cartoesTecnicos).toEqual(['sql-tipos-join', 'sql-left-join-where', 'sql-where-having', 'sql-count']);
    expect(r.comportamental).toBe('por-que-dados');
    expect(r.anuncio).toBe('O Portal de Dados abriu: lá você pede acesso a dados e atende os chamados das áreas.');
    expect(ROTEIROS['promocao-2']).toMatchObject({
      novoCargo: 'Analista de Dados Pleno', cartoesTecnicos: ['est-media-mediana', 'py-groupby', 'py-merge'],
      comportamental: 'aprender-rapido', anuncio: 'Novas responsabilidades em breve.',
    });
    expect(r.anuncio).not.toMatch(/em breve/);
  });
});

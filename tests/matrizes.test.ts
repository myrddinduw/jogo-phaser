import { describe, expect, it } from 'vitest';
import { gerar, gerarModelo, satisfaz, ATRIBUTOS, type Celula } from '../src/aptidao/matrizes';
import type { Dificuldade } from '../src/aptidao/types';

const DIFS: Dificuldade[] = [1, 2, 3];
const SEMENTES = 1000;

const chave = (c: Celula) => JSON.stringify(c);
const diferencas = (a: Celula, b: Celula) => ATRIBUTOS.filter((k) => a[k] !== b[k]);

describe('matrizes: modelo de atributos', () => {
  it('1.000 sementes × 3 dificuldades: a opção certa é a única que satisfaz todas as regras', () => {
    for (const d of DIFS) {
      for (let s = 0; s < SEMENTES; s++) {
        const m = gerarModelo(s, d);
        expect(m.regras.length).toBe(d);
        expect(new Set(m.regras.map((r) => r.atributo)).size).toBe(d);
        expect(m.celulas.length).toBe(8);
        expect(m.opcoes.length).toBe(d === 1 ? 4 : 5);
        expect(m.resposta).toBeGreaterThanOrEqual(0);
        expect(m.resposta).toBeLessThan(m.opcoes.length);
        expect(new Set(m.opcoes.map(chave)).size).toBe(m.opcoes.length);
        const certa = m.opcoes[m.resposta];
        m.opcoes.forEach((o, i) => {
          if (i === m.resposta) {
            expect(satisfaz(m, o)).toBe(true);
          } else {
            expect(satisfaz(m, o)).toBe(false);
            // erro típico: o distrator muda exatamente um atributo da resposta
            expect(diferencas(o, certa).length).toBe(1);
          }
        });
      }
    }
  });

  it('cada regra varia de fato (não é constante) e os distratores cobrem as regras', () => {
    for (const d of DIFS) {
      for (let s = 0; s < 200; s++) {
        const m = gerarModelo(s, d);
        const grade = [...m.celulas, m.opcoes[m.resposta]];
        for (const r of m.regras) {
          expect(new Set(grade.map((c) => c[r.atributo])).size).toBeGreaterThan(1);
        }
        const certa = m.opcoes[m.resposta];
        const mudados = new Set(m.opcoes.filter((o) => o !== certa).flatMap((o) => diferencas(o, certa)));
        for (const r of m.regras) expect(mudados.has(r.atributo)).toBe(true);
      }
    }
  });

  it('rotação só aparece em formas que mudam ao girar', () => {
    for (const d of DIFS) {
      for (let s = 0; s < 300; s++) {
        const m = gerarModelo(s, d);
        for (const c of [...m.celulas, ...m.opcoes]) {
          if (c.rotacao !== 0) expect(['triangulo', 'seta', 'meialua', 'gota']).toContain(c.forma);
        }
      }
    }
  });
});

describe('matrizes: questão', () => {
  it('1.000 sementes × 3 dificuldades: questão válida e SVG seguro', () => {
    for (const d of DIFS) {
      for (let s = 0; s < SEMENTES; s++) {
        const q = gerar(s, d);
        expect(q.categoria).toBe('matrizes');
        expect(q.id).toBe(`matrizes:${s}:${d}`);
        expect(q.dificuldade).toBe(d);
        const n = d === 1 ? 4 : 5;
        expect(q.opcoes).toEqual(['A', 'B', 'C', 'D', 'E'].slice(0, n));
        expect(q.opcoesSvg?.length).toBe(n);
        expect(new Set(q.opcoesSvg).size).toBe(n);
        expect(q.resposta).toBeGreaterThanOrEqual(0);
        expect(q.resposta).toBeLessThan(n);
        expect(q.explicacao).toContain(`opção ${q.opcoes[q.resposta]}`);
        for (const svg of [q.figuraSvg!, ...q.opcoesSvg!]) {
          expect(svg.startsWith('<svg')).toBe(true);
          expect(svg).toContain('viewBox=');
          expect(svg).not.toMatch(/<script/i);
          expect(svg).not.toMatch(/href/i);
          expect(svg).not.toMatch(/\bon[a-z]+=/i);
          expect(svg).not.toMatch(/@import|url\((?!#)/i);
          expect(svg.length).toBeLessThan(6000);
        }
        expect(q.figuraSvg).toContain('?');
      }
    }
  });

  it('é determinística: mesma semente, mesma questão', () => {
    for (const d of DIFS) {
      expect(gerar(42, d)).toEqual(gerar(42, d));
      expect(gerarModelo(7, d)).toEqual(gerarModelo(7, d));
    }
    expect(gerar(1, 2)).not.toEqual(gerar(2, 2));
  });

  it('a resposta e a posição variam entre sementes', () => {
    const posicoes = new Set<number>();
    for (let s = 0; s < 100; s++) posicoes.add(gerar(s, 2).resposta);
    expect(posicoes.size).toBe(5);
  });

  it('a explicação é em português e cita a regra', () => {
    const q = gerar(3, 1);
    expect(q.explicacao).toMatch(/linha|coluna/);
    expect(q.enunciado).toMatch(/figura/i);
  });
});

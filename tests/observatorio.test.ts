import { describe, expect, it } from 'vitest';
import { generateAurora } from '../src/data/aurora';
import { cdfNormal, pBilateral } from '../src/observatorio/normal';
import {
  assimetria, faixaCentral, histograma, mediasDeAmostras, populacaoAssimetrica, simularEstimativas,
  simularFalsosPositivos, testePermutacao, testeZDuasProporcoes,
} from '../src/observatorio/simulacao';
import { contagemDaCampanha } from '../src/observatorio/contagens';
import { PARES_AB } from '../src/observatorio/dadosAB';

describe('Observatório: normal padrão', () => {
  // NIST/SEMATECH e-Handbook, seção 1.3.6.7.1: área de 0 a z (somamos 0,5 para a acumulada).
  it.each([[0.5, 0.19146], [1, 0.34134], [1.64, 0.4495], [1.96, 0.475], [2, 0.47725], [2.58, 0.49506]])('Φ(%s) bate com a tabela do NIST', (z, area) => {
    expect(cdfNormal(z)).toBeCloseTo(0.5 + area, 5);
    expect(cdfNormal(-z)).toBeCloseTo(0.5 - area, 5);
  });
  it('p-valor bilateral de z = 1,96 é 0,05', () => {
    expect(pBilateral(1.96)).toBeCloseTo(0.05, 3);
    expect(pBilateral(-1.96)).toBeCloseTo(0.05, 3);
    expect(pBilateral(0)).toBeCloseTo(1, 6);
  });
});

describe('Observatório: teste z de duas proporções (NIST 7.3.3)', () => {
  it('usa a proporção agrupada', () => {
    const r = testeZDuasProporcoes(30, 100, 20, 100);
    expect(r.p1).toBe(0.3);
    expect(r.p2).toBe(0.2);
    expect(r.pAgrupada).toBe(0.25);
    // ep = √(0,25 × 0,75 × (1/100 + 1/100))
    expect(r.erroPadrao).toBeCloseTo(Math.sqrt(0.25 * 0.75 * 0.02), 12);
    expect(r.z).toBeCloseTo(0.1 / Math.sqrt(0.25 * 0.75 * 0.02), 12);
    expect(r.pValor).toBeCloseTo(pBilateral(r.z), 12);
  });
  it('sem nenhum aceite nos dois grupos o p-valor é 1 (nada a comparar)', () => {
    const r = testeZDuasProporcoes(0, 50, 0, 50);
    expect(r.z).toBe(0);
    expect(r.pValor).toBe(1);
  });
});

describe('Observatório: experimento 1 (falsos positivos)', () => {
  it('com 10.000 campanhas sem efeito, perto de 5% ficam com p < 0,05', () => {
    const r = simularFalsosPositivos(1, { repeticoes: 10000, n: 500, taxa: 0.1 });
    expect(r.pValores).toHaveLength(10000);
    expect(r.positivos).toBe(r.pValores.filter((p) => p < 0.05).length);
    expect(r.fracao).toBeGreaterThan(0.04);
    expect(r.fracao).toBeLessThan(0.06);
  });
  it('a fração continua perto de 5% com amostra maior', () => {
    const r = simularFalsosPositivos(2, { repeticoes: 10000, n: 2000, taxa: 0.1 });
    expect(r.fracao).toBeGreaterThan(0.04);
    expect(r.fracao).toBeLessThan(0.06);
  });
  it('é determinístico pela semente', () => {
    const a = simularFalsosPositivos(7, { repeticoes: 200, n: 100, taxa: 0.1 });
    const b = simularFalsosPositivos(7, { repeticoes: 200, n: 100, taxa: 0.1 });
    const c = simularFalsosPositivos(8, { repeticoes: 200, n: 100, taxa: 0.1 });
    expect(a).toEqual(b);
    expect(c.pValores).not.toEqual(a.pValores);
  });
});

describe('Observatório: experimento 2 (lei dos grandes números)', () => {
  it('a faixa central de 95% das estimativas encolhe com √n', () => {
    const largura = (n: number) => {
      const [lo, hi] = faixaCentral(simularEstimativas(3, { n, repeticoes: 4000, taxa: 0.1 }), 0.95);
      return hi - lo;
    };
    const l20 = largura(20), l200 = largura(200), l2000 = largura(2000);
    // n 10 vezes maior → largura √10 ≈ 3,16 vezes menor (com folga para o sorteio e para o n = 20, que é discreto).
    expect(l200 / l2000).toBeGreaterThan(2.8);
    expect(l200 / l2000).toBeLessThan(3.5);
    expect(l20 / l200).toBeGreaterThan(2.4);
    expect(l20 / l200).toBeLessThan(3.9);
    // E perto da conta: 2 × 1,96 × √(p(1 − p)/n).
    expect(l2000).toBeCloseTo(2 * 1.96 * Math.sqrt(0.09 / 2000), 2);
  });
  it('a média das estimativas fica na taxa verdadeira', () => {
    const xs = simularEstimativas(4, { n: 200, repeticoes: 4000, taxa: 0.1 });
    expect(xs.reduce((s, x) => s + x, 0) / xs.length).toBeCloseTo(0.1, 2);
  });
  it('faixaCentral pega os quantis da lista ordenada', () => {
    const xs = Array.from({ length: 101 }, (_, i) => i / 100);
    expect(faixaCentral(xs, 0.9)).toEqual([0.05, 0.95]);
  });
});

describe('Observatório: experimento 3 (teorema central do limite)', () => {
  const pop = populacaoAssimetrica(5, 20000);
  it('a população de valores é assimétrica à direita', () => {
    expect(pop).toHaveLength(20000);
    expect(Math.min(...pop)).toBeGreaterThan(0);
    expect(assimetria(pop)).toBeGreaterThan(2);
    const media = pop.reduce((s, x) => s + x, 0) / pop.length;
    const mediana = [...pop].sort((a, b) => a - b)[10000];
    expect(media).toBeGreaterThan(mediana);
  });
  it('as médias de amostras maiores ficam cada vez mais simétricas (assimetria cai como 1/√n)', () => {
    const a1 = assimetria(mediasDeAmostras(6, pop, 1, 4000));
    const a5 = assimetria(mediasDeAmostras(6, pop, 5, 4000));
    const a30 = assimetria(mediasDeAmostras(6, pop, 30, 4000));
    expect(a5).toBeLessThan(a1);
    expect(a30).toBeLessThan(a5);
    expect(a30).toBeLessThan(1);
  });
  it('histograma conta cada valor numa faixa (o máximo entra na última)', () => {
    const h = histograma([0, 0.1, 0.5, 0.99, 1], 4, 0, 1);
    expect(h.contagens).toEqual([2, 0, 1, 2]);
    expect(h.limites).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});

describe('Observatório: experimento 4 (teste A/B por permutação)', () => {
  it('com amostras grandes, o p-valor da permutação fica perto do p-valor do teste z', () => {
    for (const [x1, n1, x2, n2] of [[300, 3000, 345, 3000], [500, 4000, 440, 4000]]) {
      const perm = testePermutacao(9, x1, n1, x2, n2, 1000);
      const z = testeZDuasProporcoes(x1, n1, x2, n2);
      expect(perm.diferencas).toHaveLength(1000);
      expect(Math.abs(perm.pValor - z.pValor)).toBeLessThan(0.025);
    }
  });
  it('nos pares do Banco Aurora os dois p-valores ficam próximos; a permutação sai um pouco maior (contagem em degraus)', () => {
    for (const { a, b } of PARES_AB) {
      const perm = testePermutacao(1, a.aceitas, a.ofertas, b.aceitas, b.ofertas, 1000);
      const z = testeZDuasProporcoes(a.aceitas, a.ofertas, b.aceitas, b.ofertas);
      expect(perm.pValor - z.pValor).toBeGreaterThan(-0.01);
      expect(perm.pValor - z.pValor).toBeLessThan(0.05);
    }
  });
  it('embaralhar mantém o total de aceites; a diferença observada é p1 − p2', () => {
    const r = testePermutacao(1, 10, 100, 20, 100, 200);
    expect(r.diferencaObservada).toBeCloseTo(-0.1, 12);
    expect(r.extremos).toBe(r.diferencas.filter((d) => Math.abs(d) >= 0.1 - 1e-12).length);
    expect(r.pValor).toBe(r.extremos / 200);
    expect(testePermutacao(1, 10, 100, 20, 100, 200)).toEqual(r);
  });
});

describe('Observatório: dados do Banco Aurora (semente 1)', () => {
  const ofertas = generateAurora(1).find((t) => t.name === 'ofertas')!;
  it('as contagens guardadas são as do gerador (um cliente por campanha, sem disparo duplicado)', () => {
    for (const par of PARES_AB) {
      for (const lado of [par.a, par.b]) {
        expect(contagemDaCampanha(ofertas, lado.campanha), `campanha ${lado.campanha}`).toEqual({ ofertas: lado.ofertas, aceitas: lado.aceitas });
      }
    }
  });
  it('contagemDaCampanha ignora a cópia de uma oferta do mesmo cliente', () => {
    const t = { name: 'ofertas', columns: ofertas.columns, rows: [
      [1, 1, 10, 'varejo', 'app', '2024-01-01', true, 100], [2, 1, 11, 'varejo', 'app', '2024-01-01', false, null],
      [3, 1, 10, 'varejo', 'app', '2024-01-01', true, 100], [4, 2, 10, 'varejo', 'app', '2024-01-01', true, 100],
    ] };
    expect(contagemDaCampanha(t, 1)).toEqual({ ofertas: 2, aceitas: 1 });
  });
});

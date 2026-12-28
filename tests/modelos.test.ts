import { describe, expect, it } from 'vitest';
import {
  acuracia, auc, aucDeValores, aucPorTrapezios, curvaKs, curvaRoc, distribuicaoNasFaixas, faixasPorQuantis, ks, LIMIAR_MAX,
  limiarOtimo, matrizDeConfusao, paresConcordantes, perda, perdaPorLimiar, precisao, psi, recall, type ClienteScore,
} from '../src/modelos/metricas';
import { CUSTOS, gerarCarteira, gerarSafraNova, SEMENTE_DA_CENTRAL, VARIAVEIS_CANDIDATAS, aucDaVariavel } from '../src/modelos/score';

/** Caso feito à mão: 3 maus (100, 450, 700) e 3 bons (300, 500, 900). */
const MAO: ClienteScore[] = [
  { score: 100, mau: 1 }, { score: 300, mau: 0 }, { score: 450, mau: 1 },
  { score: 500, mau: 0 }, { score: 700, mau: 1 }, { score: 900, mau: 0 },
];

describe('matriz de confusão (positivo = mau; recusa quem tem score abaixo do limiar)', () => {
  it('limiar 500 no caso à mão: VP 2, FP 1, VN 2, FN 1', () => {
    expect(matrizDeConfusao(MAO, 500)).toEqual({ vp: 2, fp: 1, vn: 2, fn: 1 });
  });
  it('precisão = VP ÷ (VP + FP), recall = VP ÷ (VP + FN), acurácia = acertos ÷ total', () => {
    const m = matrizDeConfusao(MAO, 500);
    expect(precisao(m)).toBeCloseTo(2 / 3, 12);
    expect(recall(m)).toBeCloseTo(2 / 3, 12);
    expect(acuracia(m)).toBeCloseTo(4 / 6, 12);
  });
  it('limiar 0 aprova todo mundo (precisão sem recusados = null); limiar máximo recusa todo mundo', () => {
    const zero = matrizDeConfusao(MAO, 0);
    expect(zero).toEqual({ vp: 0, fp: 0, vn: 3, fn: 3 });
    expect(precisao(zero)).toBeNull();
    expect(recall(zero)).toBe(0);
    expect(matrizDeConfusao(MAO, LIMIAR_MAX)).toEqual({ vp: 3, fp: 3, vn: 0, fn: 0 });
  });
  it('o score igual ao limiar é aprovado', () => {
    expect(matrizDeConfusao([{ score: 500, mau: 1 }], 500)).toEqual({ vp: 0, fp: 0, vn: 0, fn: 1 });
    expect(matrizDeConfusao([{ score: 500, mau: 1 }], 501)).toEqual({ vp: 1, fp: 0, vn: 0, fn: 0 });
  });
});

describe('custo e limiar ótimo', () => {
  it('perda = FN × custo do FN + FP × custo do FP', () => {
    expect(perda({ vp: 2, fp: 1, vn: 2, fn: 1 }, { fn: 5, fp: 1 })).toBe(6);
  });
  it('caso à mão com FN = 5 e FP = 1: a menor perda é 2, a partir do limiar 701', () => {
    // 0 → 15; 101 → 10; 301 → 11; 451 → 6; 501 → 7; 701 → 2 (recusa os 3 maus e 2 bons); 901 → 3.
    expect(limiarOtimo(MAO, { fn: 5, fp: 1 })).toEqual({ limiar: 701, perda: 2 });
  });
  it('perdaPorLimiar bate com a matriz em cada limiar e o ótimo é o mínimo dela', () => {
    const c = { fn: 5, fp: 1 };
    const curva = perdaPorLimiar(MAO, c);
    expect(curva).toHaveLength(LIMIAR_MAX + 1);
    for (const l of [0, 100, 101, 450, 451, 700, 701, 900, 901, LIMIAR_MAX]) expect(curva[l]).toBe(perda(matrizDeConfusao(MAO, l), c));
    expect(Math.min(...curva)).toBe(2);
  });
  it('custos iguais: o ótimo é o limiar de maior acurácia', () => {
    const { limiar } = limiarOtimo(MAO, { fn: 1, fp: 1 });
    const m = matrizDeConfusao(MAO, limiar);
    for (let l = 0; l <= LIMIAR_MAX; l += 50) expect(acuracia(m)).toBeGreaterThanOrEqual(acuracia(matrizDeConfusao(MAO, l)));
  });
});

describe('AUC pela estatística de Mann-Whitney', () => {
  it('contagem de pares à mão: 6 dos 9 pares (mau, bom) têm o mau com score menor', () => {
    // 100 < 300, 500, 900 (3); 450 < 500, 900 (2); 700 < 900 (1) = 6 de 3 × 3 = 9.
    expect(paresConcordantes(MAO)).toEqual({ concordantes: 6, empates: 0, total: 9 });
    expect(auc(MAO)).toBeCloseTo(6 / 9, 12);
  });
  it('empate vale meio par', () => {
    const c: ClienteScore[] = [{ score: 400, mau: 1 }, { score: 400, mau: 0 }, { score: 600, mau: 0 }];
    expect(paresConcordantes(c)).toEqual({ concordantes: 1, empates: 1, total: 2 });
    expect(auc(c)).toBeCloseTo(0.75, 12);
  });
  it('aucDeValores (valores reais, por postos) dá o mesmo que a contagem de pares', () => {
    expect(aucDeValores(MAO.map((c) => c.score), MAO.map((c) => c.mau))).toBeCloseTo(6 / 9, 12);
    expect(aucDeValores([0.4, 0.4, 0.6], [1, 0, 0])).toBeCloseTo(0.75, 12);
    const cs = gerarCarteira(SEMENTE_DA_CENTRAL);
    expect(aucDeValores(cs.map((c) => c.score), cs.map((c) => c.mau))).toBeCloseTo(auc(cs), 12);
  });
  it('separação perfeita = 1; invertida = 0', () => {
    expect(auc([{ score: 1, mau: 1 }, { score: 2, mau: 0 }])).toBe(1);
    expect(auc([{ score: 2, mau: 1 }, { score: 1, mau: 0 }])).toBe(0);
  });
  it('a área sob a ROC pelos trapézios é a mesma AUC', () => {
    expect(aucPorTrapezios(curvaRoc(MAO))).toBeCloseTo(auc(MAO), 12);
    const cs = gerarCarteira(SEMENTE_DA_CENTRAL);
    expect(aucPorTrapezios(curvaRoc(cs))).toBeCloseTo(auc(cs), 9);
    expect(auc(cs)).toBeCloseTo(paresConcordantes(cs).concordantes / paresConcordantes(cs).total + 0.5 * paresConcordantes(cs).empates / paresConcordantes(cs).total, 9);
  });
  it('a ROC vai de (0, 0) a (1, 1) e nunca desce', () => {
    const r = curvaRoc(MAO);
    expect(r[0]).toEqual({ fpr: 0, tpr: 0 });
    expect(r[r.length - 1]).toEqual({ fpr: 1, tpr: 1 });
    for (let i = 1; i < r.length; i++) { expect(r[i].fpr).toBeGreaterThanOrEqual(r[i - 1].fpr); expect(r[i].tpr).toBeGreaterThanOrEqual(r[i - 1].tpr); }
  });
});

describe('KS: maior distância entre as acumuladas de maus e de bons', () => {
  it('caso à mão: 1/3, já no score 100', () => {
    expect(ks(MAO).ks).toBeCloseTo(1 / 3, 12);
    expect(ks(MAO).score).toBe(100);
  });
  it('curvaKs: acumuladas em cada score, terminando em 1', () => {
    const k = curvaKs(MAO);
    const em = (s: number) => k.find((p) => p.score === s)!;
    expect(em(450)).toEqual({ score: 450, maus: 2 / 3, bons: 1 / 3 });
    expect(em(500)).toEqual({ score: 500, maus: 2 / 3, bons: 2 / 3 });
    expect(k[k.length - 1]).toEqual({ score: 900, maus: 1, bons: 1 });
  });
  it('KS = máximo de recall − taxa de falso positivo na ROC', () => {
    const cs = gerarCarteira(SEMENTE_DA_CENTRAL);
    const r = curvaRoc(cs);
    expect(ks(cs).ks).toBeCloseTo(Math.max(...r.map((p) => p.tpr - p.fpr)), 12);
  });
});

describe('PSI', () => {
  it('caso à mão (4 faixas): 0,069 + 0,009 + 0,008 + 0,041 = 0,127', () => {
    const r = psi([0.2, 0.3, 0.3, 0.2], [0.1, 0.25, 0.35, 0.3]);
    expect(r.faixas.map((x) => Math.round(x * 1000) / 1000)).toEqual([0.069, 0.009, 0.008, 0.041]);
    expect(r.total).toBeCloseTo(0.1267, 4);
  });
  it('distribuições iguais dão 0; faixa vazia recusa (junte faixas antes)', () => {
    expect(psi([0.5, 0.5], [0.5, 0.5]).total).toBe(0);
    expect(() => psi([0.5, 0.5], [1, 0])).toThrow(/vazia/);
  });
  it('faixas por quantis: cada faixa da base de desenvolvimento tem a mesma fração', () => {
    const scores = Array.from({ length: 100 }, (_, i) => i * 10);
    const bordas = faixasPorQuantis(scores, 4);
    expect(bordas).toEqual([250, 500, 750]);
    expect(distribuicaoNasFaixas(scores, bordas)).toEqual([0.25, 0.25, 0.25, 0.25]);
  });
});

describe('score sintético da Central de Modelos', () => {
  const cs = gerarCarteira(SEMENTE_DA_CENTRAL);
  it('determinístico, 2.000 clientes, score inteiro de 0 a 1000', () => {
    expect(gerarCarteira(SEMENTE_DA_CENTRAL)).toEqual(cs);
    expect(gerarCarteira(SEMENTE_DA_CENTRAL + 1)).not.toEqual(cs);
    expect(cs).toHaveLength(2000);
    for (const c of cs) { expect(Number.isInteger(c.score)).toBe(true); expect(c.score).toBeGreaterThanOrEqual(0); expect(c.score).toBeLessThanOrEqual(1000); }
  });
  it('taxa de maus plausível (entre 5% e 12%) e modelo razoável (AUC 0,7–0,85; KS 0,3–0,6)', () => {
    const taxa = cs.filter((c) => c.mau).length / cs.length;
    expect(taxa).toBeGreaterThan(0.05);
    expect(taxa).toBeLessThan(0.12);
    expect(auc(cs)).toBeGreaterThan(0.7);
    expect(auc(cs)).toBeLessThan(0.85);
    expect(ks(cs).ks).toBeGreaterThan(0.3);
    expect(ks(cs).ks).toBeLessThan(0.6);
  });
  it('com os custos fictícios, o limiar de menor perda fica acima do de maior acurácia', () => {
    const otimo = limiarOtimo(cs, CUSTOS);
    const deAcuracia = limiarOtimo(cs, { fn: 1, fp: 1 });
    expect(otimo.limiar).toBeGreaterThan(deAcuracia.limiar);
    expect(otimo.limiar).toBeGreaterThan(200);
    expect(otimo.limiar).toBeLessThan(800);
  });
  it('vazamento: só "dias em atraso no mês seguinte" separa quase perfeito; as outras ficam abaixo de 0,75', () => {
    const vaza = VARIAVEIS_CANDIDATAS.filter((v) => v.vaza);
    expect(vaza.map((v) => v.id)).toEqual(['atraso_mes_seguinte']);
    expect(VARIAVEIS_CANDIDATAS).toHaveLength(4);
    for (const v of VARIAVEIS_CANDIDATAS) {
      const a = aucDaVariavel(cs, v.id);
      if (v.vaza) expect(a).toBeGreaterThan(0.95); else { expect(a).toBeGreaterThan(0.5); expect(a).toBeLessThan(0.75); }
    }
  });
  it('safra nova: PSI entre 0,1 e 0,25 (atenção pela regra de bolso) e nenhuma faixa vazia', () => {
    const nova = gerarSafraNova(SEMENTE_DA_CENTRAL);
    const bordas = faixasPorQuantis(cs.map((c) => c.score), 10);
    const d = distribuicaoNasFaixas(cs.map((c) => c.score), bordas);
    const a = distribuicaoNasFaixas(nova.map((c) => c.score), bordas);
    for (const x of [...d, ...a]) expect(x).toBeGreaterThan(0);
    const r = psi(d, a);
    expect(r.total).toBeGreaterThan(0.1);
    expect(r.total).toBeLessThan(0.25);
  });
});

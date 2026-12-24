import { describe, expect, it } from 'vitest';
import { custoTotal, medidas, rascCusto, rascMetrica, TEMAS_METRICAS, type Matriz } from '../src/aptidao/metricas';
import { gerarQuestao } from '../src/aptidao';
import type { Dificuldade } from '../src/aptidao/types';

// O exemplo do alerta de fraude: 10.000 transações, 50 fraudes, 300 alertas, 40 deles fraude de verdade.
const M: Matriz = { vp: 40, fp: 260, fn: 10, vn: 9690 };
const fraude = TEMAS_METRICAS[0];

describe('métricas: contas da matriz de confusão', () => {
  it('acurácia, precisão, recall, taxa-base e acurácia do modelo que nunca alerta', () => {
    const m = medidas(M);
    expect(m.total).toBe(10000);
    expect(m.acuracia).toBeCloseTo(0.973, 10);
    expect(m.precisao).toBeCloseTo(40 / 300, 10);
    expect(m.recall).toBeCloseTo(0.8, 10);
    expect(m.taxaBase).toBeCloseTo(0.005, 10);
    expect(m.acuraciaNuncaAlerta).toBeCloseTo(0.995, 10);
    expect(m.especificidade).toBeCloseTo(9690 / 9950, 10);
  });
  it('custo total = FP × custo do alarme falso + FN × custo do caso perdido', () => {
    expect(custoTotal(M, { fp: 10, fn: 1000 })).toBe(12600);
    expect(custoTotal({ vp: 30, fp: 60, fn: 20, vn: 9890 }, { fp: 10, fn: 1000 })).toBe(20600);
  });
});

describe('métricas: questões com casos conhecidos', () => {
  it('precisão: certa 13,3%; o recall (80%) e a acurácia (97,3%) são os distratores típicos', () => {
    const r = rascMetrica(M, 'precisao', fraude);
    expect(r.certa).toBe('13,3%');
    expect(r.distratores.slice(0, 2)).toEqual(['80%', '97,3%']);
    expect(r.explicacao).toContain('40 ÷ 300');
    expect(r.explicacao).toContain('13,3%');
  });
  it('recall: certa 80%', () => {
    const r = rascMetrica(M, 'recall', fraude);
    expect(r.certa).toBe('80%');
    expect(r.distratores[0]).toBe('13,3%');
    expect(r.explicacao).toContain('40 ÷ 50');
  });
  it('acurácia: certa 97,3%, com a acurácia de quem nunca alerta (99,5%) entre os distratores', () => {
    const r = rascMetrica(M, 'acuracia', fraude);
    expect(r.certa).toBe('97,3%');
    expect(r.distratores).toContain('99,5%');
    expect(r.explicacao).toContain('9.730 ÷ 10.000');
  });
  it('taxa-base: certa 0,5%; a taxa de alerta (3%) é distrator', () => {
    const r = rascMetrica(M, 'taxaBase', fraude);
    expect(r.certa).toBe('0,5%');
    expect(r.distratores).toContain('3%');
  });
  it('custo: o modelo de acurácia menor sai mais barato quando perder fraude custa caro', () => {
    const B: Matriz = { vp: 30, fp: 60, fn: 20, vn: 9890 };
    const r = rascCusto(M, B, { fp: 10, fn: 1000 }, fraude);
    expect(r.certa).toBe('Modelo A, custo de R$ 12.600,00');
    expect(r.distratores[0]).toBe('Modelo B, custo de R$ 20.600,00');
    expect(r.explicacao).toContain('260 × R$ 10,00 + 10 × R$ 1.000,00');
    expect(r.tabela?.linhas.map((l) => l[0])).toEqual(['Modelo A', 'Modelo B']);
  });
});

describe('métricas: gerador', () => {
  const DIFS: Dificuldade[] = [1, 2, 3];
  it('a matriz da questão é coerente: soma o total e a classe positiva é rara (≤ 10%)', () => {
    for (const d of DIFS) for (let s = 0; s < 300; s++) {
      const q = gerarQuestao('metricas', s, d);
      const t = q.tabela!;
      expect(t, `${q.id}`).toBeDefined();
      const nums = t.linhas.flat().filter((v): v is number => typeof v === 'number');
      for (const n of nums) expect(Number.isInteger(n) && n >= 0, q.id).toBe(true);
      if (t.colunas.length === 3) {
        const [[, vp, fn], [, fp, vn]] = t.linhas as [string, number, number][];
        expect((vp + fn) / (vp + fn + fp + vn), q.id).toBeLessThanOrEqual(0.1);
      }
    }
  });
  it('os cinco tipos de pergunta aparecem', () => {
    const textos = Array.from({ length: 400 }, (_, s) => gerarQuestao('metricas', s, ((s % 3) + 1) as Dificuldade).enunciado).join('\n');
    for (const t of [/acurácia/, /precisão/, /recall/, /taxa-base/, /custo/]) expect(textos).toMatch(t);
  });
});

describe('métricas: custo', () => {
  it('nas questões de custo, o modelo mais barato às vezes é o de acurácia menor e às vezes não', () => {
    let pegadinha = 0, total = 0;
    for (let s = 0; s < 600; s++) {
      const q = gerarQuestao('metricas', s, 3);
      if (q.tabela?.colunas[0] !== 'Modelo') continue;
      total++;
      const certa = q.opcoes[q.resposta];
      const acc = (i: number) => Number(String(q.tabela!.linhas[i][4]).replace('%', '').replace(',', '.'));
      const maisAcurado = acc(0) >= acc(1) ? 'A' : 'B';
      if (!certa.startsWith(`Modelo ${maisAcurado}`)) pegadinha++;
    }
    expect(total).toBeGreaterThan(100);
    expect(pegadinha / total).toBeGreaterThan(0.3);
    expect(pegadinha / total).toBeLessThan(0.7);
  });
});

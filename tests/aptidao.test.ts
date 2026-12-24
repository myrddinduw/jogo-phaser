import { describe, expect, it } from 'vitest';
import { CATEGORIAS, GERADORES, ROTULOS, gerarQuestao } from '../src/aptidao';
import type { CategoriaAptidao, Dificuldade, Questao } from '../src/aptidao/types';
import { fmtNum, fmtPct, fmtReais } from '../src/aptidao/comum';
import { seqAritmetica, seqFibonacci, seqGeometrica, seqIntercalada, seqSegundaOrdem } from '../src/aptidao/sequencias';
import {
  rascCadeia, rascJurosCompostos, rascJurosSimples, rascPontoPercentual, rascRegraDeTres, variacaoEmCadeia,
} from '../src/aptidao/porcentagem';
import { rascMaiorCrescimento, rascMedia, rascParticipacao } from '../src/aptidao/tabelas';
import { rascContrapositiva, rascModus, rascNegacaoAlgum, rascNegacaoTodo, rascWason, type TemaCond } from '../src/aptidao/logica';
import { montarDeducao, solucoes, type Pista } from '../src/aptidao/deducao';
import { diferencas, rascContagem } from '../src/aptidao/velocidade';

const SEIS = ['sequencias', 'porcentagem', 'tabelas', 'logica', 'deducao', 'velocidade', 'metricas'] as const;
const DIFS: Dificuldade[] = [1, 2, 3];
const SEMENTES = 1000;

const numeros = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((t) => Number(t.replace(/\./g, '').replace(',', '.')));
const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Critério mensurável de "dificuldade" por categoria (quanto maior, mais difícil). */
const CARGA: Record<(typeof SEIS)[number], (q: Questao, seed: number, d: Dificuldade) => number> = {
  // números maiores na sequência
  sequencias: (q) => Math.max(...numeros(q.enunciado)),
  // mais números para combinar (passos da cadeia, capital + taxa + prazo, três grandezas na regra de três)
  porcentagem: (q) => numeros(q.enunciado).length,
  // mais linhas/barras para ler
  tabelas: (q) => (q.tabela?.linhas.length ?? 0) + (q.grafico?.barras.length ?? 0),
  // enunciado + opções mais longos (Wason, negação de condicional)
  logica: (q) => q.enunciado.length + q.opcoes.join('').length,
  // mais pessoas e pistas relacionais
  deducao: (_q, seed, d) => {
    const m = montarDeducao(seed, d);
    return m.pessoas.length * 10 + m.pistas.filter((p) => p.tipo === 'antes' || p.tipo === 'logoDepois').length;
  },
  // mais caracteres para comparar
  velocidade: (q) => (q.tabela?.linhas ?? []).reduce((s, l) => s + String(l[1]).length + String(l[2]).length, 0),
  // bases maiores e classe mais rara: o maior número da matriz cresce com a dificuldade
  metricas: (q) => Math.max(...numeros(q.enunciado), ...(q.tabela?.linhas ?? []).flat().filter((v): v is number => typeof v === 'number')),
};

describe('registro da Sala de Testes', () => {
  it('as 8 categorias têm gerador registrado, inclusive matrizes e métricas', () => {
    for (const c of CATEGORIAS) expect(typeof GERADORES[c], c).toBe('function');
    const q = gerarQuestao('matrizes', 3, 2);
    expect(q.id).toBe('matrizes:3:2');
    expect(q.opcoesSvg?.length).toBe(q.opcoes.length);
  });
  it('lista as 8 categorias com rótulos e as geradas por texto registradas', () => {
    expect(CATEGORIAS).toEqual(['sequencias', 'matrizes', 'porcentagem', 'tabelas', 'logica', 'deducao', 'velocidade', 'metricas']);
    expect(ROTULOS.metricas).toBe('Métricas de modelo');
    for (const c of CATEGORIAS) expect(ROTULOS[c].length).toBeGreaterThan(2);
    for (const c of SEIS) expect(typeof GERADORES[c]).toBe('function');
  });
  it('gerarQuestao usa o gerador registrado e dá erro claro sem gerador', () => {
    expect(gerarQuestao('porcentagem', 5, 2).id).toBe('porcentagem:5:2');
    const semGerador = CATEGORIAS.find((c) => !GERADORES[c]) as CategoriaAptidao | undefined;
    if (semGerador) expect(() => gerarQuestao(semGerador, 1, 1)).toThrow(/gerador.*matrizes|matrizes.*gerador/i);
  });
});

describe.each(SEIS)('gerador %s', (cat) => {
  it(`${SEMENTES} sementes × 3 dificuldades geram questões válidas`, () => {
    for (const d of DIFS) {
      for (let seed = 0; seed < SEMENTES; seed++) {
        const q = gerarQuestao(cat, seed, d);
        const onde = `${cat} seed=${seed} d=${d}`;
        expect(q.id, onde).toBe(`${cat}:${seed}:${d}`);
        expect(q.categoria, onde).toBe(cat);
        expect(q.dificuldade, onde).toBe(d);
        expect(q.enunciado.length, onde).toBeGreaterThan(10);
        expect([4, 5], onde).toContain(q.opcoes.length);
        expect(new Set(q.opcoes).size, onde).toBe(q.opcoes.length);
        expect(Number.isInteger(q.resposta) && q.resposta >= 0 && q.resposta < q.opcoes.length, onde).toBe(true);
        expect(q.explicacao, onde).toContain(q.opcoes[q.resposta]);
        const tudo = JSON.stringify(q);
        expect(tudo, onde).not.toMatch(/undefined|NaN|Infinity|\[object/);
        for (const o of q.opcoes) expect(o.trim().length, onde).toBeGreaterThan(0);
      }
    }
  });

  it('mesma semente = mesma questão; sementes diferentes variam', () => {
    for (const d of DIFS) {
      for (const seed of [0, 1, 7, 42, 999, 123456]) expect(gerarQuestao(cat, seed, d)).toEqual(gerarQuestao(cat, seed, d));
      const enunciados = new Set(Array.from({ length: 50 }, (_, s) => {
        const q = gerarQuestao(cat, s, d);
        return q.enunciado + JSON.stringify(q.tabela ?? q.grafico ?? '');
      }));
      expect(enunciados.size).toBeGreaterThan(10);
    }
  });

  it('a resposta certa não fica sempre na mesma posição', () => {
    const pos = new Set(Array.from({ length: 60 }, (_, s) => gerarQuestao(cat, s, 2).resposta));
    expect(pos.size).toBeGreaterThanOrEqual(3);
  });

  it('dificuldade 3 é mais difícil que a 1 pelo critério da categoria', () => {
    const carga = (d: Dificuldade) => media(Array.from({ length: 300 }, (_, s) => CARGA[cat](gerarQuestao(cat, s, d), s, d)));
    expect(carga(3)).toBeGreaterThan(carga(1));
    // em lógica a dificuldade 2 (falácias, negação de quantificador) tem textos mais curtos que a 1; vale só 3 > 1
    if (cat !== 'logica') expect(carga(2)).toBeGreaterThanOrEqual(carga(1));
  });
});

describe('formatação pt-BR', () => {
  it('números, reais e porcentagens', () => {
    expect(fmtNum(1234567)).toBe('1.234.567');
    expect(fmtNum(2.5)).toBe('2,5');
    expect(fmtNum(-0.0000001)).toBe('0');
    expect(fmtReais(1234.5)).toBe('R$ 1.234,50');
    expect(fmtReais(1210.0000000000002)).toBe('R$ 1.210,00');
    expect(fmtPct(21.000000000000018)).toBe('21%');
    expect(fmtPct(12.5)).toBe('12,5%');
  });
});

describe('sequências: casos conhecidos', () => {
  it('aritmética 3, 7, 11, 15, 19 → 23 (distrator: passo aplicado duas vezes)', () => {
    const s = seqAritmetica(3, 4, 5);
    expect(s.termos).toEqual([3, 7, 11, 15, 19]);
    expect(s.proximo).toBe(23);
    expect(s.distratores).toContain(27);
  });
  it('geométrica 3, 6, 12, 24, 48 → 96 (distrator: tratar como aritmética)', () => {
    const s = seqGeometrica(3, 2, 5);
    expect(s.proximo).toBe(96);
    expect(s.distratores).toContain(72);
  });
  it('intercalada 1, 20, 4, 18, 7, 16, 10 → 14 (distrator: continuar a outra sequência)', () => {
    const s = seqIntercalada(1, 3, 20, -2, 7);
    expect(s.termos).toEqual([1, 20, 4, 18, 7, 16, 10]);
    expect(s.proximo).toBe(14);
    expect(s.distratores).toContain(13);
  });
  it('2ª ordem 1, 3, 6, 10, 15, 21 → 28 (distrator: diferença constante)', () => {
    const s = seqSegundaOrdem(1, 2, 1, 6);
    expect(s.termos).toEqual([1, 3, 6, 10, 15, 21]);
    expect(s.proximo).toBe(28);
    expect(s.distratores).toContain(27);
  });
  it('tipo Fibonacci 2, 3, 5, 8, 13, 21 → 34', () => {
    const s = seqFibonacci(2, 3, 6);
    expect(s.termos).toEqual([2, 3, 5, 8, 13, 21]);
    expect(s.proximo).toBe(34);
    expect(s.distratores).toContain(29);
  });
});

describe('porcentagem: casos conhecidos', () => {
  it('+10% e depois +10% = 21%, não 20%', () => {
    expect(variacaoEmCadeia([10, 10])).toBeCloseTo(21, 9);
    const r = rascCadeia([10, 10]);
    expect(r.certa).toBe('Aumento de 21%');
    expect(r.distratores).toContain('Aumento de 20%');
    expect(r.explicacao).toContain('1,1 × 1,1');
  });
  it('+20% e depois −20% = queda de 4%, não "sem variação"', () => {
    const r = rascCadeia([20, -20]);
    expect(r.certa).toBe('Queda de 4%');
    expect(r.distratores[0]).toBe('Sem variação');
  });
  it('de 4% para 5% = aumento de 25% (1 p.p.)', () => {
    const r = rascPontoPercentual(4, 5);
    expect(r.certa).toBe('25%');
    expect(r.distratores).toContain('1%');
  });
  it('regra de três direta e inversa', () => {
    expect(rascRegraDeTres('direta', 3, 120, 5).certa).toBe('200');
    const inv = rascRegraDeTres('inversa', 4, 6, 3);
    expect(inv.certa).toBe('8 dias');
    expect(inv.distratores).toContain('4,5 dias');
  });
  it('juros simples × compostos', () => {
    expect(rascJurosSimples(2000, 5, 3).certa).toBe('R$ 2.300,00');
    const c = rascJurosCompostos(1000, 10, 2);
    expect(c.certa).toBe('R$ 1.210,00');
    expect(c.distratores[0]).toBe('R$ 1.200,00');
  });
});

describe('tabelas: casos conhecidos', () => {
  it('participação no total', () => {
    const r = rascParticipacao({ titulo: 'Clientes', barras: [{ rotulo: 'A', valor: 200 }, { rotulo: 'B', valor: 300 }, { rotulo: 'C', valor: 500 }] }, 2);
    expect(r.certa).toBe('50%');
    expect(r.distratores).toContain('100%');
  });
  it('maior crescimento percentual ≠ maior crescimento absoluto', () => {
    const tabela = { colunas: ['Agência', '2025', '2026'], linhas: [['Centro', 400, 480], ['Norte', 50, 100], ['Sul', 300, 330], ['Leste', 200, 210]] };
    const pct = rascMaiorCrescimento(tabela, 'percentual');
    expect(pct.certa).toBe('Norte');
    expect(pct.distratores[0]).toBe('Centro');
    expect(rascMaiorCrescimento(tabela, 'absoluto').certa).toBe('Centro');
  });
  it('média', () => {
    const r = rascMedia({ titulo: 'Chamados', barras: [{ rotulo: 'A', valor: 10 }, { rotulo: 'B', valor: 20 }, { rotulo: 'C', valor: 60 }] });
    expect(r.certa).toBe('30');
    expect(r.distratores).toContain('20'); // mediana
  });
});

describe('lógica: casos conhecidos', () => {
  const chuva: TemaCond = { p: 'chove', naoP: 'não chove', q: 'a rua molha', naoQ: 'a rua não molha' };
  it('contrapositiva de "se chove, a rua molha"', () => {
    const r = rascContrapositiva(chuva);
    expect(r.certa).toBe('Se a rua não molha, então não chove.');
    expect(r.distratores).toContain('Se a rua molha, então chove.');
    expect(r.distratores).toContain('Se não chove, então a rua não molha.');
  });
  it('modus tollens, afirmar o consequente e negar o antecedente', () => {
    expect(rascModus(chuva, 'naoQ').certa).toBe('Não chove.');
    expect(rascModus(chuva, 'p').certa).toBe('A rua molha.');
    const ac = rascModus(chuva, 'q');
    expect(ac.certa).toBe('Nada se pode concluir com certeza.');
    expect(ac.distratores[0]).toBe('Chove.');
    const na = rascModus(chuva, 'naoP');
    expect(na.certa).toBe('Nada se pode concluir com certeza.');
    expect(na.distratores[0]).toBe('A rua não molha.');
  });
  it('negação de "todo" e de "algum"', () => {
    const contratos = { sg: 'contrato', pl: 'contratos', fem: false, verboSg: 'foi assinado', verboPl: 'foram assinados' };
    const t = rascNegacaoTodo(contratos);
    expect(t.enunciado).toContain('Todos os contratos foram assinados');
    expect(t.certa).toBe('Pelo menos um contrato não foi assinado.');
    expect(t.distratores[0]).toBe('Nenhum contrato foi assinado.');
    const a = rascNegacaoAlgum({ sg: 'fatura', pl: 'faturas', fem: true, verboSg: 'foi paga', verboPl: 'foram pagas' });
    expect(a.certa).toBe('Nenhuma fatura foi paga.');
    expect(a.distratores[0]).toBe('Pelo menos uma fatura não foi paga.');
  });
  it('Wason: virar P e não-Q', () => {
    const r = rascWason({ regra: 'Toda transação acima de R$ 10.000 precisa de autorização.', p: 'R$ 15.000', naoP: 'R$ 3.000', q: 'Autorizada', naoQ: 'Sem autorização' });
    expect(r.certa).toBe('“R$ 15.000” e “Sem autorização”');
    expect(r.distratores[0]).toBe('“R$ 15.000” e “Autorizada”');
  });
});

describe('dedução: casos conhecidos e solução única', () => {
  it('pistas fixas levam a uma única distribuição', () => {
    // 3 pessoas, valores 0..2 (ordenados). solução esperada: p0→1, p1→0, p2→2
    const pistas: Pista[] = [
      { tipo: 'antes', p: 1, q: 0 },
      { tipo: 'naoEh', p: 2, v: 0 },
      { tipo: 'naoEh', p: 0, v: 2 },
    ];
    expect(solucoes(3, pistas)).toEqual([[1, 0, 2]]);
    expect(solucoes(3, pistas.slice(0, 2)).length).toBeGreaterThan(1);
  });
  it('para 1.000 sementes × 3 dificuldades: 3–4 pistas, todas necessárias, uma única solução (força bruta)', () => {
    for (const d of DIFS) {
      for (let seed = 0; seed < SEMENTES; seed++) {
        const m = montarDeducao(seed, d);
        const onde = `seed=${seed} d=${d}`;
        expect(m.pistas.length, onde).toBeGreaterThanOrEqual(3);
        expect(m.pistas.length, onde).toBeLessThanOrEqual(4);
        expect(solucoes(m.pessoas.length, m.pistas), onde).toEqual([m.solucao]);
        for (let i = 0; i < m.pistas.length; i++) {
          const sem = m.pistas.filter((_, j) => j !== i);
          expect(solucoes(m.pessoas.length, sem).length, `${onde} pista ${i} redundante`).toBeGreaterThan(1);
        }
      }
    }
  });
});

describe('velocidade: casos conhecidos', () => {
  it('conta as linhas diferentes', () => {
    const a = ['AG-1234', 'AG-5678', 'AG-9012', 'AG-3456', 'AG-7890'];
    const b = ['AG-1234', 'AG-5687', 'AG-9012', 'AG-3456', 'AG-7880'];
    expect(diferencas(a, b)).toEqual([2, 5]);
    const r = rascContagem(a, b);
    expect(r.certa).toBe('2 linhas');
    expect(r.tabela?.linhas[1]).toEqual([2, 'AG-5678', 'AG-5687']);
  });
});

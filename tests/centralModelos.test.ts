import { describe, expect, it } from 'vitest';
import {
  CHAVE_ETAPAS_MODELOS, comparacaoDoLimiar, dadosDaCentral, ETAPAS_DA_CENTRAL, lerEtapasFeitas, leituraDaAuc, leituraDoKs,
  leituraDoPsi, marcarEtapaFeita, textosDaCentral, fmtPct, fmtReais,
} from '../src/modelos/central';
import { auc, ks, limiarOtimo, psi } from '../src/modelos/metricas';
import { CUSTOS } from '../src/modelos/score';

function kvFalso(): Pick<Storage, 'getItem' | 'setItem'> & { dados: Record<string, string> } {
  const dados: Record<string, string> = {};
  return { dados, getItem: (k) => dados[k] ?? null, setItem: (k, v) => { dados[k] = v; } };
}

describe('Central de Modelos: dados calculados', () => {
  const d = dadosDaCentral();
  it('os números da tela saem das funções puras', () => {
    expect(d.auc).toBe(auc(d.carteira));
    expect(d.ks).toEqual(ks(d.carteira));
    expect(d.otimo).toEqual(limiarOtimo(d.carteira, CUSTOS));
    expect(d.psi.total).toBeCloseTo(psi(d.distDesenv, d.distNova).total, 12);
    expect(d.maus + d.bons).toBe(d.carteira.length);
    expect(dadosDaCentral()).toBe(d); // calculado uma vez
  });
  it('os pontos dos gráficos são poucos (desenho leve) e vão de 0 a 1', () => {
    expect(d.rocDesenho.length).toBeLessThanOrEqual(120);
    expect(d.rocDesenho[0]).toEqual({ fpr: 0, tpr: 0 });
    expect(d.rocDesenho[d.rocDesenho.length - 1]).toEqual({ fpr: 1, tpr: 1 });
    expect(d.ksDesenho.length).toBeLessThanOrEqual(120);
    expect(d.ksDesenho.some((p) => p.score === d.ks.score)).toBe(true);
  });
});

describe('leituras em regra de bolso', () => {
  it('AUC', () => {
    expect(leituraDaAuc(0.55)).toMatch(/fraca/);
    expect(leituraDaAuc(0.81)).toMatch(/boa/);
    expect(leituraDaAuc(0.97)).toMatch(/vazamento/);
  });
  it('KS', () => {
    expect(leituraDoKs(0.15)).toMatch(/fraca/);
    expect(leituraDoKs(0.48)).toMatch(/boa/);
    expect(leituraDoKs(0.8)).toMatch(/vazamento/);
  });
  it('PSI: abaixo de 0,1 estável, de 0,1 a 0,25 atenção, a partir de 0,25 mudança relevante', () => {
    expect(leituraDoPsi(0.05).faixa).toBe('estavel');
    expect(leituraDoPsi(0.1).faixa).toBe('atencao');
    expect(leituraDoPsi(0.14).faixa).toBe('atencao');
    expect(leituraDoPsi(0.25).faixa).toBe('mudanca');
  });
});

describe('comparação do limiar escolhido com o ótimo', () => {
  it('no ótimo e fora dele', () => {
    const d = dadosDaCentral();
    expect(comparacaoDoLimiar(d, d.otimo.limiar).noOtimo).toBe(true);
    const longe = comparacaoDoLimiar(d, 300);
    expect(longe.noOtimo).toBe(false);
    expect(longe.excesso).toBe(d.perdas[300] - d.otimo.perda);
    expect(longe.texto).toContain(fmtReais(d.perdas[300]));
    expect(longe.texto).toContain(fmtReais(d.otimo.perda));
  });
});

describe('etapas', () => {
  it('5 etapas, cada uma com previsão (opções distintas, a certa marcada) e explicação', () => {
    expect(ETAPAS_DA_CENTRAL.map((e) => e.id)).toEqual(['matriz', 'custo', 'ks-auc', 'vazamento', 'psi']);
    const d = dadosDaCentral();
    for (const e of ETAPAS_DA_CENTRAL) {
      const p = e.previsao(d);
      expect(new Set(p.opcoes).size, e.id).toBe(p.opcoes.length);
      expect(p.certa).toBeGreaterThanOrEqual(0);
      expect(p.certa).toBeLessThan(p.opcoes.length);
      expect(e.explicacao(d).length, e.id).toBeGreaterThanOrEqual(2);
    }
    // A certa não fica sempre na mesma posição.
    expect(new Set(ETAPAS_DA_CENTRAL.map((e) => e.previsao(d).certa)).size).toBeGreaterThan(1);
  });
  it('a variável que vaza é a dos dias em atraso no mês seguinte', () => {
    expect(dadosDaCentral().variaveis.filter((v) => v.vaza).map((v) => v.nome)).toEqual(['Dias em atraso no mês seguinte']);
  });
});

describe('textos da Central', () => {
  const textos = textosDaCentral(dadosDaCentral());
  it('vírgula decimal: nenhum número com ponto decimal', () => {
    for (const t of textos) expect(t.match(/\d\.\d{1,2}(?!\d)/)?.[0] ?? '', t).toBe('');
  });
  it('nenhuma norma, artigo ou resolução', () => {
    const norma = /\b(art\.|artigo|resolu[çc][ãa]o|circular|lei n|basileia)/i;
    for (const t of textos) expect(t.match(norma)?.[0] ?? '', t).toBe('');
  });
  it('dizem que os dados e os custos são fictícios e que as faixas são regra de bolso', () => {
    const tudo = textos.join(' ');
    expect(tudo).toMatch(/sintétic/);
    expect(tudo).toMatch(/fictíci/);
    expect(tudo).toMatch(/regra de bolso/);
  });
  it('sem flexão de gênero para quem joga', () => {
    const flexao = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:pront|cert|preparad|atent|sozinh|aprovad)[ao]s?\b|\bpront[ao]s?\s+para\b|\bobrigad[ao]s?\b/i;
    for (const t of textos) expect(t.match(flexao)?.[0] ?? '', t).toBe('');
  });
});

describe('etapas feitas (só no aparelho)', () => {
  it('marca, não repete e ignora lixo guardado', () => {
    const kv = kvFalso();
    expect(lerEtapasFeitas(kv)).toEqual([]);
    marcarEtapaFeita(kv, 'custo');
    marcarEtapaFeita(kv, 'matriz');
    marcarEtapaFeita(kv, 'custo');
    expect(lerEtapasFeitas(kv)).toEqual(['matriz', 'custo']);
    kv.dados[CHAVE_ETAPAS_MODELOS] = '{"x":1}';
    expect(lerEtapasFeitas(kv)).toEqual([]);
    kv.dados[CHAVE_ETAPAS_MODELOS] = '["psi","nada",3]';
    expect(lerEtapasFeitas(kv)).toEqual(['psi']);
    expect(lerEtapasFeitas(undefined)).toEqual([]);
  });
  it('formatos pt-BR', () => {
    expect(fmtReais(539200)).toBe('R$\u00a0539.200');
    expect(fmtPct(0.0815)).toBe('8,2%');
  });
});

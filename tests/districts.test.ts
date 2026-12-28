import { describe, expect, it } from 'vitest';
import { DISTRICTS } from '../src/map/districts';

describe('distritos', () => {
  it('são os 13 do roteiro, na ordem do design', () => {
    expect(DISTRICTS.map((d) => d.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(DISTRICTS.map((d) => d.nome)).toEqual(['Agência Central', 'Tesouraria', 'Câmara de Compensação', 'Arquivo Morto', 'Subsolo',
      'Torre de Risco', 'Sala de Máquinas', 'Laboratório Python', 'Mesa de Análise', 'Observatório', 'Galeria', 'Central de Modelos', 'Conselho']);
  });
  it('cabem no mapa 960x540', () => {
    for (const d of DISTRICTS) {
      expect(d.x).toBeGreaterThan(40); expect(d.x).toBeLessThan(920);
      expect(d.y).toBeGreaterThan(40); expect(d.y).toBeLessThan(500);
    }
  });
  it('cada um tem área do banco e caso-chefe (roteiro aprofundado, emenda 20/12)', () => {
    expect(DISTRICTS).toHaveLength(13);
    for (const d of DISTRICTS) {
      expect(d.area.trim(), `área do distrito ${d.numero}`).not.toBe('');
      expect(d.chefe.trim(), `chefe do distrito ${d.numero}`).not.toBe('');
    }
    expect(new Set(DISTRICTS.map((d) => d.chefe)).size).toBe(13);
  });
  it('o chefe do D1 é o cadastro fantasma e o dos dois saques fica no D2', () => {
    expect(DISTRICTS[0].chefe).toBe('O cadastro fantasma');
    expect(DISTRICTS[0].area).toBe('Atendimento e cadastro');
    expect(DISTRICTS[1].chefe).toBe('Dois saques no mesmo dia em cidades diferentes');
    expect(DISTRICTS[1].area).toBe('Marketing e produtos');
  });
});

import { allCases, casesOfDistrict } from '../src/content/index';
import { emptyProgress, isDistrictUnlocked, recordResult, withPlacement } from '../src/progress/model';

describe('desbloqueio do Distrito 2 com o conteúdo real', () => {
  it('o D2 fica trancado sem o D1 dominado e abre com conceitos do D1 dominados e d1-15 resolvido', () => {
    const cases = allCases();
    const agora = new Date('2026-12-24T12:00:00');
    const conceitosD1 = [...new Set(casesOfDistrict(1).flatMap((c) => c.conceitos))];
    expect(isDistrictUnlocked(2, emptyProgress(), cases)).toBe(false);
    // Só o chefe resolvido não basta.
    const soChefe = recordResult(emptyProgress(), 'd1-15', { correct: true, hintsUsed: 0, errosTolerados: 2 }, agora);
    expect(isDistrictUnlocked(2, soChefe, cases)).toBe(false);
    // Conceitos dominados (pelo nivelamento) sem o chefe também não.
    const dominados = withPlacement(emptyProgress(), conceitosD1, agora);
    expect(isDistrictUnlocked(2, dominados, cases)).toBe(false);
    // Faltando um conceito, segue trancado.
    const quase = recordResult(withPlacement(emptyProgress(), conceitosD1.slice(1), agora), 'd1-15', { correct: true, hintsUsed: 0, errosTolerados: 2 }, agora);
    expect(isDistrictUnlocked(2, quase, cases)).toBe(false);
    const tudo = recordResult(dominados, 'd1-15', { correct: true, hintsUsed: 0, errosTolerados: 2 }, agora);
    expect(isDistrictUnlocked(2, tudo, cases)).toBe(true);
    expect(isDistrictUnlocked(3, tudo, cases)).toBe(false);
  });
});

describe('desbloqueio do Distrito 3 com o conteúdo real', () => {
  it('o D3 fica trancado sem o D2 dominado e abre com conceitos do D2 dominados e d2-18 resolvido', () => {
    const cases = allCases();
    const agora = new Date('2026-12-25T12:00:00');
    const conceitosD1 = [...new Set(casesOfDistrict(1).flatMap((c) => c.conceitos))];
    const conceitosD2 = [...new Set(casesOfDistrict(2).flatMap((c) => c.conceitos))];
    const ok = { correct: true, hintsUsed: 0, errosTolerados: 2 };
    expect(casesOfDistrict(3)).toHaveLength(18);
    // D2 aberto (D1 dominado e d1-15 resolvido), D3 ainda trancado.
    const d2Aberto = recordResult(withPlacement(emptyProgress(), conceitosD1, agora), 'd1-15', ok, agora);
    expect(isDistrictUnlocked(2, d2Aberto, cases)).toBe(true);
    expect(isDistrictUnlocked(3, d2Aberto, cases)).toBe(false);
    // Só o chefe do D2 não basta.
    expect(isDistrictUnlocked(3, recordResult(d2Aberto, 'd2-18', ok, agora), cases)).toBe(false);
    // Conceitos do D2 dominados sem o chefe também não.
    const dominados = withPlacement(emptyProgress(), [...conceitosD1, ...conceitosD2], agora);
    expect(isDistrictUnlocked(3, recordResult(dominados, 'd1-15', ok, agora), cases)).toBe(false);
    // Faltando um conceito do D2, segue trancado.
    const quase = recordResult(withPlacement(emptyProgress(), [...conceitosD1, ...conceitosD2.slice(1)], agora), 'd2-18', ok, agora);
    expect(isDistrictUnlocked(3, quase, cases)).toBe(false);
    const tudo = recordResult(dominados, 'd2-18', ok, agora);
    expect(isDistrictUnlocked(3, tudo, cases)).toBe(true);
    // O D4 ainda não tem casos: continua trancado.
    expect(isDistrictUnlocked(4, tudo, cases)).toBe(false);
  });
});

import { avisosDoMapa } from '../src/progress/desbloqueio';

describe('mapa: o que falta para abrir cada prédio trancado', () => {
  const cases = allCases();
  const agora = new Date('2026-12-25T12:00:00');
  const ok = { correct: true, hintsUsed: 0, errosTolerados: 2 };
  const conceitos = (n: number) => [...new Set(casesOfDistrict(n).flatMap((c) => c.conceitos))];
  it('sem progresso: D2 e D3 trancados com o texto do que falta; D1 aberto e distritos sem casos sem aviso', () => {
    const av = avisosDoMapa(emptyProgress(), cases);
    expect([...av.keys()]).toEqual([2, 3]);
    expect(av.get(3)).toBe('Para abrir a Câmara de Compensação: domine os 6 conceitos da Tesouraria (0/6) e resolva 🎯 Dois saques no mesmo dia em cidades diferentes. '
      + 'Faltam: Resumir com COUNT, SUM, AVG, MIN e MAX; COUNT(*), COUNT(coluna) e COUNT(DISTINCT); Um resumo por grupo com GROUP BY e mais 3. '
      + 'Acerte a revisão dos casos feitos com ajuda ou faça o Nivelamento da Tesouraria.');
  });
  it('com o D2 dominado e o d2-18 resolvido, a Câmara de Compensação abre e sai dos avisos', () => {
    const p = recordResult(withPlacement(emptyProgress(), [...conceitos(1), ...conceitos(2)], agora), 'd1-15', ok, agora);
    expect(avisosDoMapa(p, cases).get(3)).toMatch(/^Para abrir a Câmara de Compensação: resolva 🎯 /);
    expect(avisosDoMapa(recordResult(p, 'd2-18', ok, agora), cases).size).toBe(0);
  });
});

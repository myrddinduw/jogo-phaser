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

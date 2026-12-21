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

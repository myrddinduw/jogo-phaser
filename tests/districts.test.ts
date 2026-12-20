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
});

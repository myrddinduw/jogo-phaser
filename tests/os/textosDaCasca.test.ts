import { describe, expect, it } from 'vitest';
import { emptyProgress } from '../../src/progress/model';
import { primeiraVez, relogio, saudacao, tituloDoSelo } from '../../src/os/textosDaCasca';

describe('textos da casca do AuroraOS', () => {
  it('saudacao pela hora local', () => {
    expect(saudacao(new Date(2026, 0, 14, 4, 59))).toBe('Boa noite');
    expect(saudacao(new Date(2026, 0, 14, 5, 0))).toBe('Bom dia');
    expect(saudacao(new Date(2026, 0, 14, 11, 59))).toBe('Bom dia');
    expect(saudacao(new Date(2026, 0, 14, 12, 0))).toBe('Boa tarde');
    expect(saudacao(new Date(2026, 0, 14, 17, 59))).toBe('Boa tarde');
    expect(saudacao(new Date(2026, 0, 14, 18, 0))).toBe('Boa noite');
  });

  it('relogio: hora com dois dígitos e data curta em português', () => {
    expect(relogio(new Date(2026, 0, 14, 10, 42))).toEqual({ hora: '10:42', data: 'qua., 14 jan.', iso: '2026-01-14T10:42' });
    expect(relogio(new Date(2026, 11, 6, 9, 5))).toEqual({ hora: '09:05', data: 'dom., 6 dez.', iso: '2026-12-06T09:05' });
    expect(relogio(new Date(2026, 4, 2, 0, 0)).data).toBe('sáb., 2 mai.');
  });

  it('primeiraVez: sem registro de caso e sem nivelamento', () => {
    expect(primeiraVez(emptyProgress())).toBe(true);
    expect(primeiraVez({ ...emptyProgress(), placement: { concepts: [], updatedAt: '2026-12-26' } })).toBe(false);
    expect(primeiraVez({ ...emptyProgress(), records: { 'd1-01': {} as never } })).toBe(false);
  });

  it('tituloDoSelo diz ambiente, fase e cargo', () => {
    expect(tituloDoSelo({ fase: 1, cargo: 'Estágio em Dados', selo: 'TREINAMENTO' })).toBe('Ambiente: TREINAMENTO · Fase 1 · Estágio em Dados');
  });
});

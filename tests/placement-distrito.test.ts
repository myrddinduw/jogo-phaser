import { describe, expect, it } from 'vitest';
import { conceitosDoNivelamento, juntarNivelamento } from '../src/progress/placementDistrito';

describe('nivelamento por distrito', () => {
  const d1 = [{ conceitos: ['select', 'where'] }, { conceitos: ['where', 'null'] }];
  const d2 = [{ conceitos: ['group-by'] }, { conceitos: ['having', 'group-by'] }];

  it('conceitos do nivelamento sem repetição', () => {
    expect(conceitosDoNivelamento(d1)).toEqual(['select', 'where', 'null']);
  });
  it('fazer o nivelamento do D2 não apaga os conceitos validados no D1', () => {
    expect(juntarNivelamento(['select', 'where'], d2, ['group-by'])).toEqual(['select', 'where', 'group-by']);
  });
  it('refazer o nivelamento de um distrito substitui só os conceitos dele', () => {
    expect(juntarNivelamento(['select', 'where', 'group-by', 'having'], d2, ['having'])).toEqual(['select', 'where', 'having']);
    expect(juntarNivelamento(['select', 'where', 'group-by'], d1, [])).toEqual(['group-by']);
  });
  it('sem nivelamento anterior fica só o resultado novo, sem repetir', () => {
    expect(juntarNivelamento([], d1, ['where', 'where'])).toEqual(['where']);
  });
});

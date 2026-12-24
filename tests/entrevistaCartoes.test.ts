/** Ajuste de uso da Trilha de Seleção vindo do teste como jogador. */
import { describe, expect, it } from 'vitest';
import type { Historia, ReviewItem } from '../src/progress/model';
import { armadilhaNoIdioma, avisoVolta, diasAteVoltar, partesFaltando, ROTULOS_CARTAO } from '../src/selecao/entrevistaUi';

describe('história STAR: partes que faltam', () => {
  const h = (p: Partial<Historia>): Historia => ({
    id: 'h', titulo: 't', tema: 'x', situacao: '', tarefa: '', acao: '', resultado: '', palavrasChave: [], updatedAt: '', ...p,
  });
  it('lista as letras das partes vazias, na ordem', () => {
    expect(partesFaltando(h({ situacao: 'Num projeto' }))).toEqual(['T', 'A', 'R']);
    expect(partesFaltando(h({ situacao: 'a', tarefa: 'b', acao: '  ', resultado: 'd' }))).toEqual(['A']);
    expect(partesFaltando(h({ situacao: 'a', tarefa: 'b', acao: 'c', resultado: 'd' }))).toEqual([]);
  });
});

describe('cartões técnicos em English', () => {
  it('rótulos nos dois idiomas', () => {
    expect(ROTULOS_CARTAO.en).toMatchObject({ mostrar: 'Show answer', exemplo: 'Example', armadilha: 'Pitfall', sabia: 'I knew it', naoSabia: "I didn't know", fonte: 'Source' });
    expect(ROTULOS_CARTAO.pt).toMatchObject({ mostrar: 'Mostrar resposta', exemplo: 'Exemplo', armadilha: 'Armadilha', sabia: 'Eu sabia', naoSabia: 'Não sabia', fonte: 'Fonte' });
  });
  it('armadilha só em português: mostra em pt e avisa no inglês', () => {
    expect(armadilhaNoIdioma('Cuidado com NULL.', 'en')).toEqual({ texto: 'Cuidado com NULL.', soEmPt: true });
    expect(armadilhaNoIdioma('Cuidado com NULL.', 'pt')).toEqual({ texto: 'Cuidado com NULL.', soEmPt: false });
    expect(armadilhaNoIdioma({ pt: 'Cuidado.', en: 'Careful.' }, 'en')).toEqual({ texto: 'Careful.', soEmPt: false });
    expect(armadilhaNoIdioma({ pt: 'Cuidado.' }, 'en')).toEqual({ texto: 'Cuidado.', soEmPt: true });
  });
  it('dias até o cartão voltar, pela revisão', () => {
    const rev = (due: string, done?: boolean): Record<string, ReviewItem> => ({ 'tec:c': { caseId: 'tec:c', step: 1, due, done, updatedAt: '' } });
    expect(diasAteVoltar(rev('2026-12-27'), 'c', '2026-12-24')).toBe(3);
    expect(diasAteVoltar(rev('2027-01-01'), 'c', '2026-12-30')).toBe(2);
    expect(diasAteVoltar(rev('2026-12-27', true), 'c', '2026-12-24')).toBeNull();
    expect(diasAteVoltar({}, 'c', '2026-12-24')).toBeNull();
  });
  it('aviso curto de quando volta', () => {
    expect(avisoVolta(1, 'pt')).toBe('Volta em 1 dia.');
    expect(avisoVolta(3, 'pt')).toBe('Volta em 3 dias.');
    expect(avisoVolta(1, 'en')).toBe('Back in 1 day.');
    expect(avisoVolta(7, 'en')).toBe('Back in 7 days.');
    expect(avisoVolta(null, 'pt')).toBe('Cartão dominado: não volta mais.');
  });
});

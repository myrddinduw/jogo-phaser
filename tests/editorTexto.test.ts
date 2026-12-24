import { describe, expect, it } from 'vitest';
import { docInicialDoEditor, PLACEHOLDER_EDITOR } from '../src/ui/editorTexto';

describe('texto inicial do editor SQL', () => {
  it('o comentário de partida vira documento vazio (aparece como placeholder com contraste)', () => {
    expect(docInicialDoEditor('-- escreva sua consulta aqui\n')).toBe('');
    expect(docInicialDoEditor('-- escreva sua consulta aqui')).toBe('');
    expect(PLACEHOLDER_EDITOR).toMatch(/escreva sua consulta/);
  });
  it('consulta de verdade (achar-erro, rascunho) fica como está', () => {
    expect(docInicialDoEditor('SELECT 1')).toBe('SELECT 1');
    expect(docInicialDoEditor('-- escreva sua consulta aqui\nSELECT 1')).toBe('-- escreva sua consulta aqui\nSELECT 1');
    expect(docInicialDoEditor('')).toBe('');
  });
});

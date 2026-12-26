import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Os textos da interface falam com quem joga por "você", sem flexão de gênero. Mesma heurística do teste do lote 3
 * (tests/d2-lote3.test.ts), mais "você … sozinho/sozinha", "pronto/pronta para" e "obrigado/obrigada".
 * Varre src/ui/**\/*.tsx e src/os/**\/*.tsx (e os .ts de lá) sem os comentários (strings JSX e literais ficam), com os espaços e quebras de linha
 * juntados (o texto JSX quebra linhas no meio da frase). No código, "(a)" de gênero só conta depois de "o"
 * ("conectado(a)"), para não pegar chamadas como f(a).
 */
const FLEXAO = [
  /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad)[ao]s?\b|[a-zà-ú]o\(a\)/i,
  /\bvocê\s[^.!?<>{}]{0,40}?\bsozinh[ao]s?\b/i,
  /\bpront[ao]s?\s+para\b/i,
  /\bobrigad[ao]s?\b/i,
];

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : /\.tsx?$/.test(p) ? [p] : [];
  });
}
const semComentarios = (src: string) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
  .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

describe('textos da interface sem flexão de gênero para quem joga', () => {
  it('a heurística pega os casos típicos e deixa passar o resto', () => {
    expect(FLEXAO.some((r) => r.test('para você lembrar sozinho'))).toBe(true);
    expect(FLEXAO.some((r) => r.test('Pronta para o próximo?'))).toBe(true);
    expect(FLEXAO.some((r) => r.test('Obrigado por jogar'))).toBe(true);
    expect(FLEXAO.some((r) => r.test('Agora você está pronta'))).toBe(true);
    expect(FLEXAO.some((r) => r.test('ele abre sozinho se você errar'))).toBe(false);
    expect(FLEXAO.some((r) => r.test('campo obrigatório'))).toBe(false);
    expect(FLEXAO.some((r) => r.test('conectado(a)'))).toBe(true);
    expect(FLEXAO.some((r) => r.test('setArea(a)'))).toBe(false);
  });
  it('nenhum .tsx ou .ts de src/ui e src/os', () => {
    const achados: string[] = [];
    for (const f of ['src/ui', 'src/os'].flatMap(arquivos)) {
      const texto = semComentarios(readFileSync(f, 'utf8')).replace(/\s+/g, ' ');
      for (const r of FLEXAO) for (const m of texto.matchAll(new RegExp(r.source, 'gi'))) achados.push(`${f}: ${m[0]}`);
    }
    expect(achados).toEqual([]);
  });
});

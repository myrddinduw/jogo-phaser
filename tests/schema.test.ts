import { describe, expect, it } from 'vitest';
import { isMobileFriendly, parseCase, serializeRows } from '../src/content/schema';

const base = `
id: t-01
distrito: 1
ordem: 1
titulo: Teste
tipo: investigacao
conceitos: [select-colunas]
historia: h
pergunta: p
pistas: [a]
dicas: [d1, d2, d3]
explicacao: e
consulta_oficial: SELECT 1
`;

describe('parseCase', () => {
  it('converte snake_case e aplica padrões de correção', () => {
    const c = parseCase(base, 'x.yaml');
    expect(c.consultaOficial).toBe('SELECT 1');
    expect(c.chefe).toBe(false);
    expect(c.correcao).toEqual({ ordem: false, tolerancia: 0.001, nomesColunas: false, antiDecoreba: false });
    expect(c.permiteVazio).toBe(false);
  });
  it('exige exatamente 3 dicas, citando o arquivo', () => {
    expect(() => parseCase(base.replace('[d1, d2, d3]', '[d1, d2]'), 'c.yaml')).toThrow(/c\.yaml: .*3 dicas/);
    expect(() => parseCase(base.replace('dicas: [d1, d2, d3]\n', ''), 'c.yaml')).toThrow(/c\.yaml/);
  });
  it('recusa tipo desconhecido', () => {
    expect(() => parseCase(base.replace('tipo: investigacao', 'tipo: quiz'), 'c.yaml')).toThrow(/tipo/);
  });
  it('investigação exige consulta_oficial', () => {
    expect(() => parseCase(base.replace('consulta_oficial: SELECT 1\n', ''), 'c.yaml')).toThrow(/consulta_oficial/);
  });
  it('resposta deve apontar para uma opção existente', () => {
    const logica = base.replace('tipo: investigacao', 'tipo: logica').replace('consulta_oficial: SELECT 1\n', 'opcoes: [a, b]\nresposta: 2\n');
    expect(() => parseCase(logica, 'c.yaml')).toThrow(/resposta/);
    expect(parseCase(logica.replace('resposta: 2', 'resposta: 1'), 'c.yaml').resposta).toBe(1);
  });
  it('sabe quais tipos servem no celular', () => {
    const c = parseCase(base, 'x.yaml');
    expect(isMobileFriendly(c)).toBe(false);
    expect(isMobileFriendly({ ...c, tipo: 'logica' })).toBe(true);
    expect(isMobileFriendly({ ...c, tipo: 'achar-erro' })).toBe(true);
  });
});

describe('serializeRows', () => {
  it('formata linhas para as opções de prever a saída', () => {
    expect(serializeRows([['1', 'Ana'], ['2', null]])).toBe('1, Ana | 2, NULL');
    expect(serializeRows([])).toBe('(nenhuma linha)');
  });
});

describe('textos dos casos', () => {
  it('quebra de linha simples vira espaço; linha em branco separa parágrafos', () => {
    const c = parseCase(base.replace('historia: h', 'historia: |\n  linha um\n  continua\n\n  novo parágrafo'), 'x.yaml');
    expect(c.historia).toBe('linha um continua\n\nnovo parágrafo');
  });
});

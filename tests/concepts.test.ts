import { describe, expect, it } from 'vitest';
import { parseConcepts } from '../src/content/concepts';
import { conceptCard, conceptCards } from '../src/content/index';

const card = `
distrito: 1
cartoes:
  - id: null-logica
    titulo: NULL não é valor
    resumo: NULL quer dizer "não sei". Comparar com NULL dá desconhecido.
    exemplo_resolvido:
      consulta: SELECT id FROM fones_mini WHERE telefone IS NULL
      tabela_mini:
        nome: fones_mini
        colunas: [id INTEGER, telefone VARCHAR]
        linhas:
          - [1, "1111"]
          - [2, null]
      resultado: "2"
      comentario: IS NULL pergunta se o valor falta.
    exemplo_lacuna:
      consulta_com_lacuna: SELECT id FROM fones_mini WHERE telefone ___ NULL
      opcoes: ["IS", "="]
      resposta: 0
    armadilha: "= NULL nunca é verdadeiro."
`;

describe('cartões de conceito', () => {
  it('lê o formato snake_case e converte para camelCase', () => {
    const [c] = parseConcepts(card, 'k.yaml');
    expect(c.id).toBe('null-logica');
    expect(c.distrito).toBe(1);
    expect(c.exemploResolvido.tabelaMini.nome).toBe('fones_mini');
    expect(c.exemploResolvido.resultado).toBe('2');
    expect(c.exemploLacuna).toEqual({ consultaComLacuna: 'SELECT id FROM fones_mini WHERE telefone ___ NULL', opcoes: ['IS', '='], resposta: 0 });
    expect(c.armadilha).toBe('= NULL nunca é verdadeiro.');
  });
  it('resumo tem no máximo 4 frases', () => {
    const longo = card.replace(/resumo: .*/, 'resumo: Um. Dois. Três. Quatro. Cinco.');
    expect(() => parseConcepts(longo, 'k.yaml')).toThrow(/k\.yaml: null-logica: .*resumo/);
    expect(() => parseConcepts(card.replace(/resumo: .*/, 'resumo: Custa R$ 10.000 por mês. Dois. Três. Quatro.'), 'k.yaml')).not.toThrow();
  });
  it('a mini-tabela termina em _mini e a consulta com lacuna tem exatamente uma lacuna ___', () => {
    expect(() => parseConcepts(card.replace(/fones_mini/g, 'fones'), 'k.yaml')).toThrow(/_mini/);
    expect(() => parseConcepts(card.replace('telefone ___ NULL', 'telefone IS NULL'), 'k.yaml')).toThrow(/___/);
  });
  it('a resposta da lacuna aponta para uma opção', () => {
    expect(() => parseConcepts(card.replace('resposta: 0', 'resposta: 5'), 'k.yaml')).toThrow(/resposta/);
  });
  it('exige os campos do cartão', () => {
    expect(() => parseConcepts(card.replace(/ +armadilha: .*\n/, ''), 'k.yaml')).toThrow(/armadilha/);
    expect(() => parseConcepts(card.replace(/ +comentario: .*\n/, ''), 'k.yaml')).toThrow(/comentario/);
  });
});

describe('cartões do Distrito 1', () => {
  it('existem os 6 cartões e conceptCard acha pelo id', () => {
    const ids = conceptCards(1).map((c) => c.id).sort();
    expect(ids).toEqual(['null-logica', 'operadores-logicos', 'ordenacao-limite', 'qualidade-dados', 'select-colunas', 'where-filtros']);
    expect(conceptCard('null-logica')?.titulo).toBeTruthy();
    expect(conceptCard('nao-existe')).toBeUndefined();
    expect(conceptCards(99)).toEqual([]);
  });
});

describe('cartões do Distrito 2', () => {
  it('distrito 2 tem os 6 cartões na ordem do spec', () => {
    expect(conceptCards(2).map((c) => c.id)).toEqual(['agregacao', 'contagem-distinta', 'group-by', 'having', 'case-when', 'media-de-medias']);
    for (const c of conceptCards(2)) {
      expect(c.titulo, c.id).toBeTruthy();
      expect(c.armadilha.length, `${c.id}: armadilha curta para o celular`).toBeLessThanOrEqual(260);
    }
  });
});

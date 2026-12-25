import { describe, expect, it } from 'vitest';
import { fillGap, parseConcepts } from '../src/content/concepts';
import { conceptCard, conceptCards } from '../src/content/index';
import { createNodeRunner } from './node/duckNode';
import { rodarNasMinis } from './node/miniTabelas';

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

// Mini de JOIN do spec do Distrito 3 (§5): cartoes_mini × clientes_mini.
const cardJoin = `
distrito: 3
cartoes:
  - id: inner-join
    titulo: INNER JOIN
    resumo: O JOIN junta linhas das duas tabelas pela chave. Sem par, a linha some.
    exemplo_resolvido:
      consulta: SELECT k.id, c.nome FROM cartoes_mini k JOIN clientes_mini c ON c.id = k.cliente_id ORDER BY k.id
      tabela_mini:
        nome: cartoes_mini
        colunas: [id INTEGER, cliente_id INTEGER]
        linhas: [[10, 1], [11, 1], [12, 3]]
      tabela_mini_2:
        nome: clientes_mini
        colunas: [id INTEGER, nome VARCHAR]
        linhas: [[1, Ana], [2, Bia]]
      resultado: "10, Ana | 11, Ana"
      comentario: O cartão 12 aponta para o cliente 3, que não existe, e some.
    exemplo_lacuna:
      consulta_com_lacuna: SELECT k.id, c.nome FROM cartoes_mini k JOIN clientes_mini c ON ___ ORDER BY k.id
      opcoes: ["c.id = k.cliente_id", "c.id = k.id"]
      resposta: 0
    armadilha: Ligar pela coluna errada também roda, mas junta as linhas erradas.
`;

describe('cartão com duas mini-tabelas (tabela_mini_2)', () => {
  it('lê tabela_mini_2; exige _mini e nome diferente da tabela_mini', () => {
    const [c] = parseConcepts(cardJoin, 'k.yaml');
    expect(c.exemploResolvido.tabelaMini2?.nome).toBe('clientes_mini');
    expect(parseConcepts(card, 'k.yaml')[0].exemploResolvido.tabelaMini2).toBeUndefined();
    expect(() => parseConcepts(cardJoin.replace('nome: clientes_mini', 'nome: clientes'), 'k.yaml')).toThrow(/inner-join: tabela_mini_2: .*_mini/);
    expect(() => parseConcepts(cardJoin.replace('nome: clientes_mini', 'nome: cartoes_mini'), 'k.yaml')).toThrow(/tabela_mini_2: .*mesmo nome/);
  });

  it('cartão com tabela_mini_2 roda o exemplo resolvido e a lacuna', async () => {
    const [c] = parseConcepts(cardJoin, 'k.yaml');
    const db = await createNodeRunner(1);
    const tabelas = [c.exemploResolvido.tabelaMini, c.exemploResolvido.tabelaMini2];
    expect(await rodarNasMinis(db, tabelas, c.exemploResolvido.consulta)).toBe('10, Ana | 11, Ana');
    expect(await rodarNasMinis(db, tabelas, fillGap(c, 0))).toBe(c.exemploResolvido.resultado);
    expect(await rodarNasMinis(db, tabelas, fillGap(c, 1))).not.toBe(c.exemploResolvido.resultado);
  }, 60_000);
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

describe('cartões do Distrito 3', () => {
  const cards = conceptCards(3);
  const COM_JOIN = ['inner-join', 'cardinalidade', 'left-join', 'anti-join', 'self-join'];

  it('distrito 3 tem os 6 cartões na ordem do spec', () => {
    expect(cards.map((c) => c.id)).toEqual(['chaves', 'inner-join', 'cardinalidade', 'left-join', 'anti-join', 'self-join']);
    for (const c of cards) {
      expect(c.titulo, c.id).toBeTruthy();
      expect(c.armadilha.length, `${c.id}: armadilha curta para o celular`).toBeLessThanOrEqual(260);
    }
  });

  it('cartões de JOIN usam duas mini-tabelas; consultas sem subconsulta nem CTE (D5)', () => {
    for (const c of cards) {
      if (COM_JOIN.includes(c.id) && c.id !== 'self-join') expect(c.exemploResolvido.tabelaMini2, c.id).toBeDefined();
      for (const sql of [c.exemploResolvido.consulta, c.exemploLacuna.consultaComLacuna]) {
        expect(sql, c.id).not.toMatch(/\(\s*SELECT\b|\bWITH\b/i);
        if (/\bJOIN\b/i.test(sql)) expect(sql, `${c.id}: JOIN com ON`).toMatch(/\bON\b/i);
      }
    }
  });

  it('distrito 3: exemplo resolvido e lacuna rodam com as duas mini-tabelas', async () => {
    const db = await createNodeRunner(1);
    for (const c of cards) {
      const tabelas = [c.exemploResolvido.tabelaMini, c.exemploResolvido.tabelaMini2];
      expect(await rodarNasMinis(db, tabelas, c.exemploResolvido.consulta), c.id).toBe(c.exemploResolvido.resultado);
      expect(await rodarNasMinis(db, tabelas, fillGap(c, c.exemploLacuna.resposta)), c.id).toBe(c.exemploResolvido.resultado);
    }
  }, 60_000);

  it('distrito 3: as respostas das lacunas não ficam todas na mesma posição do YAML', () => {
    const pos = cards.map((c) => c.exemploLacuna.resposta);
    expect(new Set(pos).size, JSON.stringify(pos)).toBeGreaterThanOrEqual(3);
  });
});

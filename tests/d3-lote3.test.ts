// Distrito 3, lote 3 (d3-13 a d3-18): números das histórias e explicações (semente 1) e padrões plantados
// conferidos nas sementes 1 e 2 (spec docs/superpowers/specs/2026-12-25-distrito-3-design.md §4). Os testes gerais
// de conteúdo (consulta roda, estabilidade, peças, anti-decoreba) ficam em tests/content.test.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import { caseById } from '../src/content/index';
import type { Case } from '../src/content/schema';
import { compareResults } from '../src/engine/compare';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner;
beforeAll(async () => {
  [A, B] = await Promise.all([createNodeRunner(1), createNodeRunner(2)]);
}, 60000); // a suíte inteira em paralelo pode passar dos 10 s padrão

const caso = (id: string): Case => {
  const c = caseById(id);
  if (!c) throw new Error(`caso ${id} não encontrado`);
  return c;
};
const linhas = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows;
const um = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows[0][0];
const col = async (db: NodeRunner, sql: string, i = 0) => (await linhas(db, sql)).map((r) => r[i]);
/** Texto da tela (história, pergunta, explicação, pistas, dicas, etapas) para conferir os números citados. */
const texto = (c: Case) =>
  [c.historia, c.pergunta, c.explicacao, ...c.pistas, ...c.dicas, ...(c.etapas ?? []).map((e) => e.pergunta)].join('\n');
const consultas = (c: Case) => [c.consultaOficial, ...(c.etapas ?? []).map((e) => e.consultaOficial)].filter(Boolean) as string[];
const IDS = ['d3-13', 'd3-14', 'd3-15', 'd3-16', 'd3-17', 'd3-18'];

describe('Distrito 3, lote 3: formato', () => {
  it('os 6 casos existem, no distrito 3, com ordem = número, tipo, área, conceitos e reflexão', () => {
    for (const id of IDS) {
      const c = caso(id);
      expect(c.distrito, id).toBe(3);
      expect(c.ordem, id).toBe(Number(id.slice(3)));
      expect(c.reflexao, id).toBeTruthy();
      expect(c.dicas, id).toHaveLength(3);
    }
    expect(IDS.map((id) => caso(id).tipo)).toEqual(['dados-sujos', 'investigacao', 'investigacao', 'dados-sujos', 'montar-pecas', 'investigacao']);
    expect(IDS.map((id) => caso(id).area)).toEqual(['cartoes', 'fraude', 'cartoes', 'cartoes', 'cadastro', 'cartoes']);
    expect(IDS.map((id) => caso(id).conceitos)).toEqual([
      ['anti-join', 'chaves'], ['self-join'], ['anti-join', 'left-join'], ['self-join'], ['self-join', 'chaves'],
      ['left-join', 'cardinalidade', 'chaves'],
    ]);
  });
  it('o chefe é o d3-18: chefe, anti-decoreba, ordem, dificuldade 3 e o último do distrito', () => {
    const c = caso('d3-18');
    expect(c.chefe).toBe(true);
    expect(c.correcao.antiDecoreba).toBe(true);
    expect(c.correcao.ordem).toBe(true);
    expect(c.dificuldade).toBe(3);
    for (const id of IDS.slice(0, 5)) expect(caso(id).chefe, id).toBe(false);
    // anti-decoreba só com GROUP BY (a cópia decorada de JOIN sem GROUP BY daria "Ambiguous reference")
    for (const id of IDS) if (caso(id).correcao.antiDecoreba) expect(caso(id).consultaOficial, id).toMatch(/\bGROUP BY\b/);
  });
  it('consultas oficiais: JOIN explícito com ON, colunas com apelido, sem sintaxe proibida do D3', () => {
    const proibido = /\b(using|natural|right|full|semi|anti|asof|positional|cross|with)\b|\(\s*select\b|select\s+\*|\bfrom\s+\w+\s+\w+\s*,/i;
    for (const id of IDS) for (const sql of consultas(caso(id))) {
      expect(sql, id).toMatch(/\bjoin\b/i);
      expect(sql.match(proibido)?.[0] ?? '', id).toBe('');
      // todo JOIN tem o seu ON logo depois de "JOIN tabela apelido"
      const joins = sql.match(/\bjoin\s+\w+\s+\w+\s+on\b/gi)?.length ?? 0;
      expect(joins, id).toBe(sql.match(/\bjoin\b/gi)!.length);
    }
  });
  it('d3-15 tem 2 etapas e a consulta oficial do caso é a da última', () => {
    const c = caso('d3-15');
    expect(c.etapas).toHaveLength(2);
    expect(c.consultaOficial).toBe(c.etapas![1].consultaOficial);
  });
  it('textos curtos: história com até 4 frases e pergunta com até 2', () => {
    const frases = (s: string) => (s.match(/[.?!:](\s|$)/g) ?? []).length;
    for (const id of IDS) {
      const c = caso(id);
      const historia = c.historia.split('\n').filter((l) => !l.startsWith('🎯')).join(' ');
      expect(frases(historia), `${id} história`).toBeLessThanOrEqual(4);
      for (const p of [c.pergunta, ...(c.etapas ?? []).map((e) => e.pergunta)]) expect(frases(p), `${id} pergunta`).toBeLessThanOrEqual(2);
    }
  });
  it('texto da tela sem flexão de gênero para quem joga', () => {
    const flexao = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad)[ao]s?\b|\w\(a\)/i;
    for (const id of IDS) {
      const c = caso(id);
      expect([texto(c), c.reflexao ?? ''].join('\n').match(flexao)?.[0] ?? '', id).toBe('');
    }
  });
});

describe('d3-13: cartões que ninguém emitiu', () => {
  it('3 compras órfãs em cada semente, com ids diferentes, e cartao_id fora de cartoes', async () => {
    const c = caso('d3-13');
    expect(await linhas(A, c.consultaOficial!)).toEqual([['1093', '326', '2167.10'], ['1094', '338', '219.56'], ['1095', '333', '679.94']]);
    expect(await col(B, c.consultaOficial!)).toEqual(['1118', '1119', '1120']);
    for (const db of [A, B]) {
      const max = Number(await um(db, 'SELECT MAX(id) FROM cartoes'));
      for (const k of await col(db, c.consultaOficial!, 1)) expect(Number(k)).toBeGreaterThan(max);
    }
  });
  it('números citados batem com a semente 1', async () => {
    const t = texto(caso('d3-13'));
    expect(await um(A, 'SELECT COUNT(*) FROM cartoes')).toBe('323');
    expect(await um(A, 'SELECT MAX(id) FROM cartoes')).toBe('323');
    expect(await um(A, `SELECT SUM(t.valor) FROM cartoes_transacoes t LEFT JOIN cartoes k ON k.id = t.cartao_id WHERE k.id IS NULL`)).toBe('3066.60');
    const total = Number(await um(A, 'SELECT COUNT(*) FROM cartoes_transacoes'));
    const inner = Number(await um(A, 'SELECT COUNT(*) FROM cartoes_transacoes t JOIN cartoes k ON k.id = t.cartao_id'));
    expect(total - inner).toBe(3);
    for (const n of ['323', '3 compras', 'R$ 3.066,60', '326, 338 e 333']) expect(t, n).toContain(n);
  });
});

describe('d3-14: os dois saques, lado a lado', () => {
  const contasChefeD2 = `SELECT conta_id FROM transacoes WHERE tipo = 'saque' GROUP BY conta_id, data_transacao
    HAVING COUNT(DISTINCT cidade) > 1 ORDER BY conta_id, data_transacao`;
  it('os pares batem com as contas do chefe do D2 e <> dá o dobro (sementes 1 e 2)', async () => {
    const c = caso('d3-14');
    const oficial = c.consultaOficial!;
    const diferente = oficial.replace('b.cidade > a.cidade', 'b.cidade <> a.cidade');
    const semSaque = oficial.replace("WHERE a.tipo = 'saque' AND b.tipo = 'saque'\n", '');
    expect(diferente).not.toBe(oficial);
    expect(semSaque).not.toBe(oficial);
    const esperado = { 1: [6, 12, 25], 2: [6, 12, 22] } as const;
    for (const [seed, db] of [[1, A], [2, B]] as const) {
      expect(await col(db, oficial), `semente ${seed}`).toEqual(await col(db, contasChefeD2));
      const certo = await db.run(oficial);
      const n = [certo.rows.length];
      for (const sql of [diferente, semSaque]) {
        const r = await db.run(sql);
        expect(compareResults(r, certo, c.correcao).ok).toBe(false);
        n.push(r.rows.length);
      }
      expect(n, `semente ${seed}`).toEqual(esperado[seed]);
    }
    expect(await col(A, oficial)).toEqual(['8', '97', '115', '120', '133', '392']);
    expect(await col(B, oficial)).toEqual(['3', '16', '106', '194', '216', '232']);
  });
  it('números citados batem com a semente 1', async () => {
    const c = caso('d3-14');
    expect((await linhas(A, c.consultaOficial!))[0]).toEqual(['8', '2024-05-14', 'Curitiba', 'Porto Alegre']);
    const t = texto(c);
    for (const n of ['6 pares', 'conta 8', 'Curitiba', 'Porto Alegre', '2024-05-14', '12 linhas', '25 pares']) expect(t, n).toContain(n);
  });
});

describe('d3-15: duas pontas soltas', () => {
  const full = `SELECT COUNT(*) FROM cartoes_transacoes t FULL JOIN liquidacoes l ON l.transacao_id = t.id
    WHERE (t.status = 'aprovada' AND l.id IS NULL) OR t.id IS NULL`;
  it('etapa 1 + etapa 2 = FULL OUTER JOIN filtrado (sementes 1 e 2)', async () => {
    const c = caso('d3-15');
    const esperado = { 1: [3, 4, 7], 2: [2, 3, 5] } as const;
    for (const [seed, db] of [[1, A], [2, B]] as const) {
      const e1 = (await linhas(db, c.etapas![0].consultaOficial)).length;
      const e2 = (await linhas(db, c.etapas![1].consultaOficial)).length;
      const f = Number(await um(db, full));
      expect([e1, e2, f], `semente ${seed}`).toEqual(esperado[seed]);
    }
    expect(await col(A, c.etapas![0].consultaOficial)).toEqual(['41', '862', '863']);
    expect(await col(B, c.etapas![0].consultaOficial)).toEqual(['230', '339']);
    expect(await col(A, c.etapas![1].consultaOficial)).toEqual(['1614', '1615', '1616', '1617']);
    expect(await col(B, c.etapas![1].consultaOficial)).toEqual(['1790', '1791', '1792']);
  });
  it('sem o filtro de aprovada, a etapa 1 pega as negadas (números da semente 1)', async () => {
    const c = caso('d3-15');
    const semStatus = c.etapas![0].consultaOficial.replace("t.status = 'aprovada' AND ", '');
    expect(semStatus).not.toBe(c.etapas![0].consultaOficial);
    expect((await linhas(A, semStatus)).length).toBe(113);
    expect(await um(A, "SELECT COUNT(*) FROM cartoes_transacoes WHERE status = 'negada'")).toBe('110');
    const t = texto(c);
    for (const n of ['3 compras', '41, 862 e 863', '4 liquidações', '1614 a 1617', '113', '110 negadas', 'as 7 pontas', 'MySQL']) expect(t, n).toContain(n);
  });
});

describe('d3-16: cobrança em dobro', () => {
  it('pares = duplicadas plantadas; <> dá o dobro; só cartão e data dá mais (sementes 1 e 2)', async () => {
    const c = caso('d3-16');
    const oficial = c.consultaOficial!;
    const diferente = oficial.replace('t2.id > t1.id', 't2.id <> t1.id');
    const soCartaoData = oficial
      .replace(' AND t2.estabelecimento_id = t1.estabelecimento_id', '')
      .replace(' AND t2.valor = t1.valor', '');
    expect(diferente).not.toBe(oficial);
    expect(soCartaoData).not.toBe(oficial);
    const esperado = { 1: [5, 10, 6], 2: [7, 14, 8] } as const;
    for (const [seed, db] of [[1, A], [2, B]] as const) {
      const certo = await db.run(oficial);
      const n = [certo.rows.length];
      for (const sql of [diferente, soCartaoData]) {
        const r = await db.run(sql);
        expect(compareResults(r, certo, c.correcao).ok).toBe(false);
        n.push(r.rows.length);
      }
      expect(n, `semente ${seed}`).toEqual(esperado[seed]);
    }
    expect((await linhas(A, oficial)).map((r) => `${r[0]}→${r[1]}`)).toEqual(['392→1099', '457→1096', '513→1097', '713→1098', '759→1100']);
  });
  it('números citados batem com a semente 1', async () => {
    const c = caso('d3-16');
    const r = await linhas(A, c.consultaOficial!);
    expect(r.find((x) => x[0] === '713')).toEqual(['713', '1098', '302', '2024-09-27', '4002.21']);
    expect(Math.max(...r.map((x) => Number(x[4])))).toBe(4002.21);
    expect(await linhas(A, 'SELECT id, valor FROM cartoes_transacoes WHERE id IN (298, 625) ORDER BY id')).toEqual([['298', '171.10'], ['625', '131.54']]);
    const t = texto(c);
    for (const n of ['5 cobranças', 'compra 713', 'R$ 4.002,21', '1098', '10 linhas', 'saem 6', 'compra 298', 'R$ 171,10', '625', 'R$ 131,54']) expect(t, n).toContain(n);
  });
});

describe('d3-17: o mesmo CPF, dois cadastros', () => {
  it('6 pares em cada semente e as peças certas formam a consulta oficial', async () => {
    const c = caso('d3-17');
    expect((await linhas(A, c.consultaOficial!)).length).toBe(6);
    expect((await linhas(B, c.consultaOficial!)).length).toBe(6);
    const montada = c.respostaPecas!.map((i) => c.pecas![i]).join(' ');
    for (const db of [A, B]) expect(compareResults(await db.run(montada), await db.run(c.consultaOficial!), c.correcao).ok).toBe(true);
  });
  it('as iscas dão outro resultado: <> 12, LEFT 300 (294 com NULL), WHERE a.id = b.id nenhuma linha', async () => {
    const c = caso('d3-17');
    const pecas = c.pecas!;
    const montar = (troca: Record<string, string>) => c.respostaPecas!.map((i) => troca[pecas[i]] ?? pecas[i]).join(' ');
    const join = pecas.find((p) => p.startsWith('JOIN'))!;
    const maior = pecas.find((p) => p.includes('b.id > a.id'))!;
    const iscaDif = pecas.find((p) => p.includes('b.id <> a.id'))!;
    const iscaLeft = pecas.find((p) => p.startsWith('LEFT JOIN'))!;
    const iscaWhere = pecas.find((p) => p.startsWith('WHERE'))!;
    expect(iscaWhere).toBe('WHERE a.id = b.id');
    const certo = await A.run(c.consultaOficial!);
    const dif = await A.run(montar({ [maior]: iscaDif }));
    expect(dif.rows.length).toBe(12);
    const left = await A.run(montar({ [join]: iscaLeft }));
    expect(left.rows.length).toBe(300);
    expect(left.rows.filter((r) => r[1] === null).length).toBe(294);
    const where = await A.run(montar({ [maior]: `${maior} ${iscaWhere}` }));
    expect(where.rows.length).toBe(0);
    for (const r of [dif, left, where]) expect(compareResults(r, certo, c.correcao).ok).toBe(false);
  });
  it('números citados batem com a semente 1', async () => {
    const c = caso('d3-17');
    expect((await linhas(A, c.consultaOficial!))[0].slice(0, 2)).toEqual(['32', '296']);
    expect(await um(A, 'SELECT nome FROM clientes WHERE id = 32')).toBe('Bruno Almeida');
    expect(await um(A, 'SELECT COUNT(*) FROM clientes')).toBe('300');
    const t = texto(c);
    for (const n of ['6 CPFs', '6 pares', 'Bruno Almeida', 'ids 32 e 296', '12 linhas', '300', '294']) expect(t, n).toContain(n);
  });
});

describe('d3-18 chefe: conciliação de duas fontes que não batem', () => {
  it('4 a 8 linhas em cada semente, com ids diferentes (copiar ids falha)', async () => {
    const c = caso('d3-18');
    const a = await col(A, c.consultaOficial!), b = await col(B, c.consultaOficial!);
    expect(a).toEqual(['41', '389', '568', '594', '862', '863']);
    expect(b).toEqual(['230', '339', '347', '526', '1013']);
    for (const n of [a.length, b.length]) { expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(8); }
    expect(a.filter((x) => b.includes(x))).toEqual([]);
  });
  it('WHERE, INNER, sem COALESCE, SUM(t.valor) e sem status dão resultados diferentes do oficial (sementes 1 e 2)', async () => {
    const c = caso('d3-18');
    const oficial = c.consultaOficial!;
    const noWhere = oficial
      .replace(" AND l.status = 'liquidada'", '')
      .replace("WHERE t.status = 'aprovada'", "WHERE t.status = 'aprovada' AND l.status = 'liquidada'");
    const inner = oficial.replace('LEFT JOIN', 'JOIN');
    const semCoalesce = oficial.replace('HAVING COALESCE(SUM(l.valor), 0) <> t.valor', 'HAVING SUM(l.valor) <> t.valor');
    const somaInflada = oficial.replace('<> t.valor', '<> SUM(t.valor)');
    const semStatus = oficial.replace(" AND l.status = 'liquidada'", '');
    const semAprovada = oficial.replace("WHERE t.status = 'aprovada'\n", '');
    const armadilhas = [noWhere, inner, semCoalesce, somaInflada, semStatus, semAprovada];
    for (const sql of armadilhas) expect(sql).not.toBe(oficial);
    const esperado = { 1: [1, 1, 1, 235, 8, 116], 2: [2, 2, 2, 267, 7, 76] } as const;
    for (const [seed, db] of [[1, A], [2, B]] as const) {
      const certo = await db.run(oficial);
      const n = [];
      for (const sql of armadilhas) {
        const r = await db.run(sql);
        expect(compareResults(r, certo, c.correcao).ok).toBe(false);
        n.push(r.rows.length);
      }
      expect(n, `semente ${seed}`).toEqual(esperado[seed]);
    }
  });
  it('números da explicação batem com a semente 1', async () => {
    const c = caso('d3-18');
    const r = await linhas(A, c.consultaOficial!);
    expect(r.find((x) => x[0] === '389')).toEqual(['389', '4318.99', '3239.22']);
    expect(r.find((x) => x[0] === '41')).toEqual(['41', '221.52', '0.00']);
    expect(await um(A, 'SELECT parcelas FROM cartoes_transacoes WHERE id = 389')).toBe('4');
    expect(await col(A, "SELECT DISTINCT status FROM liquidacoes WHERE transacao_id IN (568, 594)")).toEqual(['cancelada']);
    // compra 1: soma inflada (3 parcelas) e, sem o filtro de status, a parcela cancelada e reliquidada conta duas vezes
    expect(await linhas(A, `SELECT t.valor, t.parcelas, SUM(t.valor) FROM cartoes_transacoes t
      JOIN liquidacoes l ON l.transacao_id = t.id AND l.status = 'liquidada' WHERE t.id = 1 GROUP BY t.valor, t.parcelas`)).toEqual([['4939.83', '3', '14819.49']]);
    expect(await um(A, 'SELECT SUM(valor) FROM liquidacoes WHERE transacao_id = 1')).toBe('6586.44');
    const semStatus = await col(A, c.consultaOficial!.replace(" AND l.status = 'liquidada'", ''));
    expect(semStatus).toEqual(['1', '12', '16', '41', '389', '499', '862', '863']);
    const t = texto(c);
    for (const n of [
      '6 compras', '41, 862 e 863', '568 e 594', '389', 'R$ 4.318,99', '4 parcelas', 'R$ 3.239,22', '1 linha',
      'R$ 221,52', 'compra 1', 'R$ 4.939,83', 'R$ 14.819,49', '235', 'R$ 6.586,44', '8 linhas',
    ]) expect(t, n).toContain(n);
  });

  it('< no lugar de <> dá o mesmo resultado nas duas bases (nada liquidado a mais), e a explicação avisa', async () => {
    const c = caso('d3-18');
    const menor = c.consultaOficial!.replace('<> t.valor', '< t.valor');
    expect(menor).not.toBe(c.consultaOficial);
    for (const db of [A, B]) {
      // A correção compara só o resultado: sem compra liquidada a mais, não tem como recusar o <.
      expect(await linhas(db, menor)).toEqual(await linhas(db, c.consultaOficial!));
    }
    expect(c.explicacao).toMatch(/liquidad[ao] a mais/);
    expect(c.explicacao).toContain('<>');
  });
});

// Missões de dados, lote 2 (m-04 Validar a carga do dia e m-05 Conciliação de dezembro): formato, etapas SQL nas
// sementes 1 e 2 (estabilidade, anti-decoreba, SQL dos distritos 1–3), todo número dos textos conferido na semente 1
// e os padrões plantados conferidos nas duas sementes. Plano: docs/superpowers/plans/2026-12-26-computador-do-banco-parte-2.md (B2).
import { beforeAll, describe, expect, it } from 'vitest';
import { allMissoes, missaoById } from '../src/content/index';
import type { Case, EtapaEscolha, EtapaSql } from '../src/content/schema';
import { compareResults } from '../src/engine/compare';
import { portabilityNotes } from '../src/engine/portability';
import { auroraSchema } from '../src/data/schema';
import { DATA_CARGA_PIX } from '../src/data/aurora';
import { createNodeRunner, type NodeRunner } from './node/duckNode';
import { copiaDecorada } from './node/decoreba';

let A: NodeRunner, B: NodeRunner, Aemb: NodeRunner;
beforeAll(async () => {
  [A, B, Aemb] = await Promise.all([createNodeRunner(1), createNodeRunner(2), createNodeRunner(1, { embaralhar: 41 })]);
}, 60000);

const missao = (id: string): Case => {
  const m = missaoById(id);
  if (!m) throw new Error(`missão ${id} não encontrada`);
  return m;
};
const IDS = ['m-04', 'm-05'];
const etapasSql = (c: Case) => (c.etapas ?? []).filter((e): e is EtapaSql => e.tipo === 'sql');
const escolhas = (c: Case) => (c.etapas ?? []).filter((e): e is EtapaEscolha => e.tipo === 'escolha');
const um = async (db: NodeRunner, sql: string) => (await db.run(sql)).rows[0][0];
const col = async (db: NodeRunner, sql: string, i = 0) => (await db.run(sql)).rows.map((r) => r[i]);
/** 6179.28 → "6.179,28" (como o número aparece no texto). */
const brl = (v: string | null) => {
  const [int, dec] = String(v).split('.');
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${dec !== undefined ? ',' + dec : ''}`;
};

/** Todo texto que a tela mostra na missão. */
const texto = (c: Case) => [
  c.titulo, c.historia, c.pergunta, c.explicacao, c.reflexao ?? '', ...c.pistas, ...c.dicas,
  ...(c.etapas ?? []).flatMap((e) => [e.titulo ?? '', e.pergunta,
    ...(e.tipo === 'escolha' ? [...e.opcoes, ...Object.values(e.porQue), e.explicacao] : [])]),
].join('\n');

/** Cópia "decorada": o resultado da base A escrito como VALUES (passa na A; tem de falhar na B). */
describe('missões, lote 2: formato', () => {
  const ids = allMissoes().map((m) => m.id);
  it('as missões são m-01 a m-05, nesta ordem', () => {
    expect(ids).toEqual(['m-01', 'm-02', 'm-03', 'm-04', 'm-05']);
    expect(allMissoes().map((m) => m.ordem)).toEqual([1, 2, 3, 4, 5]);
  });
  it('m-04 e m-05 fecham a lista, nesta ordem', () => {
    expect(ids.slice(-2)).toEqual(IDS);
    expect(IDS.map((id) => missao(id).ordem)).toEqual([4, 5]);
  });
  it('área, remetente, ambiente, chamado, conceitos e etapas do plano', () => {
    const m4 = missao('m-04'), m5 = missao('m-05');
    expect([m4.area, m5.area]).toEqual(['engenharia', 'cartoes']);
    expect(m4.missao).toEqual({ remetente: 'Engenharia de Dados · Cargas', ambiente: 'producao', chamado: 'CH-1204' });
    expect(m5.missao).toEqual({ remetente: 'Contabilidade · Fechamento', ambiente: 'producao', chamado: 'CH-1205' });
    expect(m4.conceitos).toEqual(['having', 'qualidade-dados', 'anti-join']);
    expect(m5.conceitos).toEqual(['having', 'inner-join', 'cardinalidade']);
    expect(m4.etapas!.map((e) => [e.titulo, e.tipo])).toEqual([
      ['Duplicados', 'sql'], ['Datas impossíveis', 'sql'], ['Órfãs', 'sql'], ['Regra da carga', 'escolha']]);
    expect(m5.etapas!.map((e) => [e.titulo, e.tipo])).toEqual([['Centavos', 'sql'], ['Estorno', 'sql'], ['Correção', 'escolha']]);
    for (const id of IDS) {
      expect(missao(id).correcao.antiDecoreba, id).toBe(true);
      expect(missao(id).dicas, id).toHaveLength(3);
    }
  });
  it('escolhas: opções distintas e por_que de cada opção errada', () => {
    for (const id of IDS) for (const e of escolhas(missao(id))) {
      expect(new Set(e.opcoes).size, id).toBe(e.opcoes.length);
      for (let i = 0; i < e.opcoes.length; i++) if (i !== e.resposta) expect(e.porQue[i], `${id} opção ${i}`).toBeTruthy();
    }
  });
});

const SQLS = IDS.flatMap((id) => etapasSql(missao(id)).map((e, i) => [id, i + 1, e] as [string, number, EtapaSql]));

describe('missões, lote 2: etapas SQL', () => {
  it.each(SQLS)('%s etapa %i roda nas sementes 1 e 2 com linhas', async (_id, _i, e) => {
    expect((await A.run(e.consultaOficial)).rows.length).toBeGreaterThan(0);
    expect((await B.run(e.consultaOficial)).rows.length).toBeGreaterThan(0);
  });
  it.each(SQLS)('%s etapa %i: resultado estável com outra ordem física', async (_id, _i, e) => {
    expect(compareResults(await Aemb.run(e.consultaOficial), await A.run(e.consultaOficial), e.correcao).ok).toBe(true);
  });
  it.each(SQLS)('%s etapa %i: cópia decorada passa na A e falha na B', async (_id, _i, e) => {
    const a = await A.run(e.consultaOficial);
    const chumbada = copiaDecorada(e.consultaOficial, a);
    expect(compareResults(await A.run(chumbada), a, e.correcao).ok).toBe(true);
    expect(compareResults(await B.run(chumbada), await B.run(e.consultaOficial), e.correcao).ok).toBe(false);
  });
  it.each(SQLS)('%s etapa %i: só SQL dos distritos 1–3 e portátil', (_id, _i, e) => {
    const proibido = /\b(using|natural|right|full|semi|anti|asof|positional|cross|with)\b|\(\s*select\b|select\s+\*|\bfrom\s+\w+\s+\w+\s*,/i;
    expect(e.consultaOficial.match(proibido)?.[0] ?? '').toBe('');
    expect((e.consultaOficial.match(/\bjoin\b/gi) ?? []).length).toBe((e.consultaOficial.match(/\bon\b/gi) ?? []).length);
    expect(e.consultaOficial).toMatch(/\bORDER BY\b/);
    expect(portabilityNotes(e.consultaOficial, { ignorar: ['limit'] })).toEqual([]);
  });
});

describe('missões, lote 2: textos', () => {
  it('nenhum texto cita norma, artigo ou prazo', () => {
    for (const id of IDS) expect(texto(missao(id)).match(/\b(art\.|artigo|resolu[çc][ãa]o|circular|lei n)/i)?.[0] ?? '', id).toBe('');
  });
  it('texto sem flexão de gênero para quem joga', () => {
    const flexao = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad)[ao]s?\b|\w\(a\)/i;
    for (const id of IDS) expect(texto(missao(id)).match(flexao)?.[0] ?? '', id).toBe('');
  });
  it('tabelas com prefixo de camada citadas no texto existem no Aurora', () => {
    const nomes = new Set(auroraSchema().map((t) => t.name));
    for (const id of IDS) for (const t of texto(missao(id)).match(/\b(?:bruta|tratada|analitica|controle)_\w+/g) ?? []) {
      expect(nomes.has(t), `${id}: ${t}`).toBe(true);
    }
  });
});

describe('missões, lote 2: realismo do texto', () => {
  it('m-04: a pista chama codigo_pix de identificador do Pix, sem afirmar formato', () => {
    const p = missao('m-04').pistas[0];
    expect(p).toMatch(/^codigo_pix é o identificador do Pix/);
    expect(p).not.toMatch(/caracteres|letras|formato/);
  });
  it('m-05: o resto na última parcela é regra combinada do Aurora, não universal', () => {
    const t = texto(missao('m-05'));
    for (const trecho of t.match(/[^.]*resto[^.]*última[^.]*/g) ?? []) expect(trecho).toMatch(/regra combinada do Aurora|regra do Aurora/);
    expect(t).toMatch(/regra combinada do Aurora/);
  });
});

/**
 * Cada número que aparece nos textos (códigos PIX-… e o chamado fora) e onde ele é conferido. Um número novo no
 * texto sem linha aqui faz o teste "todo número do texto está conferido" falhar.
 */
const NUMEROS: Record<string, string[]> = {
  'm-04': ['16', '2024', '458', '452', '5', '6', '3', '2025', '440', '448', '449', '415', '444'],
  'm-05': ['2024', '84.968,28', '78.789,00', '6.179,28', '23', '59', '328,34', '328,33', '0,15', '2', '750', '172',
    '6.179,13', '31', '1', '2025', '174', '80'],
};
const tokens = (c: Case) =>
  [...new Set(texto(c).replace(/PIX-[A-Z0-9]{6}/g, '').replace(/CH-\d{4}/g, '').match(/\d+(?:[.,]\d+)*/g) ?? [])];

describe('missões, lote 2: números', () => {
  it.each(IDS)('%s: todo número do texto está conferido', (id) => {
    expect(tokens(missao(id)).filter((t) => !NUMEROS[id].includes(t))).toEqual([]);
  });

  describe('m-04 (semente 1)', () => {
    it('a carga de 16 de dezembro de 2024 parou na validação com 458 linhas', async () => {
      expect(DATA_CARGA_PIX).toBe('2024-12-16');
      expect((await A.run("SELECT k.status, k.linhas, CAST(k.data_referencia AS VARCHAR) FROM controle_cargas k WHERE k.tabela = 'bruta_pix_carga'")).rows)
        .toEqual([['parou_na_validacao', '458', '2024-12-16']]);
      expect(await um(A, 'SELECT COUNT(*) FROM bruta_pix_carga')).toBe('458');
    });
    it('452 códigos distintos; 5 repetidos somam 6 cópias idênticas, PIX-JNAIAJ 3 vezes', async () => {
      expect(await um(A, 'SELECT COUNT(DISTINCT codigo_pix) FROM bruta_pix_carga')).toBe('452');
      expect(await um(A, 'SELECT COUNT(*) FROM (SELECT DISTINCT codigo_pix, conta_id, data_movimento, valor, canal FROM bruta_pix_carga) t')).toBe('452');
      const r = (await A.run(etapasSql(missao('m-04'))[0].consultaOficial)).rows;
      expect(r).toHaveLength(5);
      expect(r.reduce((s, x) => s + Number(x[1]) - 1, 0)).toBe(6);
      expect(r.find((x) => x[0] === 'PIX-JNAIAJ')?.[1]).toBe('3');
    });
    it('5 linhas com data impossível, todas em 2025 (um ano depois da carga)', async () => {
      expect(await col(A, `SELECT CAST(b.data_movimento AS VARCHAR) FROM bruta_pix_carga b WHERE b.data_movimento > DATE '${DATA_CARGA_PIX}'`))
        .toEqual(Array(5).fill('2025-12-16'));
    });
    it('3 contas inexistentes (440, 448 e 449); a maior conta é a 415', async () => {
      expect(await col(A, etapasSql(missao('m-04'))[2].consultaOficial, 1)).toEqual(['440', '448', '449']);
      expect(await um(A, 'SELECT MAX(id) FROM contas')).toBe('415');
    });
    it('liberadas as regras, entram 444 linhas', async () => {
      expect(await um(A, `SELECT COUNT(DISTINCT b.codigo_pix) FROM bruta_pix_carga b JOIN contas c ON c.id = b.conta_id
        WHERE b.data_movimento <= DATE '${DATA_CARGA_PIX}'`)).toBe('444');
    });
  });

  it.each([[1], [2]])('m-04: as três listas são disjuntas e mudam entre as sementes (semente %i)', async (s) => {
    const db = s === 1 ? A : B, outra = s === 1 ? B : A;
    // Uma consulta por vez: o runner do DuckDB em Node não aceita consultas simultâneas.
    const listas: (string | null)[][] = [], daOutra: (string | null)[][] = [];
    for (const e of etapasSql(missao('m-04'))) {
      listas.push(await col(db, e.consultaOficial));
      daOutra.push(await col(outra, e.consultaOficial));
    }
    const todos = listas.flat();
    expect(new Set(todos).size).toBe(todos.length);
    for (const l of listas) expect(l.length).toBeGreaterThan(0);
    listas.forEach((l, i) => expect(l).not.toEqual(daOutra[i]));
  });

  describe('m-05 (semente 1)', () => {
    it('área R$ 84.968,28, razão R$ 78.789,00, diferença R$ 6.179,28', async () => {
      expect(brl(await um(A, 'SELECT SUM(valor) FROM tratada_parcelas'))).toBe('84.968,28');
      expect(brl(await um(A, 'SELECT SUM(valor) FROM bruta_razao_cartoes'))).toBe('78.789,00');
      expect(brl(await um(A, 'SELECT (SELECT SUM(valor) FROM tratada_parcelas) - (SELECT SUM(valor) FROM bruta_razao_cartoes)'))).toBe('6.179,28');
    });
    it('23 compras com centavos de diferença, a 59 com 328,34 contra 328,33; R$ 0,15 no total', async () => {
      const r = (await A.run(etapasSql(missao('m-05'))[0].consultaOficial)).rows;
      expect(r).toHaveLength(23);
      expect(r.find((x) => x[0] === '59')).toEqual(['59', '328.33', '328.34']);
      expect(brl((r.reduce((s, x) => s + Math.round(Number(x[2]) * 100) - Math.round(Number(x[1]) * 100), 0) / 100).toFixed(2))).toBe('0,15');
      expect(r.every((x) => Math.abs(Number(x[2]) - Number(x[1])) < 0.1)).toBe(true); // só centavos
    });
    it('2 estornos (750 e 172) somam R$ 6.179,13: razão em 31 de dezembro, área em 1º de janeiro de 2025', async () => {
      const r = (await A.run(etapasSql(missao('m-05'))[1].consultaOficial)).rows;
      expect(r.map((x) => [x[0], x[1], x[2]])).toEqual([['172', '2024-12-31', '2025-01-01'], ['750', '2024-12-31', '2025-01-01']]);
      expect(brl(await um(A, "SELECT -SUM(valor) FROM bruta_razao_cartoes WHERE tipo = 'estorno'"))).toBe('6.179,13');
      expect(await um(A, "SELECT COUNT(*) FROM bruta_razao_cartoes WHERE tipo = 'estorno'")).toBe('2');
    });
    it('o JOIN do razão com as parcelas dá 174 linhas para 80 compras', async () => {
      expect(await um(A, "SELECT COUNT(*) FROM bruta_razao_cartoes r JOIN tratada_parcelas p ON p.compra_id = r.compra_id WHERE r.tipo = 'compra'")).toBe('174');
      expect(await um(A, "SELECT COUNT(*) FROM bruta_razao_cartoes WHERE tipo = 'compra'")).toBe('80');
    });
  });

  it.each([[1], [2]])('m-05: a diferença total é a soma das duas causas (semente %i)', async (s) => {
    const db = s === 1 ? A : B;
    const cent = (v: string | null) => Math.round(Number(v) * 100);
    const [centavos, estorno] = etapasSql(missao('m-05')).map((e) => e.consultaOficial);
    const somaCentavos = (await db.run(centavos)).rows.reduce((t, x) => t + cent(x[2]) - cent(x[1]), 0);
    const somaEstornos = (await db.run(estorno)).rows.reduce((t, x) => t + cent(x[3]), 0);
    const diferenca = cent(await um(db, 'SELECT SUM(valor) FROM tratada_parcelas')) - cent(await um(db, 'SELECT SUM(valor) FROM bruta_razao_cartoes'));
    expect(somaCentavos).not.toBe(0);
    expect(somaEstornos).toBeLessThan(0);
    expect(diferenca).toBe(somaCentavos - somaEstornos);
  });
});

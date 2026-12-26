// Distrito 2, lote 3 (d2-13 a d2-18): números das histórias e explicações (semente 1) e padrões plantados
// conferidos nas sementes 1 e 2. Os testes gerais de conteúdo (consulta roda, estabilidade, peças) ficam em
// tests/content.test.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import { caseById } from '../src/content/index';
import type { Case } from '../src/content/schema';
import { compareResults } from '../src/engine/compare';
import { createNodeRunner, type NodeRunner } from './node/duckNode';
import { consultasDasEtapas } from '../src/ui/etapas';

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
/** Texto da tela (história, pergunta, explicação, pistas, dicas) para conferir os números citados. */
const texto = (c: Case) => [c.historia, c.pergunta, c.explicacao, ...c.pistas, ...c.dicas].join('\n');

describe('Distrito 2, lote 3: formato', () => {
  const ids = ['d2-13', 'd2-14', 'd2-15', 'd2-16', 'd2-17', 'd2-18'];
  it('os 6 casos existem, no distrito 2, com ordem = número, área e reflexão', () => {
    for (const id of ids) {
      const c = caso(id);
      expect(c.distrito, id).toBe(2);
      expect(c.ordem, id).toBe(Number(id.slice(3)));
      expect(c.reflexao, id).toBeTruthy();
    }
    expect(ids.map((id) => caso(id).tipo)).toEqual(['dados-sujos', 'investigacao', 'logica', 'logica', 'montar-pecas', 'investigacao']);
    expect(ids.map((id) => caso(id).area)).toEqual(['cadastro', 'marketing', 'marketing', 'transacoes', 'marketing', 'fraude']);
  });
  it('nenhuma consulta oficial cita duas tabelas, usa JOIN ou subconsulta', () => {
    for (const id of ids) {
      const c = caso(id);
      for (const sql of [c.consultaOficial, ...consultasDasEtapas(c)].filter(Boolean) as string[]) {
        expect(sql, id).not.toMatch(/\bjoin\b|\(\s*select\b|\bwith\b/i);
        expect((sql.match(/\bfrom\s+\w+/gi) ?? []).length, id).toBe(1);
      }
    }
  });
  it('lógica: 90 s, ≥ 2 variantes, opções distintas e a certa fora da 1ª posição em parte das perguntas', () => {
    const posicoes: number[] = [];
    for (const id of ['d2-15', 'd2-16']) {
      const c = caso(id);
      expect(c.tempoLimite, id).toBe(90);
      expect(c.variantes.length, id).toBeGreaterThanOrEqual(2);
      expect(new Set(c.opcoes).size, id).toBe(c.opcoes!.length);
      posicoes.push(c.resposta!);
      for (const v of c.variantes) {
        expect(new Set(v.opcoes).size, id).toBe(v.opcoes.length);
        expect(v.pergunta, id).not.toBe(c.pergunta);
        posicoes.push(v.resposta);
      }
    }
    expect(new Set(posicoes).size).toBeGreaterThanOrEqual(3);
    expect(posicoes.filter((p) => p === 0).length).toBeLessThanOrEqual(2);
  });
  it('o chefe é o d2-18: chefe, anti-decoreba, ordem e último do lote', () => {
    const c = caso('d2-18');
    expect(c.chefe).toBe(true);
    expect(c.correcao.antiDecoreba).toBe(true);
    expect(c.correcao.ordem).toBe(true);
    for (const id of ids.slice(0, 5)) expect(caso(id).chefe, id).toBe(false);
  });
  it('texto da tela sem flexão de gênero para quem joga', () => {
    // Adjetivo flexionado logo depois de "você está/fica/é…" (ex.: "você está pronta"), ou "(a)" de gênero.
    const flexao = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad)[ao]s?\b|\w\(a\)/i;
    for (const id of ids) {
      const c = caso(id);
      const tudo = [texto(c), c.reflexao ?? '', ...c.variantes.map((v) => v.pergunta)].join('\n');
      expect(tudo.match(flexao)?.[0] ?? '', id).toBe('');
    }
    expect('Agora você está pronta'.match(flexao)).not.toBeNull();
    expect('o relatório certo'.match(flexao)).toBeNull();
  });
});

describe('d2-13: segmentos que viram um só', () => {
  it('CASE junta os segmentos sujos em 3 grupos que somam 300', async () => {
    const c = caso('d2-13');
    const r = await linhas(A, c.consultaOficial!);
    expect(r).toEqual([['alta_renda', '87'], ['private', '20'], ['varejo', '193']]);
    expect(r.reduce((s, x) => s + Number(x[1]), 0)).toBe(300);
    const rb = await linhas(B, c.consultaOficial!);
    expect(rb).toEqual([['alta_renda', '66'], ['private', '29'], ['varejo', '205']]);
  });
  it('sem o CASE saem 8 grupos (os números da história e da explicação)', async () => {
    const t = texto(caso('d2-13'));
    expect(await um(A, 'SELECT COUNT(DISTINCT segmento) FROM clientes')).toBe('8');
    expect(await um(A, 'SELECT COUNT(*) FROM clientes')).toBe('300');
    for (const n of ['8 grupos', '193', '87', '20', '300']) expect(t, n).toContain(n);
  });
});

describe('d2-14: o canal que parecia pior (Simpson)', () => {
  it('etapa 1 mostra o app à frente e a etapa 2 a agência à frente nos dois segmentos (sementes 1 e 2)', async () => {
    const c = caso('d2-14');
    expect(c.etapas).toHaveLength(2);
    for (const db of [A, B]) {
      const e1 = await linhas(db, consultasDasEtapas(c)[0]);
      const taxa1 = Object.fromEntries(e1.map((r) => [r[0], Number(r[2])]));
      expect(taxa1.app).toBeGreaterThan(taxa1.agencia);
      const e2 = await linhas(db, consultasDasEtapas(c)[1]);
      const taxa2 = new Map(e2.map((r) => [`${r[0]}|${r[1]}`, Number(r[3])]));
      for (const seg of ['alta_renda', 'varejo']) expect(taxa2.get(`${seg}|agencia`)!, seg).toBeGreaterThan(taxa2.get(`${seg}|app`)!);
    }
  });
  it('a consulta oficial do caso é a da etapa final', () => {
    const c = caso('d2-14');
    expect(c.consultaOficial).toBe(consultasDasEtapas(c)[1]);
  });
  it('números citados batem com a semente 1', async () => {
    const c = caso('d2-14');
    expect(await um(A, 'SELECT COUNT(*) FROM ofertas WHERE campanha_id = 5')).toBe('146');
    expect(await linhas(A, consultasDasEtapas(c)[0])).toEqual([['agencia', '84', '13.1'], ['app', '62', '22.6']]);
    expect(await linhas(A, consultasDasEtapas(c)[1])).toEqual([
      ['alta_renda', 'agencia', '8', '37.5'], ['alta_renda', 'app', '42', '31.0'],
      ['varejo', 'agencia', '76', '10.5'], ['varejo', 'app', '20', '5.0'],
    ]);
    const t = texto(c);
    for (const n of ['146', '13,1%', '22,6%', '37,5%', '31,0%', '10,5%', '5,0%', '42 de 62', '76 de 84']) expect(t, n).toContain(n);
  });
});

describe('d2-15 e d2-16: lógica', () => {
  const taxa = async (aceitas: number, total: number) => um(A, `SELECT ROUND(100.0 * ${aceitas} / ${total}, 1)`);
  it('d2-15: Centro vence em cada segmento e perde no total (números do enunciado)', async () => {
    const c = caso('d2-15');
    const t = c.historia + c.pergunta;
    for (const n of ['18 de 20', '36 de 180', '120 de 150', '5 de 50']) expect(t, n).toContain(n);
    expect(Number(await taxa(18, 20))).toBeGreaterThan(Number(await taxa(120, 150)));
    expect(Number(await taxa(36, 180))).toBeGreaterThan(Number(await taxa(5, 50)));
    expect(await taxa(18 + 36, 200)).toBe('27.0');
    expect(await taxa(120 + 5, 200)).toBe('62.5');
    expect(c.explicacao).toContain('27%');
    expect(c.explicacao).toContain('62,5%');
  });
  it('d2-15 variante 1: taxa total de cada canal ≠ média das taxas', async () => {
    const v = caso('d2-15').variantes[0];
    for (const n of ['30 de 100', '10 de 200', '75 de 300', '4 de 100']) expect(v.pergunta, n).toContain(n);
    expect(await taxa(40, 300)).toBe('13.3');
    expect(await taxa(79, 400)).toBe('19.8');
    expect(v.opcoes[v.resposta]).toBe('App 13,3% e e-mail 19,8%');
    expect(v.opcoes).toContain('App 17,5% e e-mail 14,5%'); // média das taxas: (30 + 5) / 2 e (25 + 4) / 2
  });
  it('d2-16: a conta de guardanapo dá a ordem de grandeza da opção certa', () => {
    const c = caso('d2-16');
    expect(c.historia + c.pergunta).toMatch(/4\.000 clientes/);
    expect(4000 * 0.6 * 2).toBe(4800);
    expect(c.opcoes![c.resposta!]).toMatch(/milhares/i);
    const [v1, v2] = c.variantes;
    expect(12 * 20).toBe(240); // 12 horas, um saque a cada 3 minutos
    expect(v1.opcoes[v1.resposta]).toMatch(/centenas/i);
    expect(240 / 60).toBe(4); // 240 ofertas em 60 dias
    expect(v2.opcoes[v2.resposta]).toMatch(/unidades/i);
  });
});

describe('d2-17: cliente de quase todas as campanhas', () => {
  it('N escolhido dá 10 a 30 clientes nas duas sementes, com 14 na semente 1', async () => {
    const c = caso('d2-17');
    expect(c.consultaOficial).toMatch(/>= 6/);
    const na = (await linhas(A, c.consultaOficial!)).length, nb = (await linhas(B, c.consultaOficial!)).length;
    expect(na).toBe(14);
    expect(nb).toBe(11);
    for (const n of [na, nb]) { expect(n).toBeGreaterThanOrEqual(10); expect(n).toBeLessThanOrEqual(30); }
    expect(texto(c)).toContain('14 clientes');
  });
  it('as peças certas formam a consulta oficial e as iscas dão outro resultado ou erro', async () => {
    const c = caso('d2-17');
    const montada = c.respostaPecas!.map((i) => c.pecas![i]).join(' ');
    expect(compareResults(await A.run(montada), await A.run(c.consultaOficial!), c.correcao).ok).toBe(true);
    const iscaCount = montada.replace('HAVING COUNT(DISTINCT campanha_id) >= 6', 'HAVING COUNT(*) >= 6');
    expect(c.pecas).toContain('HAVING COUNT(*) >= 6');
    for (const db of [A, B]) {
      expect(compareResults(await db.run(iscaCount), await db.run(c.consultaOficial!), c.correcao).ok).toBe(false);
    }
    expect(c.pecas).toContain('WHERE COUNT(DISTINCT campanha_id) >= 6');
    await expect(A.run("SELECT cliente_id FROM ofertas WHERE COUNT(DISTINCT campanha_id) >= 6 GROUP BY cliente_id")).rejects.toThrow();
  });
  it('a isca COUNT(*) pega 1 cliente a mais: 6 ofertas em só 5 campanhas (disparo duplicado)', async () => {
    const r = await linhas(A, `SELECT cliente_id, COUNT(DISTINCT campanha_id), COUNT(*) FROM ofertas
      WHERE segmento = 'alta_renda' GROUP BY cliente_id HAVING COUNT(*) >= 6 AND COUNT(DISTINCT campanha_id) < 6`);
    expect(r).toEqual([['268', '5', '6']]);
    expect(texto(caso('d2-17'))).toContain('15');
    expect(texto(caso('d2-17'))).toContain('cliente 268');
  });
});

describe('d2-18 chefe: dois saques no mesmo dia em cidades diferentes', () => {
  const contas = async (db: NodeRunner, sql: string) => (await linhas(db, sql)).map((r) => r[0]);
  it('6 linhas em cada semente, com contas diferentes (copiar ids falha)', async () => {
    const c = caso('d2-18');
    const a = await contas(A, c.consultaOficial!), b = await contas(B, c.consultaOficial!);
    expect(a).toEqual(['8', '97', '115', '120', '133', '392']);
    expect(b).toEqual(['3', '16', '106', '194', '216', '232']);
    expect(a.filter((x) => b.includes(x))).toEqual([]);
  });
  it('COUNT(*) > 1, sem WHERE e só por conta_id dão resultados diferentes do oficial (sementes 1 e 2)', async () => {
    const c = caso('d2-18');
    const oficial = c.consultaOficial!;
    const countStar = oficial.replace('HAVING COUNT(DISTINCT cidade) > 1', 'HAVING COUNT(*) > 1');
    const semWhere = oficial.replace("WHERE tipo = 'saque'\n", '');
    const soConta = `SELECT conta_id, COUNT(*) AS saques, COUNT(DISTINCT cidade) AS cidades FROM transacoes
      WHERE tipo = 'saque' GROUP BY conta_id HAVING COUNT(DISTINCT cidade) > 1 ORDER BY conta_id`;
    expect(countStar).not.toBe(oficial);
    expect(semWhere).not.toBe(oficial);
    const esperado = { 1: [14, 25, 38], 2: [15, 20, 36] } as const;
    for (const [seed, db] of [[1, A], [2, B]] as const) {
      const certo = await db.run(oficial);
      const n = [];
      for (const sql of [countStar, semWhere, soConta]) {
        const r = await db.run(sql);
        expect(compareResults(r, certo, c.correcao).ok).toBe(false);
        n.push(r.rows.length);
      }
      expect(n, `semente ${seed}`).toEqual(esperado[seed]);
    }
  });
  it('COUNT(*) > 1 pega os saques legítimos: 8 dias com 2 saques na mesma cidade (semente 1), 9 (semente 2)', async () => {
    const legit = `SELECT conta_id, data_transacao FROM transacoes WHERE tipo = 'saque'
      GROUP BY conta_id, data_transacao HAVING COUNT(*) > 1 AND COUNT(DISTINCT cidade) = 1 ORDER BY conta_id, data_transacao`;
    const a = await linhas(A, legit);
    expect(a).toHaveLength(8);
    expect(a[0]).toEqual(['6', '2024-12-23']);
    expect(await linhas(B, legit)).toHaveLength(9);
  });
  it('números da explicação batem com a semente 1', async () => {
    const c = caso('d2-18');
    const r = await linhas(A, c.consultaOficial!);
    expect(r[0]).toEqual(['8', '2024-05-14', '2', '2']);
    const t = texto(c);
    for (const n of ['14 dias', '8 deles', '6', '25', '38', 'conta 6', '2024-12-23', 'conta 8', '2024-05-14']) expect(t, n).toContain(n);
  });
});

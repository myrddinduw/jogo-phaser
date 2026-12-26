// Testes gerais das missões de dados (content/missoes): valem para toda missão de allMissoes(), quantas houver.
// Os números de cada história ficam nos lotes (tests/missoes-lote1.test.ts, tests/missoes-lote2.test.ts).
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { allConceptCards, allMissoes } from '../src/content/index';
import type { Case, EtapaEscolha, EtapaSql } from '../src/content/schema';
import { auroraSchema } from '../src/data/schema';
import { compareResults } from '../src/engine/compare';
import { portabilityNotes } from '../src/engine/portability';
import { copiaDecorada } from './node/decoreba';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

let A: NodeRunner, B: NodeRunner, Aembaralhada: NodeRunner;
beforeAll(async () => {
  [A, B, Aembaralhada] = await Promise.all([createNodeRunner(1), createNodeRunner(2), createNodeRunner(1, { embaralhar: 99 })]);
}, 60000);

const PASTA = resolve(dirname(fileURLToPath(import.meta.url)), '../content/missoes');
const missoes = allMissoes();
const escolhas = (c: Case) => (c.etapas ?? []).filter((e): e is EtapaEscolha => e.tipo === 'escolha');
/** [id da missão, número da etapa (1 = primeira), etapa] de cada etapa de SQL. */
const etapasSql: [string, number, EtapaSql][] = missoes.flatMap((c) =>
  (c.etapas ?? []).flatMap((e, i): [string, number, EtapaSql][] => (e.tipo === 'sql' ? [[c.id, i + 1, e]] : [])));

/** Todo texto que aparece na tela de uma missão. */
const textos = (c: Case): string[] => [
  c.titulo, c.historia, c.pergunta, c.explicacao, c.reflexao ?? '', c.missao?.remetente ?? '', ...c.pistas, ...c.dicas,
  ...(c.etapas ?? []).flatMap((e) => [e.titulo ?? '', e.pergunta,
    ...(e.tipo === 'escolha' ? [...e.opcoes, ...Object.values(e.porQue), e.explicacao] : [])]),
];

async function resultadoEstavel(sql: string, ordem: boolean): Promise<boolean> {
  const [x, y] = [(await A.run(sql)).rows.map((r) => JSON.stringify(r)), (await Aembaralhada.run(sql)).rows.map((r) => JSON.stringify(r))];
  if (!ordem) { x.sort(); y.sort(); }
  return JSON.stringify(x) === JSON.stringify(y);
}

describe('missões: formato', () => {
  it('tem missões', () => expect(missoes.length).toBeGreaterThanOrEqual(1));
  it('ids m-NN únicos, ordem = número do id e do arquivo, chamados únicos', () => {
    const arquivos = readdirSync(PASTA).filter((f) => f.endsWith('.yaml')).sort();
    expect(arquivos).toHaveLength(missoes.length);
    expect(new Set(missoes.map((c) => c.id)).size).toBe(missoes.length);
    expect(new Set(missoes.map((c) => c.missao!.chamado)).size).toBe(missoes.length);
    missoes.forEach((c, k) => {
      expect(c.ordem, c.id).toBe(Number(c.id.slice(2)));
      expect(Number(arquivos[k].slice(0, 2)), arquivos[k]).toBe(c.ordem);
      expect(arquivos[k], c.id).toMatch(/^\d{2}-[a-z0-9-]+\.yaml$/);
    });
  });
  it('todo conceito tem cartão', () => {
    const cartoes = new Set(allConceptCards().map((k) => k.id));
    for (const c of missoes) {
      expect(c.conceitos.length, c.id).toBeGreaterThan(0);
      for (const k of c.conceitos) expect(cartoes.has(k), `${c.id}: ${k}`).toBe(true);
    }
  });
  it('toda etapa tem título; pelo menos uma missão só de escolha (celular)', () => {
    for (const c of missoes) for (const [i, e] of c.etapas!.entries()) expect(e.titulo, `${c.id} etapa ${i + 1}`).toBeTruthy();
    expect(missoes.some((c) => c.etapas!.every((e) => e.tipo === 'escolha'))).toBe(true);
  });
  it('escolha: opções distintas e por_que de cada opção errada', () => {
    for (const c of missoes) for (const e of escolhas(c)) {
      expect(new Set(e.opcoes).size, c.id).toBe(e.opcoes.length);
      const erradas = e.opcoes.map((_, i) => i).filter((i) => i !== e.resposta);
      expect(Object.keys(e.porQue).map(Number).sort(), `${c.id}: ${e.pergunta}`).toEqual(erradas);
    }
  });
  it('escolha: a certa não se entrega pelo tamanho', () => {
    // Quem joga não pode acertar "pela mais completa": a certa é a mais longa em no máximo metade das etapas de
    // escolha, e nenhuma certa passa de 1,4× a média das erradas da mesma etapa.
    const todas = missoes.flatMap((c) => escolhas(c).map((e) => ({ id: c.id, e })));
    let maisLonga = 0;
    for (const { id, e } of todas) {
      const certa = e.opcoes[e.resposta].length;
      const erradas = e.opcoes.filter((_, i) => i !== e.resposta).map((o) => o.length);
      const media = erradas.reduce((a, b) => a + b, 0) / erradas.length;
      expect(certa / media, `${id}: ${e.pergunta}`).toBeLessThanOrEqual(1.4);
      if (certa > Math.max(...erradas)) maisLonga++;
    }
    expect(maisLonga, `${maisLonga} de ${todas.length} etapas com a certa mais longa`).toBeLessThanOrEqual(todas.length / 2);
  });
  it('missão com etapa de SQL tem anti-decoreba (vale em todas as etapas)', () => {
    for (const c of missoes) if (c.etapas!.some((e) => e.tipo === 'sql')) expect(c.correcao.antiDecoreba, c.id).toBe(true);
  });
});

describe('missões: SQL das etapas', () => {
  it('há etapas de SQL', () => expect(etapasSql.length).toBeGreaterThan(0));
  it.each(etapasSql)('%s etapa %i roda nas sementes 1 e 2 com linhas', async (_id, _i, e) => {
    for (const db of [A, B]) expect((await db.run(e.consultaOficial)).rows.length).toBeGreaterThan(0);
  });
  it.each(etapasSql)('%s etapa %i: resultado estável com outra ordem física', async (_id, _i, e) => {
    expect(await resultadoEstavel(e.consultaOficial, e.correcao.ordem)).toBe(true);
  });
  it.each(etapasSql)('%s etapa %i: cópia decorada passa na A e falha na B', async (_id, _i, e) => {
    const a = await A.run(e.consultaOficial);
    const chumbada = copiaDecorada(e.consultaOficial, a);
    expect(chumbada).not.toBe(e.consultaOficial);
    expect(compareResults(await A.run(chumbada), a, e.correcao).ok).toBe(true);
    expect(compareResults(await B.run(chumbada), await B.run(e.consultaOficial), e.correcao).ok).toBe(false);
  });
  it.each(etapasSql)('%s etapa %i: só SQL dos distritos 1–3', (_id, _i, e) => {
    const proibido = /\b(using|natural|right|full|semi|anti|asof|positional|cross|with)\b|\(\s*select\b|select\s+\*|\bfrom\s+\w+\s+\w+\s*,/i;
    const sql = e.consultaOficial;
    expect(sql.match(proibido)?.[0] ?? '').toBe('');
    const joins = sql.match(/\bjoin\b/gi)?.length ?? 0;
    expect(sql.match(/\bjoin\s+\w+\s+\w+\s+on\b/gi)?.length ?? 0).toBe(joins);
    expect(portabilityNotes(sql, { ignorar: ['limit'] })).toEqual([]);
  });
});

describe('missões: texto', () => {
  it('nenhum texto cita norma, artigo ou prazo', () => {
    const norma = /\b(art\.|artigo|resolu[çc][ãa]o|circular|lei n)/i;
    for (const c of missoes) for (const t of textos(c)) expect(t.match(norma)?.[0] ?? '', c.id).toBe('');
  });
  it('texto sem flexão de gênero', () => {
    const flexao = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad)[ao]s?\b|\w\(a\)/i;
    for (const c of missoes) expect(textos(c).join('\n').match(flexao)?.[0] ?? '', c.id).toBe('');
  });
  it('tabelas com prefixo de camada citadas no texto existem no Aurora', () => {
    const nomes = new Set(auroraSchema().map((t) => t.name));
    for (const c of missoes) {
      const citadas = textos(c).join('\n').match(/\b(?:bruta|tratada|analitica|controle)_[a-z_]+/g) ?? [];
      for (const t of citadas) expect(nomes.has(t), `${c.id}: ${t}`).toBe(true);
    }
  });
});

// E4. Resumo-modelo (`resumo_modelo`) dos chefes dos distritos e das missões m-02 e m-05: obrigatório nesses 5
// itens, até 3 frases, com número com unidade, sem norma e sem flexão de gênero; cada número do texto é conferido no
// DuckDB na semente 1 (base de treino).
import { beforeAll, describe, expect, it } from 'vitest';
import { allCases, allMissoes, caseById, missaoById } from '../src/content/index';
import { parseCase } from '../src/content/schema';
import type { Case } from '../src/content/schema';
import { contarFrases, numerosDoTexto, temNumeroComUnidade } from '../src/ui/resumoGestao';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

const IDS = ['d1-15', 'd2-18', 'd3-18', 'm-02', 'm-05'] as const;
const item = (id: string): Case => {
  const c = caseById(id) ?? missaoById(id);
  if (!c) throw new Error(`${id} não encontrado`);
  return c;
};

/** 6179.28 → "6.179,28" (como o número aparece no texto). */
const brl = (v: string | null) => {
  const [int, dec] = String(v).split('.');
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${dec !== undefined ? ',' + dec : ''}`;
};

const D1_15 = `SELECT id FROM clientes WHERE (telefone IS NULL AND email IS NULL) OR renda_mensal < 0
  OR data_nascimento > DATE '2025-01-01' OR segmento NOT IN ('varejo', 'alta_renda', 'private')`;
const D2_18 = `SELECT conta_id, data_transacao, COUNT(*) AS saques, COUNT(DISTINCT cidade) AS cidades, SUM(valor) AS valor
  FROM transacoes WHERE tipo = 'saque' GROUP BY conta_id, data_transacao HAVING COUNT(DISTINCT cidade) > 1`;
const D2_18_REPETIDOS = `SELECT conta_id, data_transacao, COUNT(DISTINCT cidade) AS cidades
  FROM transacoes WHERE tipo = 'saque' GROUP BY conta_id, data_transacao HAVING COUNT(*) > 1`;
const D3_18 = `SELECT t.id, t.valor, COALESCE(SUM(l.valor), 0) AS liquidado,
    COUNT(l2.id) AS qualquer_liquidacao, COUNT(l.id) AS liquidadas
  FROM cartoes_transacoes t
  LEFT JOIN liquidacoes l ON l.transacao_id = t.id AND l.status = 'liquidada'
  LEFT JOIN (SELECT DISTINCT transacao_id, transacao_id AS id FROM liquidacoes) l2 ON l2.transacao_id = t.id
  WHERE t.status = 'aprovada' GROUP BY t.id, t.valor HAVING COALESCE(SUM(l.valor), 0) <> t.valor`;
const M02_DIAS = `SELECT data_referencia, COUNT(*) AS lotes, SUM(linhas) AS linhas FROM controle_cargas
  WHERE tabela = 'analitica_pix_diario' AND status = 'concluida' GROUP BY data_referencia`;
const M05_CENTAVOS = `SELECT r.compra_id, r.valor, SUM(p.valor) AS soma FROM bruta_razao_cartoes r
  JOIN tratada_parcelas p ON p.compra_id = r.compra_id WHERE r.tipo = 'compra'
  GROUP BY r.compra_id, r.valor HAVING SUM(p.valor) <> r.valor`;

/**
 * Cada número de cada resumo-modelo, na ordem em que aparece, com a consulta que o confere na semente 1 (o valor
 * passa por brl antes de comparar).
 */
const NUMEROS: Record<(typeof IDS)[number], [string, string][]> = {
  'd1-15': [
    ['17', `SELECT COUNT(*) FROM (${D1_15})`],
    ['300', 'SELECT COUNT(*) FROM clientes'],
    ['5', 'SELECT COUNT(*) FROM clientes WHERE telefone IS NULL AND email IS NULL'],
    ['4', 'SELECT COUNT(*) FROM clientes WHERE renda_mensal < 0'],
    ['3', "SELECT COUNT(*) FROM clientes WHERE data_nascimento > DATE '2025-01-01'"],
    ['5', "SELECT COUNT(*) FROM clientes WHERE segmento NOT IN ('varejo', 'alta_renda', 'private')"],
    ['17', `SELECT COUNT(*) FROM (${D1_15})`],
  ],
  'd2-18': [
    ['6', `SELECT COUNT(DISTINCT conta_id) FROM (${D2_18})`],
    ['2', `SELECT MAX(cidades) FROM (${D2_18})`],
    ['12', `SELECT SUM(saques) FROM (${D2_18})`],
    ['12.630,00', `SELECT SUM(valor) FROM (${D2_18})`],
    ['14', `SELECT COUNT(*) FROM (${D2_18_REPETIDOS})`],
    ['8', `SELECT COUNT(*) FROM (${D2_18_REPETIDOS}) WHERE cidades = 1`],
    ['6', `SELECT COUNT(DISTINCT conta_id) FROM (${D2_18})`],
  ],
  'd3-18': [
    ['990', "SELECT COUNT(*) FROM cartoes_transacoes WHERE status = 'aprovada'"],
    ['6', `SELECT COUNT(*) FROM (${D3_18})`],
    ['5.227,16', `SELECT SUM(valor - liquidado) FROM (${D3_18})`],
    ['3', `SELECT COUNT(*) FROM (${D3_18}) WHERE qualquer_liquidacao = 0`],
    ['2', `SELECT COUNT(*) FROM (${D3_18}) WHERE qualquer_liquidacao > 0 AND liquidadas = 0`],
    ['1', `SELECT COUNT(*) FROM (${D3_18}) WHERE liquidadas > 0`],
    ['6', `SELECT COUNT(*) FROM (${D3_18})`],
  ],
  'm-02': [
    ['16', `SELECT day(data_referencia) FROM (${M02_DIAS}) WHERE lotes < 5`],
    ['3', `SELECT lotes FROM (${M02_DIAS}) WHERE lotes < 5`],
    ['5', `SELECT MAX(lotes) FROM (${M02_DIAS})`],
    ['5.849', `SELECT linhas FROM (${M02_DIAS}) WHERE lotes < 5`],
    ['9.965,6', `SELECT ROUND(AVG(linhas), 1) FROM (${M02_DIAS}) WHERE lotes = 5`],
    ['15', `SELECT COUNT(*) FROM (${M02_DIAS}) WHERE lotes = 5`],
    ['2', "SELECT COUNT(*) FROM controle_cargas WHERE tabela = 'analitica_pix_diario' AND data_referencia = DATE '2024-12-16' AND status <> 'concluida'"],
  ],
  'm-05': [
    ['6.179,28', 'SELECT (SELECT SUM(valor) FROM tratada_parcelas) - (SELECT SUM(valor) FROM bruta_razao_cartoes)'],
    ['6.179,13', "SELECT -SUM(valor) FROM bruta_razao_cartoes WHERE tipo = 'estorno'"],
    ['2', "SELECT COUNT(*) FROM bruta_razao_cartoes WHERE tipo = 'estorno'"],
    ['0,15', `SELECT SUM(soma - valor) FROM (${M05_CENTAVOS})`],
    ['23', `SELECT COUNT(*) FROM (${M05_CENTAVOS})`],
  ],
};

describe('resumo_modelo: formato', () => {
  it('o schema lê resumo_modelo (opcional) em casos e missões', () => {
    const base = `id: d9-01\ndistrito: 1\nordem: 1\ntitulo: T\ntipo: logica\nconceitos: [x]\nhistoria: h\npergunta: p\n`
      + `dicas: [a, b, c]\nexplicacao: e\nopcoes: [s, n]\nresposta: 0\n`;
    expect(parseCase(base, 'x.yaml').resumoModelo).toBeUndefined();
    expect(parseCase(`${base}resumo_modelo: |\n  Achei 3 casos.\n  Recomendo revisar.\n`, 'x.yaml').resumoModelo).toBe('Achei 3 casos. Recomendo revisar.');
  });
  it('os 3 chefes dos distritos e as missões m-02 e m-05 têm resumo_modelo; nenhum outro item tem', () => {
    const com = [...allCases(), ...allMissoes()].filter((c) => c.resumoModelo).map((c) => c.id).sort();
    expect(com).toEqual([...IDS].sort());
    for (const id of IDS.slice(0, 3)) expect(item(id).chefe, id).toBe(true);
  });
  it.each(IDS)('%s: até 3 frases, com número com unidade, sem norma e sem flexão de gênero', (id) => {
    const t = item(id).resumoModelo!;
    expect(contarFrases(t), t).toBeLessThanOrEqual(3);
    expect(temNumeroComUnidade(t)).toBe(true);
    expect(t).toMatch(/[Rr]ecomendo/);
    expect(t.match(/\b(art\.|artigo|resolu[çc][ãa]o|circular|lei n|norma)/i)?.[0] ?? '').toBe('');
    expect(t.match(/\w\(a\)|\b(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh)[ao]s?\b/i)?.[0] ?? '').toBe('');
  });
  it.each(IDS)('%s: a tabela de números cobre exatamente os números do texto, na ordem', (id) => {
    expect(numerosDoTexto(item(id).resumoModelo!)).toEqual(NUMEROS[id].map(([n]) => n));
  });
});

describe('resumo_modelo: números conferidos no DuckDB (semente 1)', () => {
  let A: NodeRunner;
  beforeAll(async () => { A = await createNodeRunner(1); }, 60000);
  it.each(IDS)('%s', async (id) => {
    for (const [n, sql] of NUMEROS[id]) {
      const v = (await A.run(sql)).rows[0]?.[0] ?? null;
      expect(brl(v), `${id}: ${n} ← ${sql}`).toBe(n);
    }
  });
});

// sem_diff (E2): desliga a amostra da diferença ("Linhas que sobram na sua resposta" / "Linhas que faltam") no erro.
// Formato no schema, herança caso → etapa e a revisão do conteúdo: com a oficial de 4 a 6 linhas na semente 1, duas
// entregas erradas (as que ainda valem 3 ★) mostrariam a resposta inteira, então o caso ou a etapa leva sem_diff.
import { beforeAll, describe, expect, it } from 'vitest';
import { allCases, allMissoes } from '../src/content/index';
import { parseCase, type Case, type EtapaSql } from '../src/content/schema';
import { LINHAS_SEM_DIFF, MAX_AMOSTRA_DIFF } from '../src/engine/compare';
import { casoDaEtapa } from '../src/ui/etapas';
import { createNodeRunner, type NodeRunner } from './node/duckNode';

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
`;

describe('sem_diff no formato', () => {
  it('padrão desligado; sem_diff: true no caso e na etapa', () => {
    expect(parseCase(base + 'consulta_oficial: SELECT 1\n', 'x.yaml').semDiff).toBeFalsy();
    expect(parseCase(base + 'consulta_oficial: SELECT 1\nsem_diff: true\n', 'x.yaml').semDiff).toBe(true);
    const c = parseCase(base + `etapas:
  - pergunta: a
    consulta_oficial: SELECT 1
  - pergunta: b
    consulta_oficial: SELECT 2
    sem_diff: true
`, 'x.yaml');
    expect((c.etapas![0] as EtapaSql).semDiff).toBeFalsy();
    expect((c.etapas![1] as EtapaSql).semDiff).toBe(true);
  });
  it('recusa valor que não é true/false', () => {
    expect(() => parseCase(base + 'consulta_oficial: SELECT 1\nsem_diff: sim\n', 'c.yaml')).toThrow(/sem_diff/);
    expect(() => parseCase(base + 'etapas:\n  - pergunta: a\n    consulta_oficial: SELECT 1\n    sem_diff: 1\n', 'c.yaml')).toThrow(/etapa 1: .*sem_diff/);
  });
  it('o caso visto da etapa: sem_diff do caso vale em todas; o da etapa só nela', () => {
    const etapas = `etapas:
  - pergunta: a
    consulta_oficial: SELECT 1
  - pergunta: b
    consulta_oficial: SELECT 2
    sem_diff: true
`;
    const c = parseCase(base + etapas, 'x.yaml');
    expect(casoDaEtapa(c, 0).semDiff).toBeFalsy();
    expect(casoDaEtapa(c, 1).semDiff).toBe(true);
    const todo = parseCase(base + 'sem_diff: true\n' + etapas, 'x.yaml');
    expect(casoDaEtapa(todo, 0).semDiff).toBe(true);
    expect(casoDaEtapa(todo, 1).semDiff).toBe(true);
  });
});

/** Cada consulta SQL entregue na tela de investigação (investigacao, dados-sujos, achar-erro), caso ou etapa. */
interface Alvo { nome: string; sql: string; semDiff: boolean }
const NA_TELA_SQL: Case['tipo'][] = ['investigacao', 'dados-sujos', 'achar-erro'];
const alvos: Alvo[] = [...allCases(), ...allMissoes()].filter((c) => NA_TELA_SQL.includes(c.tipo)).flatMap((c): Alvo[] => {
  if (!c.etapas?.length) return c.consultaOficial ? [{ nome: c.id, sql: c.consultaOficial, semDiff: c.semDiff === true }] : [];
  return c.etapas.flatMap((_, i) => {
    const v = casoDaEtapa(c, i);
    return c.etapas![i].tipo === 'sql' ? [{ nome: `${c.id} etapa ${i + 1}`, sql: v.consultaOficial!, semDiff: v.semDiff === true }] : [];
  });
});

/**
 * Revisão de E2 (justificativa de cada um no relatório da tarefa): oficial de 4 a 6 linhas na semente 1 — com a
 * tolerância de 2 entregas erradas por etapa, 2 × 3 linhas de "faltam" mostrariam a resposta toda ainda valendo 3 ★.
 */
const MARCADOS = [
  'd1-11', 'd2-06', 'd2-09', 'd2-10', 'd2-14 etapa 2', 'd2-18', 'd3-10', 'd3-12', 'd3-14', 'd3-15 etapa 2', 'd3-16', 'd3-18',
  'm-04 etapa 1', 'm-04 etapa 2', 'm-04 etapa 3',
];

describe('revisão do sem_diff no conteúdo', () => {
  let A: NodeRunner;
  beforeAll(async () => { A = await createNodeRunner(1); }, 60000);

  it('a lista de marcados é exatamente a dos YAML', () => {
    expect(alvos.filter((a) => a.semDiff).map((a) => a.nome).sort()).toEqual([...MARCADOS].sort());
  });

  it.each(alvos.map((a) => [a.nome, a] as [string, Alvo]))('%s: sem_diff onde 2 amostras dariam a resposta toda', async (_n, a) => {
    const n = (await A.run(a.sql)).rows.length;
    if (n > LINHAS_SEM_DIFF && n <= 2 * MAX_AMOSTRA_DIFF) expect(a.semDiff, `${a.nome} tem ${n} linhas e precisa de sem_diff`).toBe(true);
  });
});

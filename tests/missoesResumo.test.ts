import { describe, expect, it } from 'vitest';
import { parseMissao } from '../src/content/schema';
import { allMissoes, carregarMissoes, missaoById } from '../src/content/index';
import { emptyProgress, recordResult, type Progress } from '../src/progress/model';
import { proximaMissao, resumoDasMissoes } from '../src/progress/missoes';

const yaml = (id: string, ordem: number, etapas: string) => `
id: ${id}
distrito: 0
ordem: ${ordem}
titulo: Missão ${ordem}
tipo: investigacao
conceitos: [select-colunas]
area: cadastro
remetente: Governança de Dados
ambiente: ${ordem === 2 ? 'homologacao' : 'producao'}
chamado: CH-100${ordem}
historia: h
pergunta: p
dicas: [d1, d2, d3]
explicacao: e
etapas:
${etapas}`;
const ESC = '  - tipo: escolha\n    pergunta: Q?\n    opcoes: [a, b]\n    resposta: 0\n    explicacao: x\n';
const SQL = '  - pergunta: Quantos?\n    consulta_oficial: SELECT 1\n';

// m-02 só de escolha (joga no celular); m-01 e m-03 têm SQL. Fora de ordem de propósito.
const m3 = parseMissao(yaml('m-03', 3, ESC + SQL + SQL), 'm-03.yaml');
const m1 = parseMissao(yaml('m-01', 1, ESC + SQL), 'm-01.yaml');
const m2 = parseMissao(yaml('m-02', 2, ESC + ESC), 'm-02.yaml');
const missoes = [m3, m1, m2];
const agora = new Date('2026-12-26T12:00:00Z');
const resolver = (p: Progress, id: string, hintsUsed = 0): Progress =>
  recordResult(p, id, { correct: true, hintsUsed, errosTolerados: 0 }, agora);

describe('resumo das missões', () => {
  it('resumo na ordem, com estado e estrelas do registro', () => {
    const p = resolver(resolver(emptyProgress(), 'm-01'), 'm-03', 2);
    const r = resumoDasMissoes(p, missoes, false);
    expect(r.map((x) => x.id)).toEqual(['m-01', 'm-02', 'm-03']);
    expect(r[0]).toEqual({
      id: 'm-01', ordem: 1, titulo: 'Missão 1', chamado: 'CH-1001', remetente: 'Governança de Dados', ambiente: 'producao',
      etapas: 2, estado: 'resolvida', estrelas: 3, paraComputador: false,
    });
    expect(r[1]).toMatchObject({ estado: 'nova', estrelas: 0, ambiente: 'homologacao', etapas: 2 });
    expect(r[2]).toMatchObject({ estado: 'resolvida', etapas: 3 });
    expect(r[2].estrelas).toBeLessThan(3);
    expect(r[2].estrelas).toBeGreaterThan(0);
  });

  it('no celular, missão com SQL fica paraComputador', () => {
    const r = resumoDasMissoes(emptyProgress(), missoes, true);
    expect(r.map((x) => x.paraComputador)).toEqual([true, false, true]);
    expect(resumoDasMissoes(emptyProgress(), missoes, false).every((x) => !x.paraComputador)).toBe(true);
  });

  it('proximaMissao pula resolvidas e, no celular, as de computador; null quando acabou', () => {
    const p0 = emptyProgress();
    expect(proximaMissao(p0, missoes, false)?.id).toBe('m-01');
    expect(proximaMissao(p0, missoes, true)?.id).toBe('m-02');
    const p1 = resolver(p0, 'm-01');
    expect(proximaMissao(p1, missoes, false)?.id).toBe('m-02');
    const p2 = resolver(p1, 'm-02');
    expect(proximaMissao(p2, missoes, false)?.id).toBe('m-03');
    expect(proximaMissao(p2, missoes, true)).toBeNull();
    expect(proximaMissao(resolver(p2, 'm-03'), missoes, false)).toBeNull();
    expect(proximaMissao(p0, [], false)).toBeNull();
  });

  it('allMissoes com a pasta vazia devolve []', () => {
    expect(carregarMissoes({})).toEqual([]);
    const lidas = carregarMissoes({ '/content/missoes/b.yaml': yaml('m-02', 2, ESC + ESC), '/content/missoes/a.yaml': yaml('m-01', 1, ESC + SQL) });
    expect(lidas.map((m) => m.id)).toEqual(['m-01', 'm-02']);
    expect(() => carregarMissoes({ '/content/missoes/x.yaml': yaml('d1-01', 1, ESC + SQL) })).toThrow(/x\.yaml/);
    // a pasta real: só missões, em ordem, e missaoById acha cada uma
    const reais = allMissoes();
    for (const m of reais) { expect(m.id).toMatch(/^m-\d{2}$/); expect(missaoById(m.id)).toBe(m); }
    expect(reais.map((m) => m.ordem)).toEqual([...reais.map((m) => m.ordem)].sort((a, b) => a - b));
    expect(missaoById('m-99')).toBeUndefined();
  });
});

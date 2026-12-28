import { describe, expect, it } from 'vitest';
import { allCases, casesOfDistrict } from '../../src/content';
import { parseMissao } from '../../src/content/schema';
import { emptyProgress, withPlacement, type Progress } from '../../src/progress/model';
import * as esteira from '../../src/os/pipeline/esteira';
import { estadoDaTelaDeMissao } from '../../src/ui/missoes/telaDeMissao';

const { esteiraDaMissao } = esteira;

const yaml = (id: string, ordem: number, etapas: string) => `
id: ${id}
distrito: 0
ordem: ${ordem}
titulo: Missão ${ordem}
tipo: investigacao
conceitos: [select-colunas]
area: cadastro
remetente: Governança de Dados
ambiente: producao
chamado: CH-100${ordem}
historia: h
pergunta: p
dicas: [d1, d2, d3]
explicacao: e
etapas:
${etapas}`;
const sql = (t?: string) => `  - ${t ? `titulo: ${t}\n    ` : ''}pergunta: Quantos?\n    consulta_oficial: SELECT 1\n`;
const esc = (t: string) => `  - tipo: escolha\n    titulo: ${t}\n    pergunta: Q?\n    opcoes: [a, b]\n    resposta: 0\n    explicacao: x\n`;
const m = parseMissao(yaml('m-02', 2, sql('Lotes por dia') + sql() + esc('Resposta à área')), 'm-02.yaml');

const cases = allCases();
const agora = new Date('2026-12-26T12:00:00Z');
const conceitosDe = (...ds: number[]) => [...new Set(ds.flatMap((n) => casesOfDistrict(n).flatMap((c) => c.conceitos)))];
const resolver = (p: Progress, id: string): Progress => ({
  ...p, records: { ...p.records, [id]: { caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, solvedAt: agora.toISOString(), updatedAt: agora.toISOString() } },
});
const ateD3 = (): Progress => {
  let p = withPlacement(emptyProgress(), conceitosDe(1, 2, 3), agora);
  for (const id of ['d1-15', 'd2-18', 'd3-18']) p = resolver(p, id);
  return p;
};

describe('esteira do Pipeline', () => {
  it('esteira: etapas feitas, a atual e as pendentes, com título e espécie', () => {
    expect(esteiraDaMissao(m, 1, false)).toEqual([
      { n: 1, titulo: 'Lotes por dia', especie: 'Consulta', estado: 'feita' },
      { n: 2, titulo: 'Etapa 2', especie: 'Consulta', estado: 'atual' },
      { n: 3, titulo: 'Resposta à área', especie: 'Decisão', estado: 'pendente' },
    ]);
    expect(esteiraDaMissao(m, 0, false).map((c) => c.estado)).toEqual(['atual', 'pendente', 'pendente']);
  });

  it('missão resolvida sem etapa guardada: tudo feito', () => {
    expect(esteiraDaMissao(m, undefined, true).map((c) => c.estado)).toEqual(['feita', 'feita', 'feita']);
  });

  it('missão resolvida sendo jogada de novo: a esteira segue a etapa guardada', () => {
    expect(esteiraDaMissao(m, 0, true).map((c) => c.estado)).toEqual(['atual', 'pendente', 'pendente']);
    expect(esteiraDaMissao(m, 2, true).map((c) => c.estado)).toEqual(['feita', 'feita', 'atual']);
  });

  it('sem etapa guardada numa missão não resolvida: etapa 1 atual', () => {
    expect(esteiraDaMissao(m, undefined, false).map((c) => c.estado)).toEqual(['atual', 'pendente', 'pendente']);
  });

  it('etapa guardada fora da faixa é ajustada', () => {
    expect(esteiraDaMissao(m, 9, false).map((c) => c.estado)).toEqual(['feita', 'feita', 'atual']);
    expect(esteiraDaMissao(m, -3, false).map((c) => c.estado)).toEqual(['atual', 'pendente', 'pendente']);
    expect(esteiraDaMissao(m, 1.5, false).map((c) => c.estado)).toEqual(['atual', 'pendente', 'pendente']);
  });

  it('o Pipeline decide pela mesma função da tela de missão (sem cópia em esteira.ts)', () => {
    expect(Object.keys(esteira)).not.toContain('estadoDoPipeline');
  });

  it('estadoDaTelaDeMissao no Pipeline: trancada sem progresso, desconhecida, e a missão com o D3 sem ver a promoção', () => {
    const t = estadoDaTelaDeMissao('m-02', emptyProgress(), cases, [m]);
    expect(t.tipo).toBe('trancada');
    if (t.tipo === 'trancada') expect(t.texto).toMatch(/^Para abrir o Portal de Dados/);
    expect(estadoDaTelaDeMissao('m-99', ateD3(), cases, [m])).toEqual({ tipo: 'desconhecida' });
    expect(estadoDaTelaDeMissao('m-99', emptyProgress(), cases, [m])).toEqual({ tipo: 'desconhecida' });
    expect(estadoDaTelaDeMissao('m-02', ateD3(), cases, [m])).toEqual({ tipo: 'missao', missao: m });
  });
});

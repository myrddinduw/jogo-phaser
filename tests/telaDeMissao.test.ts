import { describe, expect, it } from 'vitest';
import { allCases, casesOfDistrict } from '../src/content';
import { parseMissao } from '../src/content/schema';
import { auroraSchema } from '../src/data/schema';
import { camadaDaTabela } from '../src/data/camadas';
import { comoAbrirMissoes } from '../src/progress/carreira';
import { emptyProgress, recordResult, withPlacement, type Progress } from '../src/progress/model';
import {
  cabecalhoDaMissao, chamadoDaSessao, estadoDaTelaDeMissao, linkDepoisDaMissao, secaoDeMissoes, solucaoDasEtapas, tabelasVisiveis,
  textoUltimaTentativaDaEtapa,
} from '../src/ui/missoes/telaDeMissao';

const cases = allCases();
const agora = new Date('2026-12-26T12:00:00Z');
const conceitosDe = (...ds: number[]) => [...new Set(ds.flatMap((n) => casesOfDistrict(n).flatMap((c) => c.conceitos)))];
const resolver = (p: Progress, id: string): Progress => recordResult(p, id, { correct: true, hintsUsed: 0, errosTolerados: 0 }, agora);
/** D1, D2 e D3 dominados pelo nivelamento, com os chefes resolvidos: missões abertas (a promoção não foi vista). */
const ateD3 = (): Progress => {
  let p = withPlacement(emptyProgress(), conceitosDe(1, 2, 3), agora);
  for (const id of ['d1-15', 'd2-18', 'd3-18']) p = resolver(p, id);
  return p;
};
/** D1 e D2 completos: o D3 está aberto, as missões não. */
const ateD2 = (): Progress => {
  let p = withPlacement(emptyProgress(), conceitosDe(1, 2), agora);
  for (const id of ['d1-15', 'd2-18']) p = resolver(p, id);
  return p;
};

// Missões de exemplo (o conteúdo de verdade chega em content/missoes).
const yaml = (id: string, ordem: number, etapas: string) => `
id: ${id}
distrito: 0
ordem: ${ordem}
titulo: Missão de exemplo ${ordem}
tipo: investigacao
conceitos: [select-colunas]
area: cadastro
remetente: Marketing · Campanhas
ambiente: ${ordem === 2 ? 'homologacao' : 'producao'}
chamado: CH-900${ordem}
historia: h
pergunta: p
dicas: [d1, d2, d3]
explicacao: e
etapas:
${etapas}`;
const ESC = (t: string) => `  - tipo: escolha\n    titulo: ${t}\n    pergunta: Q?\n    opcoes: [negar o CPF, mandar tudo]\n    resposta: 0\n    explicacao: x\n`;
const SQL = (t: string) => `  - titulo: ${t}\n    pergunta: Quantos?\n    consulta_oficial: SELECT 1 AS n\n`;
const m1 = parseMissao(yaml('m-01', 1, ESC('Resposta') + ESC('Tabela')), 'm-01.yaml');
const m2 = parseMissao(yaml('m-02', 2, SQL('Lotes') + ESC('Decisão')), 'm-02.yaml');
const m3 = parseMissao(yaml('m-03', 3, ESC('Só escolha') + ESC('Outra')), 'm-03.yaml');
const missoes = [m1, m2, m3];

describe('estadoDaTelaDeMissao', () => {
  it('sem progresso: trancada com o texto do Portal', () => {
    const e = estadoDaTelaDeMissao('m-01', emptyProgress(), cases, missoes);
    const como = comoAbrirMissoes(emptyProgress(), cases);
    expect(e).toEqual({ tipo: 'trancada', texto: como.texto, fracao: como.fracao });
    expect(como.texto).toMatch(/^Para abrir o Portal de Dados/);
  });

  it('id desconhecido: desconhecida (com ou sem missões abertas)', () => {
    expect(estadoDaTelaDeMissao('m-99', emptyProgress(), cases, missoes)).toEqual({ tipo: 'desconhecida' });
    expect(estadoDaTelaDeMissao('m-99', ateD3(), cases, missoes)).toEqual({ tipo: 'desconhecida' });
    expect(estadoDaTelaDeMissao('d1-01', ateD3(), cases, missoes)).toEqual({ tipo: 'desconhecida' });
    expect(estadoDaTelaDeMissao('m-01', ateD3(), cases, [])).toEqual({ tipo: 'desconhecida' });
  });

  it('com o D3 dominado e d3-18: a missão, mesmo sem a promoção vista', () => {
    const p = ateD3();
    expect(p.promocoesVistas ?? []).toEqual([]);
    expect(estadoDaTelaDeMissao('m-02', p, cases, missoes)).toEqual({ tipo: 'missao', missao: m2 });
  });
});

describe('seção de missões e Sessão de hoje', () => {
  it('Home: nada antes do D3; trancada com o texto do Portal com o D3 aberto; aberta depois', () => {
    expect(secaoDeMissoes(emptyProgress(), cases)).toEqual({ tipo: 'nada' });
    const s = secaoDeMissoes(ateD2(), cases);
    expect(s.tipo).toBe('trancada');
    if (s.tipo === 'trancada') {
      expect(s.texto).toBe(comoAbrirMissoes(ateD2(), cases).texto);
      expect(s.fracao).toBeGreaterThanOrEqual(0);
      expect(s.fracao).toBeLessThan(1);
    }
    expect(secaoDeMissoes(ateD3(), cases)).toEqual({ tipo: 'aberta' });
  });

  it('Sessão de hoje: o próximo chamado só com missões abertas, jogável no aparelho', () => {
    expect(chamadoDaSessao(emptyProgress(), cases, missoes, false)).toBeNull();
    expect(chamadoDaSessao(ateD3(), cases, missoes, false)?.id).toBe('m-01');
    const p = resolver(ateD3(), 'm-01');
    expect(chamadoDaSessao(p, cases, missoes, false)?.id).toBe('m-02');
    // no celular a m-02 (com SQL) fica para o computador
    expect(chamadoDaSessao(p, cases, missoes, true)?.id).toBe('m-03');
    expect(chamadoDaSessao(ateD3(), cases, [], false)).toBeNull();
  });
});

describe('tela da missão', () => {
  it('cabeçalho: missão, chamado, remetente e o selo do ambiente', () => {
    expect(cabecalhoDaMissao(m1)).toBe('Missão 1 · CH-9001 · Marketing · Campanhas · PRODUÇÃO · LEITURA');
    expect(cabecalhoDaMissao(m2)).toBe('Missão 2 · CH-9002 · Marketing · Campanhas · HOMOLOGAÇÃO');
  });

  it('depois da missão: a próxima missão jogável; na última, voltar às missões', () => {
    expect(linkDepoisDaMissao(m1, missoes, false)).toEqual({ href: '#/missao/m-02', rotulo: 'Próxima missão →' });
    expect(linkDepoisDaMissao(m1, missoes, true)).toEqual({ href: '#/missao/m-03', rotulo: 'Próxima missão →' });
    expect(linkDepoisDaMissao(m3, missoes, false)).toEqual({ href: '#/missoes', rotulo: 'Voltar às missões' });
  });

  it('solução oficial: consulta nas etapas SQL e a decisão certa nas de escolha', () => {
    expect(solucaoDasEtapas(m2)).toEqual([
      { n: 1, titulo: 'Lotes', consulta: 'SELECT 1 AS n' },
      { n: 2, titulo: 'Decisão', decisao: 'negar o CPF' },
    ]);
  });
});

describe('tabelas do painel dos casos', () => {
  it('as tabelas com camada só aparecem com as missões abertas; as antigas ficam iguais', () => {
    const todas = auroraSchema();
    const antigas = todas.filter((t) => camadaDaTabela(t.name) === null);
    expect(antigas.length).toBeGreaterThan(0);
    expect(antigas.length).toBeLessThan(todas.length);
    expect(tabelasVisiveis(todas, false)).toEqual(antigas);
    expect(tabelasVisiveis(todas, true)).toEqual(todas);
  });
});

describe('textoUltimaTentativaDaEtapa', () => {
  it('antes da última etapa, avisa que a missão segue; na última, que a missão encerra', () => {
    expect(textoUltimaTentativaDaEtapa(0, 3)).toMatch(/você segue para a próxima etapa\.$/);
    expect(textoUltimaTentativaDaEtapa(1, 3)).toMatch(/você segue para a próxima etapa\.$/);
    const ultima = textoUltimaTentativaDaEtapa(2, 3);
    expect(ultima).not.toMatch(/próxima etapa/);
    expect(ultima).toMatch(/^Você tem mais uma tentativa\. Se errar de novo, eu mostro a resposta e a missão termina/);
  });
});

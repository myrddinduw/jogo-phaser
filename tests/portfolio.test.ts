// E5. Portfólio exportável: HTML estático, autocontido e imprimível montado do progresso (sem JS, sem rede), com a
// consulta guardada de quem joga ou a oficial marcada como solução de referência, os resumos para a gestão e os
// conceitos dominados. Também a consulta aceita guardada no aparelho e o nome lido do perfil do aparelho.
import { describe, expect, it } from 'vitest';
import { allCases, allConceptCards, allExpressa, allMissoes } from '../src/content/index';
import { emptyProgress, type CaseRecord, type Progress } from '../src/progress/model';
import { salvarResumo } from '../src/progress/resumos';
import {
  AVISO_DADOS_SINTETICOS, escaparHtml, montarPortfolio, nomeDoArquivoDoPortfolio, nomeDoPerfilDoAparelho, type FontesDoPortfolio,
} from '../src/progress/portfolio';
import { CHAVE_CONSULTAS, guardarConsulta, lerConsultas, LIMITE_CONSULTA } from '../src/progress/consultasGuardadas';
import { CHAVE_PERFIL, lerPerfil } from '../src/os/perfil';

const QUANDO = '2026-12-20T10:00:00.000Z';
const AGORA = new Date(2026, 11, 28, 15, 30);
const resolvido = (id: string, extra: Partial<CaseRecord> = {}): CaseRecord =>
  ({ caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, versaoRegra: 2, solvedAt: QUANDO, updatedAt: QUANDO, ...extra });
const comResolvidos = (ids: string[]): Progress => {
  const p = emptyProgress();
  return { ...p, records: Object.fromEntries(ids.map((id) => [id, resolvido(id)])) };
};
const titulos = new Map(allConceptCards().map((c) => [c.id, c.titulo]));
const fontes = (over: Partial<FontesDoPortfolio> = {}): FontesDoPortfolio => ({
  casos: allCases(), missoes: allMissoes(), expressa: allExpressa(), consultas: {},
  tituloDoConceito: (id) => titulos.get(id), geradoEm: AGORA, nome: null, ...over,
});

class Memoria {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('escaparHtml', () => {
  it('escapa &, <, >, aspas duplas e simples', () => {
    expect(escaparHtml(`<script>alert("x") & 'y'</script>`)).toBe('&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;');
    expect(escaparHtml('sem nada')).toBe('sem nada');
  });
});

describe('montarPortfolio: documento estático', () => {
  const html = montarPortfolio(comResolvidos(['d1-01']), fontes());
  it('é um HTML completo em pt-BR, com CSS embutido e regras de impressão', () => {
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toMatch(/<style>[\s\S]*@media print[\s\S]*<\/style>/);
  });
  it('sem JS nem rede: nenhum <script>, nenhum on…=, nenhum http(s)://, nenhum src= ou <link>, e CSP que bloqueia tudo', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
    expect(html).not.toMatch(/https?:\/\//i);
    expect(html).not.toMatch(/\ssrc=|<link|<iframe|<img|url\(/i);
    expect(html).toContain(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`);
  });
  it('o aviso de dados 100% sintéticos do Banco Aurora fictício fica no topo, antes de qualquer caso', () => {
    expect(AVISO_DADOS_SINTETICOS).toMatch(/100% sintéticos/);
    expect(AVISO_DADOS_SINTETICOS).toMatch(/Banco Aurora/);
    expect(AVISO_DADOS_SINTETICOS).toMatch(/fictício/);
    const i = html.indexOf(escaparHtml(AVISO_DADOS_SINTETICOS));
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(html.indexOf('Os clientes private'));
  });
  it('traz a data de geração no formato dd/mm/aaaa', () => {
    expect(html).toContain('28/12/2026');
  });
});

describe('montarPortfolio: o que foi resolvido', () => {
  it('caso resolvido com título, conceitos praticados (pelo título do cartão) e a oficial como solução de referência', () => {
    const html = montarPortfolio(comResolvidos(['d1-01']), fontes());
    expect(html).toContain('Os clientes private');
    expect(html).toContain(escaparHtml(titulos.get('where-filtros')!));
    expect(html).toContain('Solução de referência');
    expect(html).toContain(escaparHtml("SELECT nome, cidade, segmento FROM clientes WHERE segmento = 'private'"));
    expect(html).not.toContain('Sua consulta');
  });
  it('com a consulta guardada, mostra a de quem joga (escapada) e não a oficial', () => {
    const minha = "SELECT nome, cidade, segmento\nFROM clientes\nWHERE segmento = 'private' -- <minha>";
    const html = montarPortfolio(comResolvidos(['d1-01']), fontes({ consultas: { 'd1-01': { 0: minha } } }));
    expect(html).toContain('Sua consulta');
    expect(html).toContain(escaparHtml(minha));
    expect(html).not.toContain('<minha>');
    expect(html).not.toContain('Solução de referência');
  });
  it('caso não resolvido não entra; caso de escolha entra sem consulta', () => {
    const c = allCases().find((x) => x.tipo === 'logica' || x.tipo === 'prever-saida')!;
    const p = comResolvidos([c.id]);
    p.records['d1-01'] = { ...resolvido('d1-01'), solved: false };
    const html = montarPortfolio(p, fontes());
    expect(html).toContain(escaparHtml(c.titulo));
    expect(html).not.toContain('Os clientes private');
    expect(html).not.toContain('Solução de referência');
  });
  it('missão em etapas: uma consulta por etapa SQL (a guardada ou a de referência) e a decisão da etapa de escolha', () => {
    const m = allMissoes().find((x) => x.id === 'm-02')!;
    const sqls = m.etapas!.flatMap((e, i) => (e.tipo === 'sql' ? [i] : []));
    const escolha = m.etapas!.find((e) => e.tipo === 'escolha');
    const html = montarPortfolio(comResolvidos(['m-02']), fontes({ consultas: { 'm-02': { [sqls[0]]: 'SELECT 1 AS minha_etapa' } } }));
    expect(html).toContain(escaparHtml(m.titulo));
    expect(html).toContain(escaparHtml(m.missao!.chamado));
    expect(html).toContain('SELECT 1 AS minha_etapa');
    for (const i of sqls.slice(1)) {
      const e = m.etapas![i];
      if (e.tipo === 'sql') expect(html).toContain(escaparHtml(e.consultaOficial));
    }
    if (escolha?.tipo === 'escolha') expect(html).toContain(escaparHtml(escolha.opcoes[escolha.resposta]));
  });
  it('ordem estável: distritos (distrito, ordem), depois missões, depois a trilha expressa, seja qual for a ordem do registro', () => {
    const ids = ['x-02', 'm-01', 'd2-06', 'd1-02', 'x-01', 'd1-01'];
    const a = montarPortfolio(comResolvidos(ids), fontes());
    const b = montarPortfolio(comResolvidos([...ids].reverse()), fontes());
    expect(a).toBe(b);
    const pos = (id: string) => a.indexOf(`id="${id}"`);
    const ordem = ['d1-01', 'd1-02', 'd2-06', 'm-01', 'x-01', 'x-02'];
    for (const id of ordem) expect(pos(id)).toBeGreaterThan(0);
    expect([...ordem].sort((x, y) => pos(x) - pos(y))).toEqual(ordem);
    expect(a.indexOf('Missões de dados')).toBeLessThan(pos('m-01'));
    expect(a.indexOf('Trilha expressa')).toBeLessThan(pos('x-01'));
  });
});

describe('montarPortfolio: resumos, conceitos e nome', () => {
  it('resumos para a gestão de resumosEscritos, com o título do caso e o texto escapado', () => {
    let p = comResolvidos(['d1-15']);
    p = salvarResumo(p, 'd1-15', 'Achei 3 cadastros <b>duplicados</b> & recomendo revisar.', new Date('2026-12-27T10:00:00Z'));
    const html = montarPortfolio(p, fontes());
    expect(html).toContain('Resumos para a gestão');
    expect(html).toContain('Achei 3 cadastros &lt;b&gt;duplicados&lt;/b&gt; &amp; recomendo revisar.');
    expect(html).not.toContain('<b>duplicados');
  });
  it('conceitos dominados pelo título do cartão, em ordem alfabética', () => {
    const conceitos = ['where-filtros', 'select-colunas'];
    const p: Progress = { ...emptyProgress(), placement: { concepts: conceitos, updatedAt: QUANDO } };
    const html = montarPortfolio(p, fontes());
    expect(html).toContain('Conceitos dominados');
    const t = conceitos.map((k) => escaparHtml(titulos.get(k)!)).sort((x, y) => x.localeCompare(y, 'pt-BR'));
    expect(html.indexOf(t[0])).toBeLessThan(html.indexOf(t[1]));
  });
  it('o nome vem do perfil do aparelho (escapado); sem nome, nenhum nome inventado', () => {
    const com = montarPortfolio(emptyProgress(), fontes({ nome: 'Alex <M.>' }));
    expect(com).toContain('Alex &lt;M.&gt;');
    const sem = montarPortfolio(emptyProgress(), fontes({ nome: null }));
    expect(sem).toContain('<title>Portfólio de SQL · Detetive de Dados</title>');
    expect(sem).not.toContain(' — ');
  });
  it('progresso vazio: arquivo amigável, com o aviso e o convite para resolver o primeiro caso', () => {
    const html = montarPortfolio(emptyProgress(), fontes());
    expect(html).toContain(escaparHtml(AVISO_DADOS_SINTETICOS));
    expect(html).toContain('Ainda não há casos resolvidos neste aparelho');
    expect(html).not.toContain('Resumos para a gestão');
    expect(html).not.toContain('Conceitos dominados');
  });
});

describe('nomeDoArquivoDoPortfolio', () => {
  it('usa o dia local', () => {
    expect(nomeDoArquivoDoPortfolio(AGORA)).toBe('portfolio-detetive-de-dados-2026-12-28.html');
  });
});

describe('nomeDoPerfilDoAparelho', () => {
  it('lê o mesmo nome que o crachá do AuroraOS (lerPerfil) e null quando não há', () => {
    const kv = new Memoria();
    expect(nomeDoPerfilDoAparelho(kv)).toBeNull();
    kv.setItem(CHAVE_PERFIL, JSON.stringify({ nome: '  Alex M. ', tema: 'classico', criadoEm: QUANDO }));
    expect(nomeDoPerfilDoAparelho(kv)).toBe(lerPerfil(kv)!.nome);
    for (const ruim of ['{quebrado', JSON.stringify({ nome: '' }), JSON.stringify({ nome: 'x'.repeat(41) }), JSON.stringify({ nome: 3 })]) {
      kv.setItem(CHAVE_PERFIL, ruim);
      expect(nomeDoPerfilDoAparelho(kv)).toBe(lerPerfil(kv)?.nome ?? null);
    }
  });
  it('armazenamento bloqueado dá null', () => {
    expect(nomeDoPerfilDoAparelho({ getItem: () => { throw new Error('bloqueado'); } })).toBeNull();
  });
});

describe('consultas guardadas no aparelho', () => {
  it('guarda a consulta aceita por caso e etapa; a mais recente substitui', () => {
    const kv = new Memoria();
    expect(lerConsultas(kv)).toEqual({});
    guardarConsulta(kv, 'd1-01', 0, 'SELECT 1');
    guardarConsulta(kv, 'm-02', 1, 'SELECT 2');
    guardarConsulta(kv, 'd1-01', 0, 'SELECT 3');
    expect(lerConsultas(kv)).toEqual({ 'd1-01': { 0: 'SELECT 3' }, 'm-02': { 1: 'SELECT 2' } });
    expect(kv.m.has(CHAVE_CONSULTAS)).toBe(true);
  });
  it('ignora texto vazio ou enorme e descarta o que estiver malformado ao ler', () => {
    const kv = new Memoria();
    guardarConsulta(kv, 'd1-01', 0, '   ');
    guardarConsulta(kv, 'd1-01', 0, 'x'.repeat(LIMITE_CONSULTA + 1));
    expect(lerConsultas(kv)).toEqual({});
    kv.setItem(CHAVE_CONSULTAS, '{quebrado');
    expect(lerConsultas(kv)).toEqual({});
    kv.setItem(CHAVE_CONSULTAS, JSON.stringify({ 'd1-01': { 0: 'SELECT 1', 1: 7, x: 'SELECT 2' }, 'd1-02': 'texto', 'd1-03': [] }));
    expect(lerConsultas(kv)).toEqual({ 'd1-01': { 0: 'SELECT 1' } });
  });
  it('armazenamento cheio ou bloqueado não quebra', () => {
    const kv = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(() => guardarConsulta(kv, 'd1-01', 0, 'SELECT 1')).not.toThrow();
    expect(lerConsultas(kv)).toEqual({});
  });
});

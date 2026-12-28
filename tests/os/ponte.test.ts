import { describe, expect, it } from 'vitest';
import { parseRoute } from '../../src/app/router';
import { HASH_DO_OS, acaoDaPonte, ehLinkDoInicio, pedidoDaRota } from '../../src/os/ponteDeRotas';
import { APPS } from '../../src/os/apps';
import { TIPOS_JANELA } from '../../src/os/janelas/tipos';

const de = (hash: string) => pedidoDaRota(parseRoute(hash));

describe('ponte de rotas', () => {
  it('cada rota do jogo vira a janela certa', () => {
    expect(de('#/caso/d1-03')).toEqual({ janela: 'correio', params: { caso: 'd1-03' } });
    expect(de('#/revisao')).toEqual({ janela: 'agenda', params: {} });
    expect(de('#/revisao/tec:sql-count')).toEqual({ janela: 'agenda', params: { item: 'tec:sql-count' } });
    expect(de('#/nivelamento')).toEqual({ janela: 'nivelamento', params: { distrito: 1 } });
    expect(de('#/nivelamento/3')).toEqual({ janela: 'nivelamento', params: { distrito: 3 } });
    expect(de('#/perfil')).toEqual({ janela: 'perfil', params: {} });
    expect(de('#/selecao')).toEqual({ janela: 'rh', params: { rota: { name: 'selecao' } } });
    expect(de('#/selecao/case/x1')).toEqual({ janela: 'rh', params: { rota: { name: 'selecao-case', id: 'x1' } } });
    expect(de('#/selecao/treino/logica/sessao')).toEqual({ janela: 'rh', params: { rota: { name: 'selecao-treino', categoria: 'logica', sessao: true } } });
    for (const h of ['#/selecao/entrevista', '#/selecao/cases', '#/selecao/testes', '#/selecao/simulado/10']) expect(de(h)?.janela).toBe('rh');
  });

  it('#/modelos abre a Central de Modelos', () => {
    expect(de('#/modelos')).toEqual({ janela: 'modelos', params: {} });
    expect(acaoDaPonte('#/modelos', false)).toEqual({ tipo: 'janela', janela: 'modelos', params: {} });
  });

  it('#/paineis abre os Painéis', () => {
    expect(de('#/paineis')).toEqual({ janela: 'paineis', params: {} });
    expect(acaoDaPonte('#/paineis', false)).toEqual({ tipo: 'janela', janela: 'paineis', params: {} });
  });

  it('#/missao/m-02 abre o Pipeline na missão; #/missoes abre o Portal', () => {
    expect(de('#/missao/m-02')).toEqual({ janela: 'pipeline', params: { missao: 'm-02' } });
    expect(de('#/missoes')).toEqual({ janela: 'portal', params: {} });
    expect(acaoDaPonte('#/missao/m-02', false)).toEqual({ tipo: 'janela', janela: 'pipeline', params: { missao: 'm-02' } });
    expect(acaoDaPonte('#/missao/m-02', false, 'popstate')).toBeNull();
  });

  it('#/caso/m-01 (id de missão) abre o Pipeline na missão, não o Correio', () => {
    expect(de('#/caso/m-01')).toEqual({ janela: 'pipeline', params: { missao: 'm-01' } });
    expect(acaoDaPonte('#/caso/m-05', false)).toEqual({ tipo: 'janela', janela: 'pipeline', params: { missao: 'm-05' } });
    expect(de('#/caso/d3-15')).toEqual({ janela: 'correio', params: { caso: 'd3-15' } });
  });

  it('#/ não abre janela', () => {
    expect(de('#/')).toBeNull();
    expect(de('#/algo-que-nao-existe')).toBeNull();
    expect(HASH_DO_OS).toBe('#/os');
  });

  it('#/ depois de começar mostra a Sessão de hoje; no começo e em #/os não faz nada', () => {
    expect(acaoDaPonte('#/', false)).toEqual({ tipo: 'sessao' });
    expect(acaoDaPonte('', false)).toEqual({ tipo: 'sessao' });
    expect(acaoDaPonte('#/', true)).toBeNull();
    expect(acaoDaPonte('', true)).toBeNull();
    expect(acaoDaPonte('#/os', false)).toBeNull();
    expect(acaoDaPonte('#/os', true)).toBeNull();
    expect(acaoDaPonte('#/algo-que-nao-existe', false)).toBeNull();
    expect(acaoDaPonte('#/caso/d1-02', false)).toEqual({ tipo: 'janela', janela: 'correio', params: { caso: 'd1-02' } });
    expect(acaoDaPonte('#/caso/d1-02', true)).toEqual({ tipo: 'janela', janela: 'correio', params: { caso: 'd1-02' } });
    expect(acaoDaPonte('#/site', false)).toEqual({ tipo: 'site' });
  });

  it('Voltar do navegador entre duas entradas #/os mostra a Sessão de hoje', () => {
    expect(acaoDaPonte('#/os', false, 'popstate')).toEqual({ tipo: 'sessao' });
    expect(acaoDaPonte('#/os', false, 'hashchange')).toBeNull();
    expect(acaoDaPonte('#/os', false)).toBeNull();
  });

  it('popstate com hash de janela não age (o hashchange já atendeu)', () => {
    for (const h of ['#/caso/d1-02', '#/revisao', '#/perfil', '#/selecao/testes', '#/', '', '#/site', '#/algo-que-nao-existe']) {
      expect(acaoDaPonte(h, false, 'popstate')).toBeNull();
    }
  });

  it('link do início ("Voltar ao início", "← Sessão de hoje") é reconhecido; os outros não', () => {
    for (const h of ['#/', '#', '']) expect(ehLinkDoInicio(h)).toBe(true);
    for (const h of ['#/revisao', '#/caso/d1-01', '#/selecao/testes', '#/os', 'https://duckdb.org', '#/site']) expect(ehLinkDoInicio(h)).toBe(false);
  });

  it('APPS: títulos, mesa e encaixe padrão', () => {
    expect(Object.keys(APPS).sort()).toEqual([...TIPOS_JANELA].sort());
    expect(TIPOS_JANELA.map((t) => APPS[t].titulo)).toEqual([
      'Correio interno', 'Terminal SQL', 'Arquivos', 'Manual do Analista', 'Agenda', 'Intranet RH', 'Prédio Aurora',
      'Relatório do expediente', 'Meu crachá', 'Nivelamento', 'Conversa com a gerência', 'Portal de Dados', 'Pipeline',
      'Servidor de dados', 'Central de Modelos', 'Observatório', 'Caderno', 'Painéis',
    ]);
    expect(['portal', 'pipeline', 'servidor'].map((t) => APPS[t as keyof typeof APPS].icone)).toEqual(['🗄️', '🔀', '🖧']);
    expect(TIPOS_JANELA.filter((t) => !APPS[t].naMesa)).toEqual(['nivelamento', 'promocao']);
    for (const t of TIPOS_JANELA) { expect(APPS[t].encaixe).toBe('max'); expect(APPS[t].icone).not.toBe(''); }
  });
});

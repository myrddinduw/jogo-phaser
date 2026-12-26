import { describe, expect, it } from 'vitest';
import { parseRoute } from '../../src/app/router';
import { HASH_DO_OS, pedidoDaRota } from '../../src/os/ponteDeRotas';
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

  it('#/ não abre janela', () => {
    expect(de('#/')).toBeNull();
    expect(de('#/algo-que-nao-existe')).toBeNull();
    expect(HASH_DO_OS).toBe('#/os');
  });

  it('APPS: títulos, mesa e encaixe padrão', () => {
    expect(Object.keys(APPS).sort()).toEqual([...TIPOS_JANELA].sort());
    expect(TIPOS_JANELA.map((t) => APPS[t].titulo)).toEqual([
      'Correio interno', 'Terminal SQL', 'Arquivos', 'Manual do Analista', 'Agenda', 'Intranet RH', 'Prédio Aurora',
      'Relatório do expediente', 'Meu crachá', 'Nivelamento', 'Conversa com a gerência',
    ]);
    expect(TIPOS_JANELA.filter((t) => !APPS[t].naMesa)).toEqual(['nivelamento', 'promocao']);
    for (const t of TIPOS_JANELA) { expect(APPS[t].encaixe).toBe('max'); expect(APPS[t].icone).not.toBe(''); }
  });
});

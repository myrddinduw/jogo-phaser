import { describe, expect, it } from 'vitest';
import { ehRotaDeSelecao, parseRoute, rotaDoCaso, routeToHash, type Route } from '../src/app/router';

describe('router', () => {
  it('lê a rota de caso', () => {
    expect(parseRoute('#/caso/d1-03')).toEqual({ name: 'caso', id: 'd1-03' });
  });
  it('rota vazia ou desconhecida vai para o início', () => {
    expect(parseRoute('')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/xyz')).toEqual({ name: 'inicio' });
  });
  it('ida e volta preserva o hash', () => {
    for (const h of ['#/revisao', '#/perfil', '#/nivelamento', '#/caso/d1-01']) {
      expect(routeToHash(parseRoute(h))).toBe(h);
    }
  });
  it('revisão aberta num item: #/revisao/<item>', () => {
    expect(parseRoute('#/revisao/tec%3Asql-where')).toEqual({ name: 'revisao', item: 'tec:sql-where' });
    expect(routeToHash({ name: 'revisao', item: 'apt:matrizes' })).toBe('#/revisao/apt%3Amatrizes');
    expect(routeToHash(parseRoute('#/revisao/apt%3Amatrizes'))).toBe('#/revisao/apt%3Amatrizes');
    expect(parseRoute('#/revisao/a/b')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/revisao')).toEqual({ name: 'revisao' });
  });
  it('rota da Sala de Entrevista', () => {
    expect(parseRoute('#/selecao/entrevista')).toEqual({ name: 'selecao-entrevista' });
    expect(routeToHash({ name: 'selecao-entrevista' })).toBe('#/selecao/entrevista');
    expect(parseRoute('#/selecao/entrevista/x')).toEqual({ name: 'inicio' });
  });
});

import { authParamsIn, cleanAuthUrl, rememberRoute, takeRememberedRoute } from '../src/app/router';

class Mem {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

describe('router e login por link (PKCE)', () => {
  it('ignora a query ?code= do retorno do login', () => {
    expect(parseRoute('?code=abc#/caso/d1-03')).toEqual({ name: 'caso', id: 'd1-03' });
    expect(parseRoute('?code=abc&x=1#/revisao')).toEqual({ name: 'revisao' });
    expect(parseRoute('?code=abc')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/caso/d1-03?code=abc')).toEqual({ name: 'caso', id: 'd1-03' });
    expect(parseRoute('#/perfil?code=abc')).toEqual({ name: 'perfil' });
  });
  it('reconhece parâmetros de login na query', () => {
    expect(authParamsIn('?code=abc')).toBe(true);
    expect(authParamsIn('?error=access_denied&error_code=otp_expired&error_description=x')).toBe(true);
    expect(authParamsIn('?x=1')).toBe(false);
    expect(authParamsIn('')).toBe(false);
  });
  it('limpa a query de login e volta para a rota guardada', () => {
    expect(cleanAuthUrl('https://x.app/jogo/?code=abc', '#/caso/d1-03')).toBe('/jogo/#/caso/d1-03');
    expect(cleanAuthUrl('https://x.app/?code=abc&keep=1#/perfil', null)).toBe('/?keep=1#/perfil');
    expect(cleanAuthUrl('https://x.app/?error=a&error_code=b&error_description=c', null)).toBe('/');
  });
  it('guarda a rota antes do login e devolve uma vez só', () => {
    const sess = new Mem(), local = new Mem();
    rememberRoute('#/caso/d1-03', { session: sess, local }, new Date('2026-12-20T10:00:00Z'));
    expect(sess.getItem('detetive.retorno')).toBe('#/caso/d1-03');
    expect(takeRememberedRoute({ session: sess, local }, new Date('2026-12-20T10:10:00Z'))).toBe('#/caso/d1-03');
    expect(takeRememberedRoute({ session: sess, local }, new Date('2026-12-20T10:10:00Z'))).toBeNull();
  });
  it('link aberto em outra aba (sessionStorage vazio): usa a cópia local se for recente', () => {
    const local = new Mem();
    rememberRoute('#/revisao', { session: new Mem(), local }, new Date('2026-12-20T10:00:00Z'));
    expect(takeRememberedRoute({ session: new Mem(), local }, new Date('2026-12-20T10:30:00Z'))).toBe('#/revisao');
    rememberRoute('#/revisao/tec%3Asql-x', { session: new Mem(), local }, new Date('2026-12-20T10:00:00Z'));
    expect(takeRememberedRoute({ session: new Mem(), local }, new Date('2026-12-20T10:30:00Z'))).toBe('#/revisao/tec%3Asql-x');
    rememberRoute('#/revisao', { session: new Mem(), local }, new Date('2026-12-20T10:00:00Z'));
    expect(takeRememberedRoute({ session: new Mem(), local }, new Date('2026-12-20T12:00:00Z'))).toBeNull();
  });
  it('não guarda rota que não seja hash do jogo', () => {
    const sess = new Mem(), local = new Mem();
    rememberRoute('javascript:alert(1)', { session: sess, local }, new Date('2026-12-20T10:00:00Z'));
    expect(takeRememberedRoute({ session: sess, local }, new Date('2026-12-20T10:00:00Z'))).toBeNull();
  });
});

describe('rotas da Sala de Cases', () => {
  it('lista e um case', () => {
    expect(parseRoute('#/selecao/cases')).toEqual({ name: 'selecao-cases' });
    expect(parseRoute('#/selecao/case/telecom-churn')).toEqual({ name: 'selecao-case', id: 'telecom-churn' });
    expect(parseRoute('#/selecao/case')).toEqual({ name: 'inicio' });
  });
  it('ida e volta', () => {
    for (const h of ['#/selecao/cases', '#/selecao/case/bi-painel']) expect(routeToHash(parseRoute(h))).toBe(h);
  });
});

import { CATEGORIAS } from '../src/aptidao';
import { CATEGORIAS_ROTA } from '../src/app/router';

describe('rotas da Sala de Testes', () => {
  it('lê sala, simulados e treino por categoria', () => {
    expect(parseRoute('#/selecao/testes')).toEqual({ name: 'selecao-testes' });
    expect(parseRoute('#/selecao/simulado/10')).toEqual({ name: 'selecao-simulado', tipo: 10 });
    expect(parseRoute('#/selecao/simulado/20')).toEqual({ name: 'selecao-simulado', tipo: 20 });
    expect(parseRoute('#/selecao/treino/matrizes')).toEqual({ name: 'selecao-treino', categoria: 'matrizes' });
  });
  it('lê o simulado de entrevista técnica (ida e volta), sem colidir com a Sala de Entrevista', () => {
    expect(parseRoute('#/selecao/entrevista-tecnica')).toEqual({ name: 'selecao-entrevista-tecnica' });
    expect(routeToHash({ name: 'selecao-entrevista-tecnica' })).toBe('#/selecao/entrevista-tecnica');
    expect(parseRoute('#/selecao/entrevista')).toEqual({ name: 'selecao-entrevista' });
    expect(parseRoute('#/selecao/entrevista-tecnica/x')).toEqual({ name: 'inicio' });
  });
  it('recusa simulado de outro tamanho e categoria desconhecida', () => {
    expect(parseRoute('#/selecao/simulado/15')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/selecao/simulado')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/selecao/treino/xadrez')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/selecao/treino')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/selecao/testes/extra')).toEqual({ name: 'inicio' });
  });
  it('ida e volta preserva o hash', () => {
    for (const h of ['#/selecao/testes', '#/selecao/simulado/10', '#/selecao/simulado/20', '#/selecao/treino/logica']) {
      expect(routeToHash(parseRoute(h))).toBe(h);
    }
  });
  it('a lista de categorias do roteador é a mesma da Sala de Testes', () => {
    expect([...CATEGORIAS_ROTA]).toEqual(CATEGORIAS);
  });
});

describe('rota do Centro de Seleção', () => {
  it('lê #/selecao e volta ao mesmo hash', () => {
    expect(parseRoute('#/selecao')).toEqual({ name: 'selecao' });
    expect(parseRoute('#/selecao/')).toEqual({ name: 'selecao' });
    expect(routeToHash({ name: 'selecao' })).toBe('#/selecao');
    expect(routeToHash(parseRoute('#/selecao'))).toBe('#/selecao');
  });
  it('subrota desconhecida do Centro vai para o início', () => {
    expect(parseRoute('#/selecao/xyz')).toEqual({ name: 'inicio' });
  });
});

describe('rota do nivelamento por distrito', () => {
  it('#/nivelamento/2 vira { name: nivelamento, distrito: 2 } e volta igual', () => {
    expect(parseRoute('#/nivelamento/2')).toEqual({ name: 'nivelamento', distrito: 2 });
    expect(routeToHash({ name: 'nivelamento', distrito: 2 })).toBe('#/nivelamento/2');
    expect(routeToHash(parseRoute('#/nivelamento/2'))).toBe('#/nivelamento/2');
  });
  it('#/nivelamento sem número é o D1', () => {
    expect(parseRoute('#/nivelamento')).toEqual({ name: 'nivelamento' });
    expect(routeToHash({ name: 'nivelamento' })).toBe('#/nivelamento');
    expect(routeToHash({ name: 'nivelamento', distrito: 1 })).toBe('#/nivelamento');
    expect(parseRoute('#/nivelamento/1')).toEqual({ name: 'nivelamento', distrito: 1 });
  });
  it('número inválido ou extra vai para o início', () => {
    for (const h of ['#/nivelamento/0', '#/nivelamento/x', '#/nivelamento/2a', '#/nivelamento/-1', '#/nivelamento/2/x']) {
      expect(parseRoute(h), h).toEqual({ name: 'inicio' });
    }
  });
});

describe('rotas da Trilha de Seleção', () => {
  it('ehRotaDeSelecao: todas as rotas selecao* e nenhuma outra', () => {
    const selecao: Route[] = [
      { name: 'selecao' }, { name: 'selecao-entrevista' }, { name: 'selecao-cases' }, { name: 'selecao-case', id: 'telecom-churn' },
      { name: 'selecao-testes' }, { name: 'selecao-simulado', tipo: 10 }, { name: 'selecao-entrevista-tecnica' }, { name: 'selecao-treino', categoria: 'matrizes', sessao: true },
    ];
    const outras: Route[] = [{ name: 'inicio' }, { name: 'caso', id: 'd1-01' }, { name: 'revisao', item: 'apt:matrizes' }, { name: 'nivelamento', distrito: 2 }, { name: 'perfil' }];
    for (const r of selecao) expect(ehRotaDeSelecao(r), r.name).toBe(true);
    for (const r of outras) expect(ehRotaDeSelecao(r), r.name).toBe(false);
  });
});

describe('rota da Central de Modelos', () => {
  it('#/modelos ida e volta; fora da Trilha de Seleção', () => {
    expect(parseRoute('#/modelos')).toEqual({ name: 'modelos' });
    expect(routeToHash({ name: 'modelos' })).toBe('#/modelos');
    expect(parseRoute('#/modelos/x')).toEqual({ name: 'inicio' });
    expect(ehRotaDeSelecao({ name: 'modelos' })).toBe(false);
  });
});

describe('rotas das missões', () => {
  it('#/missoes e #/missao/m-02 ida e volta', () => {
    expect(parseRoute('#/missoes')).toEqual({ name: 'missoes' });
    expect(parseRoute('#/missao/m-02')).toEqual({ name: 'missao', id: 'm-02' });
    for (const h of ['#/missoes', '#/missao/m-02']) expect(routeToHash(parseRoute(h))).toBe(h);
    expect(parseRoute('#/missao')).toEqual({ name: 'inicio' });
    expect(parseRoute('#/missoes/x')).toEqual({ name: 'inicio' });
    expect(ehRotaDeSelecao({ name: 'missoes' })).toBe(false);
  });
  it('rotaDoCaso: missão vai para #/missao, caso para #/caso', () => {
    expect(rotaDoCaso({ id: 'm-03', missao: { remetente: 'Governança de Dados', ambiente: 'producao', chamado: 'CH-1001' } })).toEqual({ name: 'missao', id: 'm-03' });
    expect(rotaDoCaso({ id: 'd1-01' })).toEqual({ name: 'caso', id: 'd1-01' });
  });
});

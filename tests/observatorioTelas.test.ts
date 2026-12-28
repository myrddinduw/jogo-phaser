import { describe, expect, it } from 'vitest';
import { parseRoute, routeToHash } from '../src/app/router';
import { tituloDaTela } from '../src/app/tituloTela';
import { APPS, appsDaMesa } from '../src/os/apps';
import { pedidoDaRota } from '../src/os/ponteDeRotas';
import {
  EXPERIMENTOS, TAMANHOS_GRANDES_NUMEROS, categoriaDoPValor, descricaoDoHistograma, rodarFalsos, rodarGrandesNumeros,
  rodarLimiteCentral, rodarTesteAB, textosDoExperimento,
} from '../src/observatorio/experimentos';
import { PARES_AB } from '../src/observatorio/dadosAB';

const FLEXAO = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad)[ao]s?\b|\bpront[ao]s?\s+para\b|\bobrigad[ao]s?\b/i;

function conferirTexto(t: string) {
  expect(t, t).not.toMatch(/\d\.\d{1,2}(?!\d)/); // vírgula decimal (o ponto só separa milhares: 1.000)
  expect(t, t).not.toMatch(FLEXAO);
  expect(t, t).not.toMatch(/\bNaN\b|undefined|Infinity/);
}

describe('Observatório: rota, janela e mesa', () => {
  it('#/observatorio vai e volta', () => {
    expect(parseRoute('#/observatorio')).toEqual({ name: 'observatorio' });
    expect(routeToHash({ name: 'observatorio' })).toBe('#/observatorio');
    expect(tituloDaTela({ name: 'observatorio' })).toBe('Observatório');
  });
  it('no AuroraOS o link abre a janela do Observatório, que fica na mesa desde o começo', () => {
    expect(pedidoDaRota({ name: 'observatorio' })).toEqual({ janela: 'observatorio', params: {} });
    expect(APPS.observatorio.naMesa).toBe(true);
    expect(APPS.observatorio.soComMissoes).toBeUndefined();
    expect(appsDaMesa(false)).toContain('observatorio');
  });
});

describe('Observatório: experimentos guiados', () => {
  it('são 4, na ordem, cada um com previsão de 3 ou mais opções distintas', () => {
    expect(EXPERIMENTOS.map((e) => e.id)).toEqual(['falsos-positivos', 'grandes-numeros', 'limite-central', 'teste-ab']);
    for (const e of EXPERIMENTOS) {
      expect(e.opcoes.length, e.id).toBeGreaterThanOrEqual(3);
      expect(new Set(e.opcoes.map((o) => o.id)).size).toBe(e.opcoes.length);
      expect(new Set(e.opcoes.map((o) => o.texto)).size).toBe(e.opcoes.length);
    }
  });

  it('1: mil campanhas sem efeito dão perto de 5% de "vencedoras", e a previsão certa é essa', () => {
    const r = rodarFalsos(1, 500);
    expect(r.total).toBe(1000);
    expect(r.fracao).toBeGreaterThan(0.03);
    expect(r.fracao).toBeLessThan(0.07);
    expect(r.certa).toBe('cinco');
    expect(r.histograma.contagens.reduce((s, x) => s + x, 0)).toBe(1000);
    expect(rodarFalsos(1, 500)).toEqual(r);
    expect(rodarFalsos(2, 500).positivos).not.toBe(undefined);
  });

  it('2: três tamanhos, a faixa encolhe perto de √10 a cada passo', () => {
    expect(TAMANHOS_GRANDES_NUMEROS).toEqual([20, 200, 2000]);
    const r = rodarGrandesNumeros(1);
    expect(r.amostras.map((a) => a.n)).toEqual([20, 200, 2000]);
    const [a, b, c] = r.amostras.map((x) => x.faixa[1] - x.faixa[0]);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);
    expect(b / c).toBeGreaterThan(2.6);
    expect(b / c).toBeLessThan(3.8);
    expect(r.certa).toBe('raiz');
  });

  it('3: as médias de 30 compras ficam bem mais simétricas que as compras', () => {
    const r = rodarLimiteCentral(1, 30);
    expect(r.assimetriaMedias).toBeLessThan(r.assimetriaPopulacao / 2);
    expect(r.certa).toBe('sino');
    expect(rodarLimiteCentral(1, 1).assimetriaMedias).toBeGreaterThan(r.assimetriaMedias);
  });

  it('4: o teste A/B traz os dois p-valores e a previsão certa sai da permutação', () => {
    for (const par of PARES_AB) {
      const r = rodarTesteAB(1, par.id);
      expect(r.par.id).toBe(par.id);
      expect(r.permutacao.diferencas).toHaveLength(1000);
      expect(r.certa).toBe(categoriaDoPValor(r.permutacao.pValor));
    }
    expect(categoriaDoPValor(0.005)).toBe('raro');
    expect(categoriaDoPValor(0.05)).toBe('as-vezes');
    expect(categoriaDoPValor(0.2)).toBe('comum');
  });

  it('textos de pergunta, opções, resultado e explicação: "você", vírgula decimal, sem flexão', () => {
    const todos: string[] = [];
    for (const e of EXPERIMENTOS) todos.push(e.titulo, e.pergunta, e.resumo, ...e.opcoes.map((o) => o.texto));
    for (const prev of ['nenhuma', 'cinco']) todos.push(...textosDoExperimento('falsos-positivos', rodarFalsos(3, 2000), prev));
    todos.push(...textosDoExperimento('grandes-numeros', rodarGrandesNumeros(3), 'raiz'));
    todos.push(...textosDoExperimento('limite-central', rodarLimiteCentral(3, 30), 'cauda'));
    for (const par of PARES_AB) todos.push(...textosDoExperimento('teste-ab', rodarTesteAB(3, par.id), 'raro'));
    for (const t of todos) conferirTexto(t);
    expect(todos.join(' ')).toMatch(/você/i);
    expect(todos.join(' ')).toContain('p < 0,05');
  });

  it('a descrição do histograma traz cada faixa com a contagem, em vírgula decimal', () => {
    const d = descricaoDoHistograma({ limites: [0, 0.05, 0.1], contagens: [52, 48] }, (x) => x.toFixed(2).replace('.', ','));
    expect(d).toBe('de 0,00 a 0,05: 52; de 0,05 a 0,10: 48.');
  });
});

import { describe, expect, it } from 'vitest';
import {
  CHAVE_PAINEIS_FEITOS, GRAFICOS, IDS_DOS_PEDIDOS, ORDENACOES, PEDIDOS, REGRAS, controlesQueCabem, corteDoEixo, criticar, descricaoDoPainel,
  escolhaInicial, fmtValor, lerPedidosFeitos, marcarPedidoFeito, pedidoPorId, serieDe, serieOrdenada, textosDosPaineis,
  type Escolha, type IdRegra, type Pedido, type Serie,
} from '../src/paineis/paineis';
import { SERIES } from '../src/paineis/dadosPaineis';

/** Pedido de mentira para testar cada regra sozinha, com uma série escrita à mão. */
const P: Pedido = {
  id: 'teste', numero: 0, area: 'Teste', titulo: 'Pedido de teste', pergunta: 'Quanto cada canal movimentou?',
  medidas: [
    { id: 'soma', rotulo: 'Soma do valor', tipo: 'soma', unidade: 'reais' },
    { id: 'conta', rotulo: 'Contagem de compras', tipo: 'contagem', unidade: 'qtd' },
    { id: 'media', rotulo: 'Média do valor', tipo: 'media', unidade: 'reais' },
    { id: 'taxa', rotulo: 'Taxa de aceite', tipo: 'taxa', unidade: 'pct' },
    { id: 'st', rotulo: 'Soma das taxas', tipo: 'soma-taxas', unidade: 'pct' },
    { id: 'mt', rotulo: 'Média das taxas', tipo: 'media-taxas', unidade: 'pct' },
    { id: 'par', rotulo: 'Renda e limite', tipo: 'par', unidade: 'reais', eixos: { x: 'Renda', y: 'Limite' } },
  ],
  dimensoes: [
    { id: 'canal', rotulo: 'Canal', natureza: 'categoria' },
    { id: 'mes', rotulo: 'Mês', natureza: 'tempo' },
    { id: 'suja', rotulo: 'Canal como está no cadastro', natureza: 'categoria', suja: true },
    { id: 'cartao', rotulo: 'Cada cartão', natureza: 'individuo' },
    { id: 'nenhuma', rotulo: 'Nenhuma (total)', natureza: 'nenhuma' },
  ],
  graficos: [...GRAFICOS, 'dois-eixos'],
  respondem: { medidas: ['soma'], dimensoes: ['canal'] },
  recomendado: { medida: 'soma', dimensao: 'canal', grafico: 'barras', ordenacao: 'valor-desc', eixoZero: true, mostrarContagem: false },
  porQueGrafico: 'Barras comparam categorias.',
  explicacao: ['Barras ordenadas do maior para o menor.'],
  armadilha: { escolha: { medida: 'soma', dimensao: 'canal', grafico: 'barras', ordenacao: 'valor-desc', eixoZero: false, mostrarContagem: false }, regra: 'eixo-cortado' },
};
const S4: Serie = { tipo: 'valores', rotulos: ['app', 'agencia', 'email', 'sms'], valores: [100, 110, 120, 130], contagens: [50, 50, 50, 50] };
const ESC: Escolha = P.recomendado;
const com = (e: Partial<Escolha>): Escolha => ({ ...ESC, ...e });
const regra = (id: IdRegra, e: Partial<Escolha>, s: Serie = S4) => REGRAS[id]({ pedido: P, escolha: com(e), serie: s });
const valores = (n: number): Serie => ({ tipo: 'valores', rotulos: Array.from({ length: n }, (_, i) => `c${i + 1}`), valores: Array.from({ length: n }, (_, i) => i + 1), contagens: Array.from({ length: n }, () => 40) });

describe('Painéis: eixo e formatação', () => {
  it('o corte do eixo fica abaixo do menor valor, com dois algarismos significativos', () => {
    expect(corteDoEixo([100, 110, 120, 130])).toBe(97);
    expect(corteDoEixo([0.074, 0.092, 0.103, 0.119])).toBeCloseTo(0.069, 10);
    expect(corteDoEixo([5, 50])).toBe(0.5); // 5 − 4,5 = 0,5
  });
  it('sem espaço para cortar (valor zero ou negativo), o eixo fica no zero', () => {
    expect(corteDoEixo([0, 10])).toBe(0);
    expect(corteDoEixo([-3, 10])).toBe(0);
    expect(corteDoEixo([])).toBe(0);
  });
  it('formata com vírgula decimal e ponto de milhar', () => {
    expect(fmtValor('reais', 1084933.4)).toBe('R$ 1.084.933');
    expect(fmtValor('reais', 37143.43)).toBe('R$ 37.143');
    expect(fmtValor('pct', 0.0969)).toBe('9,7%');
    expect(fmtValor('qtd', 1203)).toBe('1.203');
  });
});

describe('Painéis: regras de crítica, uma a uma', () => {
  it('eixo cortado em barras: diz quanto a diferença parece e quanto ela é', () => {
    const c = regra('eixo-cortado', { eixoZero: false })!;
    expect(c.nivel).toBe('grave');
    // corte em 97: (130 − 97)/(100 − 97) = 11; nos números, 130/100 = 1,3.
    expect(c.texto).toContain('R$ 97');
    expect(c.texto).toContain('11 vezes');
    expect(c.texto).toContain('1,3');
    expect(regra('eixo-cortado', { eixoZero: true })).toBeNull();
    expect(regra('eixo-cortado', { eixoZero: false, grafico: 'linhas' })).toBeNull();
    expect(regra('eixo-cortado', { eixoZero: false }, { ...S4, valores: [0, 10, 20, 30] })).toBeNull();
  });
  it('pizza com muitas fatias', () => {
    const c = regra('pizza-muitas-fatias', { grafico: 'pizza' }, valores(12))!;
    expect(c.nivel).toBe('grave');
    expect(c.texto).toContain('12 fatias');
    expect(regra('pizza-muitas-fatias', { grafico: 'pizza' }, valores(6))).toBeNull();
    expect(regra('pizza-muitas-fatias', { grafico: 'barras' }, valores(12))).toBeNull();
  });
  it('pizza de média ou taxa: as fatias não somam um todo', () => {
    expect(regra('pizza-sem-todo', { grafico: 'pizza', medida: 'media' })!.nivel).toBe('grave');
    expect(regra('pizza-sem-todo', { grafico: 'pizza', medida: 'taxa' })!.nivel).toBe('grave');
    expect(regra('pizza-sem-todo', { grafico: 'pizza', medida: 'soma' })).toBeNull();
  });
  it('média ou taxa sem a contagem ao lado: grave quando um grupo tem menos de 30', () => {
    expect(regra('media-sem-contagem', { medida: 'media' })!.nivel).toBe('aviso');
    const pequeno = { ...S4, contagens: [200, 180, 14, 60] };
    const c = regra('media-sem-contagem', { medida: 'media' }, pequeno)!;
    expect(c.nivel).toBe('grave');
    expect(c.texto).toContain('14');
    expect(c.texto).toContain('email');
    expect(regra('media-sem-contagem', { medida: 'media', mostrarContagem: true })).toBeNull();
    expect(regra('media-sem-contagem', { medida: 'soma' })).toBeNull();
    expect(regra('media-sem-contagem', { medida: 'taxa' })!.texto).toContain('taxa');
  });
  it('linha ligando categorias sem ordem', () => {
    expect(regra('linha-sem-ordem', { grafico: 'linhas' })!.nivel).toBe('grave');
    expect(regra('linha-sem-ordem', { grafico: 'linhas', dimensao: 'cartao' })!.nivel).toBe('grave');
    expect(regra('linha-sem-ordem', { grafico: 'linhas', dimensao: 'mes', ordenacao: 'natural' })).toBeNull();
    expect(regra('linha-sem-ordem', { grafico: 'barras' })).toBeNull();
  });
  it('tempo fora da ordem do calendário', () => {
    expect(regra('tempo-fora-de-ordem', { dimensao: 'mes', grafico: 'linhas', ordenacao: 'valor-desc' })!.nivel).toBe('grave');
    expect(regra('tempo-fora-de-ordem', { dimensao: 'mes', grafico: 'barras', ordenacao: 'valor-asc' })!.nivel).toBe('aviso');
    expect(regra('tempo-fora-de-ordem', { dimensao: 'mes', grafico: 'linhas', ordenacao: 'natural' })).toBeNull();
    expect(regra('tempo-fora-de-ordem', { dimensao: 'canal', grafico: 'barras', ordenacao: 'valor-desc' })).toBeNull();
  });
  it('soma de taxas é grave; média simples das taxas é aviso', () => {
    expect(regra('soma-de-taxas', { medida: 'st' })!.nivel).toBe('grave');
    expect(regra('soma-de-taxas', { medida: 'taxa' })).toBeNull();
    expect(regra('media-de-taxas', { medida: 'mt' })!.nivel).toBe('aviso');
    expect(regra('media-de-taxas', { medida: 'taxa' })).toBeNull();
  });
  it('dois eixos', () => {
    expect(regra('dois-eixos', { grafico: 'dois-eixos', medida: 'par' })!.nivel).toBe('grave');
    expect(regra('dois-eixos', { grafico: 'dispersao', medida: 'par' })).toBeNull();
  });
  it('dispersão precisa de duas medidas; duas medidas pedem dispersão, tabela ou dois eixos', () => {
    expect(regra('dispersao-sem-par', { grafico: 'dispersao', medida: 'soma' })!.nivel).toBe('grave');
    expect(regra('dispersao-sem-par', { grafico: 'dispersao', medida: 'par' })).toBeNull();
    expect(regra('par-sem-dispersao', { grafico: 'barras', medida: 'par' })!.nivel).toBe('grave');
    expect(regra('par-sem-dispersao', { grafico: 'tabela', medida: 'par' })).toBeNull();
    expect(regra('par-sem-dispersao', { grafico: 'dois-eixos', medida: 'par' })).toBeNull();
  });
  it('rótulos sujos dividem a mesma categoria', () => {
    expect(regra('rotulos-sujos', { dimensao: 'suja' })!.nivel).toBe('grave');
    expect(regra('rotulos-sujos', { dimensao: 'canal' })).toBeNull();
  });
  it('medida e dimensão fora da pergunta', () => {
    const m = regra('medida-fora', { medida: 'conta' })!;
    expect(m.nivel).toBe('grave');
    expect(m.texto).toContain('Soma do valor');
    expect(m.texto).toContain('Contagem de compras');
    expect(regra('medida-fora', { medida: 'soma' })).toBeNull();
    expect(regra('dimensao-fora', { dimensao: 'mes' })!.nivel).toBe('grave');
    expect(regra('dimensao-fora', { dimensao: 'canal' })).toBeNull();
  });
  it('cartão com dimensão, gráfico de um valor só e itens demais', () => {
    expect(regra('cartao-com-dimensao', { grafico: 'cartao' })!.nivel).toBe('aviso');
    expect(regra('cartao-com-dimensao', { grafico: 'cartao', dimensao: 'nenhuma' })).toBeNull();
    const um: Serie = { tipo: 'valores', rotulos: ['Total'], valores: [10], contagens: [5] };
    expect(regra('grafico-de-um-valor', { grafico: 'barras', dimensao: 'nenhuma' }, um)!.nivel).toBe('aviso');
    expect(regra('grafico-de-um-valor', { grafico: 'cartao', dimensao: 'nenhuma' }, um)).toBeNull();
    expect(regra('itens-demais', { grafico: 'barras' }, valores(40))!.nivel).toBe('grave');
    expect(regra('itens-demais', { grafico: 'tabela' }, valores(40))!.nivel).toBe('aviso');
    expect(regra('itens-demais', { grafico: 'dispersao', medida: 'par' }, valores(40))).toBeNull();
    expect(regra('itens-demais', { grafico: 'barras' }, valores(12))).toBeNull();
  });
  it('dica: barras de categoria ficam melhores ordenadas pelo valor', () => {
    expect(regra('ordenar-pelo-valor', { ordenacao: 'natural' })!.nivel).toBe('dica');
    expect(regra('ordenar-pelo-valor', { ordenacao: 'valor-desc' })).toBeNull();
    expect(regra('ordenar-pelo-valor', { ordenacao: 'natural' }, valores(3))).toBeNull();
  });
  it('dica: outro gráfico que funciona, mas não é o melhor para a pergunta', () => {
    const c = regra('grafico-alternativo', { grafico: 'tabela' })!;
    expect(c.nivel).toBe('dica');
    expect(c.texto).toContain('Barras comparam categorias.');
    expect(regra('grafico-alternativo', { grafico: 'barras' })).toBeNull();
  });
});

describe('Painéis: veredito', () => {
  it('a escolha recomendada do pedido de teste fica sem grave nem aviso', () => {
    const c = criticar(P, P.recomendado, S4);
    expect(c.veredito).toBe('bom');
    expect(c.comentarios.filter((x) => x.nivel !== 'dica')).toEqual([]);
  });
  it('grave vence aviso, aviso vence dica', () => {
    expect(criticar(P, com({ eixoZero: false }), S4).veredito).toBe('refazer');
    expect(criticar(P, com({ grafico: 'cartao' }), S4).veredito).toBe('ressalvas');
    expect(criticar(P, com({ ordenacao: 'natural' }), S4).veredito).toBe('bom');
  });
  it('comentários vêm do mais grave para a dica', () => {
    const c = criticar(P, com({ grafico: 'pizza', medida: 'media' }), valores(12));
    const ordem = c.comentarios.map((x) => ['grave', 'aviso', 'dica'].indexOf(x.nivel));
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
  });
});

describe('Painéis: os pedidos do Banco Aurora', () => {
  it('são de 6 a 8, com ids únicos e numerados em ordem', () => {
    expect(PEDIDOS.length).toBeGreaterThanOrEqual(6);
    expect(PEDIDOS.length).toBeLessThanOrEqual(8);
    expect(new Set(PEDIDOS.map((p) => p.id)).size).toBe(PEDIDOS.length);
    expect(PEDIDOS.map((p) => p.numero)).toEqual(PEDIDOS.map((_, i) => i + 1));
    expect(pedidoPorId(PEDIDOS[0].id)).toBe(PEDIDOS[0]);
    expect(pedidoPorId('nao-existe')).toBeUndefined();
  });
  it('cada pedido tem série para toda combinação de medida e dimensão', () => {
    for (const p of PEDIDOS) for (const m of p.medidas) for (const d of p.dimensoes) {
      const s = SERIES[p.id]?.[`${m.id}|${d.id}`];
      expect(s, `${p.id} ${m.id}|${d.id}`).toBeDefined();
      expect(s.rotulos.length).toBeGreaterThan(0);
      if (s.tipo === 'valores') expect(s.valores.length).toBe(s.rotulos.length);
      else expect(s.xs.length).toBe(s.ys.length);
    }
  });
  it('a escolha recomendada de cada pedido: sem grave nem aviso', () => {
    for (const p of PEDIDOS) {
      const c = criticar(p, p.recomendado);
      expect(c.comentarios.filter((x) => x.nivel !== 'dica'), p.id).toEqual([]);
      expect(c.veredito, p.id).toBe('bom');
      expect(p.respondem.medidas).toContain(p.recomendado.medida);
      expect(p.respondem.dimensoes).toContain(p.recomendado.dimensao);
      expect(p.graficos).toContain(p.recomendado.grafico);
    }
  });
  it('a escolha recomendada de cada pedido (as respostas, uma a uma)', () => {
    const r = Object.fromEntries(PEDIDOS.map((p) => [p.id, [p.recomendado.medida, p.recomendado.dimensao, p.recomendado.grafico]]));
    expect(r).toEqual({
      segmentos: ['contagem', 'segmento', 'barras'],
      mensal: ['soma-valor', 'mes', 'linhas'],
      'canais-taxa': ['taxa', 'canal', 'barras'],
      'taxa-geral': ['taxa', 'nenhuma', 'cartao'],
      saldo: ['media-saldo', 'status', 'barras'],
      'renda-limite': ['par', 'cartao', 'dispersao'],
      'custo-aceites': ['par', 'campanha', 'dispersao'],
      categorias: ['soma-valor', 'categoria', 'barras'],
    });
  });
  it('cada armadilha (exemplo negativo) dispara a regra que ela ensina e pede para refazer', () => {
    for (const p of PEDIDOS) {
      const c = criticar(p, p.armadilha.escolha);
      expect(c.veredito, p.id).toBe('refazer');
      expect(c.comentarios.map((x) => x.regra), p.id).toContain(p.armadilha.regra);
    }
  });
  it('as armadilhas cobrem os seis exemplos negativos pedidos', () => {
    const regras = new Set(PEDIDOS.map((p) => p.armadilha.regra));
    for (const r of ['eixo-cortado', 'pizza-muitas-fatias', 'media-sem-contagem', 'linha-sem-ordem', 'soma-de-taxas', 'dois-eixos'] as const) {
      expect(regras.has(r), r).toBe(true);
    }
  });
  it('números da crítica nos dados reais (semente 1)', () => {
    const canais = pedidoPorId('canais-taxa')!;
    const eixo = criticar(canais, canais.armadilha.escolha).comentarios.find((c) => c.regra === 'eixo-cortado')!;
    expect(eixo.texto).toMatch(/começa em 6,9%/);
    const geral = pedidoPorId('taxa-geral')!;
    expect(fmtValor('pct', serieDe(geral, geral.recomendado).tipo === 'valores' ? (serieDe(geral, geral.recomendado) as { valores: number[] }).valores[0] : 0)).toBe('9,7%');
    const soma = serieDe(geral, geral.armadilha.escolha) as { valores: number[] };
    expect(fmtValor('pct', soma.valores[0])).toBe('118,6%');
    const saldo = pedidoPorId('saldo')!;
    const media = criticar(saldo, saldo.armadilha.escolha).comentarios.find((c) => c.regra === 'media-sem-contagem')!;
    expect(media.nivel).toBe('grave');
    const mensal = pedidoPorId('mensal')!;
    expect(criticar(mensal, mensal.armadilha.escolha).comentarios.find((c) => c.regra === 'pizza-muitas-fatias')!.texto).toContain('12 fatias');
  });
  it('a escolha inicial não é a recomendada nem a armadilha (você monta do zero)', () => {
    for (const p of PEDIDOS) {
      const e = escolhaInicial(p);
      expect(e, p.id).not.toEqual(p.recomendado);
      expect(e, p.id).not.toEqual(p.armadilha.escolha);
      expect(p.medidas.map((m) => m.id)).toContain(e.medida);
    }
  });
});

describe('Painéis: controles que cabem', () => {
  it('ordenação só com dimensão de mais de um item; eixo no zero só em barras, linhas e dois eixos; contagem só em média e taxa', () => {
    expect(controlesQueCabem(P, com({ grafico: 'barras' }))).toEqual({ ordenacao: true, eixoZero: true, contagem: false });
    expect(controlesQueCabem(P, com({ grafico: 'pizza', medida: 'media' }))).toEqual({ ordenacao: true, eixoZero: false, contagem: true });
    expect(controlesQueCabem(P, com({ grafico: 'cartao', dimensao: 'nenhuma', medida: 'taxa' }))).toEqual({ ordenacao: false, eixoZero: false, contagem: true });
    expect(controlesQueCabem(P, com({ grafico: 'dispersao', medida: 'par' }))).toEqual({ ordenacao: false, eixoZero: false, contagem: false });
    expect(controlesQueCabem(P, com({ grafico: 'dois-eixos', medida: 'par' }))).toEqual({ ordenacao: true, eixoZero: true, contagem: false });
  });
  it('a ordenação ordena valores e mantém os rótulos e as contagens juntos', () => {
    const s: Serie = { tipo: 'valores', rotulos: ['a', 'b', 'c'], valores: [2, 3, 1], contagens: [20, 30, 10] };
    expect(serieOrdenada(s, 'valor-desc')).toEqual({ tipo: 'valores', rotulos: ['b', 'a', 'c'], valores: [3, 2, 1], contagens: [30, 20, 10] });
    expect(serieOrdenada(s, 'valor-asc').rotulos).toEqual(['c', 'a', 'b']);
    expect(serieOrdenada(s, 'natural')).toEqual(s);
    expect(ORDENACOES.map((o) => o.id)).toEqual(['natural', 'valor-desc', 'valor-asc']);
  });
});

describe('Painéis: determinismo e acessibilidade', () => {
  it('a mesma escolha dá sempre a mesma crítica e a mesma descrição', () => {
    for (const p of PEDIDOS) {
      for (const e of [p.recomendado, p.armadilha.escolha, escolhaInicial(p)]) {
        expect(criticar(p, e)).toEqual(criticar(p, { ...e }));
        expect(descricaoDoPainel(p, e)).toBe(descricaoDoPainel(p, { ...e }));
      }
    }
  });
  it('a descrição do gráfico traz os números', () => {
    const p = pedidoPorId('segmentos')!;
    const d = descricaoDoPainel(p, p.recomendado);
    expect(d).toContain('varejo: 188');
    expect(d).toContain('alta_renda: 86');
    expect(d).toContain('private: 20');
  });
});

describe('Painéis: textos', () => {
  const textos = textosDosPaineis();
  it('vírgula decimal, sem flexão de gênero, sem norma e sem NaN', () => {
    const FLEXAO = /\bvocê\s+(?:\w+\s+)?(?:está|esteja|estiver|fica|ficou|é|foi)\s+(?:\w+\s+)?(?:conectad|pront|cert|preparad|atent|obrigad|cansad|sozinh|convidad|aprovad)[ao]s?\b|\bpront[ao]s?\s+para\b|\bobrigad[ao]s?\b/i;
    expect(textos.length).toBeGreaterThan(100);
    for (const t of textos) {
      expect(t, t).not.toMatch(/\d\.\d{1,2}(?!\d)/);
      expect(t, t).not.toMatch(FLEXAO);
      expect(t, t).not.toMatch(/\bNaN\b|undefined|Infinity/);
      expect(t, t).not.toMatch(/\b(art\.|artigo|resolu[çc][ãa]o|circular|lei n|basileia)/i);
    }
  });
});

describe('Painéis: pedidos feitos (contador só no aparelho)', () => {
  const kv = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  it('guarda os ids dos pedidos entregues, sem repetir e na ordem dos pedidos', () => {
    const s = kv();
    expect(lerPedidosFeitos(s)).toEqual([]);
    marcarPedidoFeito(s, 'mensal');
    marcarPedidoFeito(s, 'segmentos');
    expect(marcarPedidoFeito(s, 'mensal')).toEqual(['segmentos', 'mensal']);
    expect(JSON.parse(s.getItem(CHAVE_PAINEIS_FEITOS)!)).toEqual(['segmentos', 'mensal']);
  });
  it('ignora lixo e id desconhecido; sem armazenamento, segue sem guardar', () => {
    const s = kv();
    s.setItem(CHAVE_PAINEIS_FEITOS, '{quebrado');
    expect(lerPedidosFeitos(s)).toEqual([]);
    s.setItem(CHAVE_PAINEIS_FEITOS, JSON.stringify(['xyz', 'mensal']));
    expect(lerPedidosFeitos(s)).toEqual(['mensal']);
    expect(lerPedidosFeitos(undefined)).toEqual([]);
    expect(marcarPedidoFeito(undefined, 'mensal')).toEqual(['mensal']);
  });
  it('a chave é detetive.paineis.feitos e a lista leve de ids é a dos pedidos', () => {
    expect(CHAVE_PAINEIS_FEITOS).toBe('detetive.paineis.feitos');
    expect([...IDS_DOS_PEDIDOS]).toEqual(PEDIDOS.map((p) => p.id));
  });
});

describe('Painéis: números das explicações conferidos nas séries (semente 1)', () => {
  const v = (p: string, k: string) => { const s = SERIES[p][k]; if (s.tipo !== 'valores') throw new Error(k); return s; };
  const pr = (p: string, k: string) => { const s = SERIES[p][k]; if (s.tipo !== 'pares') throw new Error(k); return s; };
  const em = (s: { rotulos: string[] }, r: string) => { const i = s.rotulos.indexOf(r); expect(i, r).toBeGreaterThanOrEqual(0); return i; };
  const texto = (id: string) => pedidoPorId(id)!.explicacao.join(' ');
  it('segmentos: varejo é o maior', () => {
    const s = v('segmentos', 'contagem|segmento');
    expect(s.valores[em(s, 'varejo')]).toBe(Math.max(...s.valores));
    expect(texto('segmentos')).toContain('6 clientes duplicados');
    expect(300 - s.valores.reduce((a, b) => a + b, 0)).toBe(6);
  });
  it('mensal: entre perto de R$ 1,0 milhão e R$ 1,4 milhão por mês', () => {
    const s = v('mensal', 'soma-valor|mes');
    expect(Math.min(...s.valores) / 1e6).toBeCloseTo(1.0, 1);
    expect(Math.max(...s.valores) / 1e6).toBeCloseTo(1.4, 1);
  });
  it('canais: sms 11,9%, email 7,4%, 1,6 vez, e o eixo cortado mostra quase 10 vezes', () => {
    const s = v('canais-taxa', 'taxa|canal');
    expect(fmtValor('pct', s.valores[em(s, 'sms')])).toBe('11,9%');
    expect(fmtValor('pct', s.valores[em(s, 'email')])).toBe('7,4%');
    expect(texto('canais-taxa')).toContain('1,6 vez');
    expect(texto('canais-taxa')).toContain('quase 10 vezes');
    const p = pedidoPorId('canais-taxa')!;
    const c = criticar(p, p.armadilha.escolha).comentarios.find((x) => x.regra === 'eixo-cortado')!.texto;
    expect(c).toContain('fica 9,6 vezes');
    expect(c).toContain('vale 1,6 vez');
  });
  it('taxa geral: 116 aceites em 1.197 ofertas, 9,7%; média simples 14,8%; Consórcio Auto com 6 em 12', () => {
    const t = v('taxa-geral', 'taxa|nenhuma');
    expect(Math.round(t.valores[0] * t.contagens[0])).toBe(116);
    expect(t.contagens[0]).toBe(1197);
    expect(fmtValor('pct', v('taxa-geral', 'media-taxas|nenhuma').valores[0])).toBe('14,8%');
    const c = v('taxa-geral', 'taxa|campanha'), i = em(c, 'Consórcio Auto');
    expect([Math.round(c.valores[i] * c.contagens[i]), c.contagens[i]]).toEqual([6, 12]);
    for (const n of ['116 aceites', '1.197 ofertas', '9,7%', '14,8%', '6 aceites em só 12']) expect(texto('taxa-geral')).toContain(n);
  });
  it('saldo: bloqueadas têm a maior média e são só 13', () => {
    const s = v('saldo', 'media-saldo|status'), i = em(s, 'bloqueada');
    expect(s.valores[i]).toBe(Math.max(...s.valores));
    expect(s.contagens[i]).toBe(13);
  });
  it('renda e limite: a nuvem não sobe (correlação perto de zero ou negativa)', () => {
    const s = pr('renda-limite', 'par|cartao');
    const n = s.xs.length, mx = s.xs.reduce((a, b) => a + b) / n, my = s.ys.reduce((a, b) => a + b) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (s.xs[i] - mx) * (s.ys[i] - my); sxx += (s.xs[i] - mx) ** 2; syy += (s.ys[i] - my) ** 2; }
    expect(sxy / Math.sqrt(sxx * syy)).toBeLessThan(0.1);
  });
  it('custo e aceites: a mais cara teve 12 aceites, a mais barata 20', () => {
    const s = pr('custo-aceites', 'par|campanha');
    const cara = s.xs.indexOf(Math.max(...s.xs)), barata = s.xs.indexOf(Math.min(...s.xs));
    expect([s.rotulos[cara], s.ys[cara]]).toEqual(['Cartão Aurora Mais', 12]);
    expect([s.rotulos[barata], s.ys[barata]]).toEqual(['Portabilidade de Salário', 20]);
  });
  it('categorias: eletrônicos e viagem são as duas maiores e passam da metade do gasto', () => {
    const s = serieOrdenada(v('categorias', 'soma-valor|categoria'), 'valor-desc');
    expect(s.rotulos.slice(0, 2)).toEqual(['eletronicos', 'viagem']);
    if (s.tipo !== 'valores') throw new Error('valores');
    expect((s.valores[0] + s.valores[1]) / s.valores.reduce((a, b) => a + b, 0)).toBeGreaterThan(0.5);
    expect(s.rotulos).toContain('(sem categoria)');
  });
});

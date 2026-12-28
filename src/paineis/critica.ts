/**
 * Crítica dos painéis: regras puras, uma por armadilha de visualização, cada uma testada sozinha em
 * tests/paineis.test.ts. As que vêm da documentação do Power BI (FONTE_POWER_BI, conferida) dizem isso no texto;
 * as outras (eixo no zero, contagem ao lado da média, soma de taxas, dois eixos, o limite de 6 fatias e de 30 itens)
 * são regras práticas e aparecem como tais.
 */
import { fmtNum } from '../aptidao/comum';
import { SERIES } from './dadosPaineis';
import { escolhaInicial, FONTE_POWER_BI, PEDIDOS, ROTULO_GRAFICO } from './pedidos';
import type {
  Comentario, Critica, Dimensao, Escolha, IdRegra, Medida, Nivel, Ordenacao, Pedido, Serie, TipoGrafico, Unidade,
} from './tipos';

export const ORDENACOES: readonly { id: Ordenacao; rotulo: string }[] = [
  { id: 'natural', rotulo: 'Ordem dos rótulos (calendário ou A–Z)' },
  { id: 'valor-desc', rotulo: 'Do maior para o menor' },
  { id: 'valor-asc', rotulo: 'Do menor para o maior' },
];

/** Acima disso, a pizza tem fatias demais (regra prática). */
export const MAX_FATIAS = 6;
/** Acima disso, barras, linhas, pizza e cartões ficam ilegíveis (regra prática). */
export const MAX_ITENS = 30;
/** Grupo com menos itens que isso deixa a média ou a taxa instável (regra prática). */
export const MIN_GRUPO = 30;

export function fmtValor(u: Unidade, x: number): string {
  if (u === 'pct') return `${fmtNum(x * 100, 1, true)}%`;
  if (u === 'reais') return `R$ ${fmtNum(x, 0)}`;
  return fmtNum(x, 0);
}
const vezes = (x: number) => fmtNum(x, 1);

/**
 * Onde um eixo "cortado" começaria: um pouco abaixo do menor valor (10% da amplitude), com dois algarismos
 * significativos, como fazem as ferramentas de BI no ajuste automático. Sem espaço para cortar, 0.
 */
export function corteDoEixo(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  const m = Math.min(...valores), M = Math.max(...valores);
  if (m <= 0) return 0;
  const alvo = m - 0.1 * (M - m);
  if (alvo <= 0) return 0;
  const f = 10 ** (Math.floor(Math.log10(alvo)) - 1);
  return Number((Math.floor(Number((alvo / f).toPrecision(12))) * f).toPrecision(12));
}

export function medidaDe(p: Pedido, id: string): Medida {
  const m = p.medidas.find((x) => x.id === id);
  if (!m) throw new Error(`medida ${id} não existe em ${p.id}`);
  return m;
}
export function dimensaoDe(p: Pedido, id: string): Dimensao {
  const d = p.dimensoes.find((x) => x.id === id);
  if (!d) throw new Error(`dimensão ${id} não existe em ${p.id}`);
  return d;
}

/** Ordena a série (os pares, pelo x), mantendo rótulos e contagens junto com os valores. */
export function serieOrdenada(s: Serie, o: Ordenacao): Serie {
  if (o === 'natural') return s;
  const chave = s.tipo === 'valores' ? s.valores : s.xs;
  const idx = chave.map((_, i) => i).sort((a, b) => (o === 'valor-desc' ? chave[b] - chave[a] : chave[a] - chave[b]) || a - b);
  const pega = <T>(xs: readonly T[]) => idx.map((i) => xs[i]);
  return s.tipo === 'valores'
    ? { tipo: 'valores', rotulos: pega(s.rotulos), valores: pega(s.valores), contagens: pega(s.contagens) }
    : { tipo: 'pares', rotulos: pega(s.rotulos), xs: pega(s.xs), ys: pega(s.ys) };
}

/** Quais controles extras cabem na escolha (a tela só mostra esses). */
export function controlesQueCabem(p: Pedido, e: Escolha): { ordenacao: boolean; eixoZero: boolean; contagem: boolean } {
  const m = medidaDe(p, e.medida), d = dimensaoDe(p, e.dimensao);
  return {
    ordenacao: e.grafico !== 'dispersao' && d.natureza !== 'nenhuma',
    eixoZero: e.grafico === 'barras' || e.grafico === 'linhas' || e.grafico === 'dois-eixos',
    contagem: (m.tipo === 'media' || m.tipo === 'taxa') && e.grafico !== 'dispersao',
  };
}

/** A série da escolha, já na ordem pedida (quando a ordenação cabe). */
export function serieDe(p: Pedido, e: Escolha): Serie {
  const s = SERIES[p.id]?.[`${e.medida}|${e.dimensao}`];
  if (!s) throw new Error(`sem série para ${p.id} ${e.medida}|${e.dimensao}`);
  return controlesQueCabem(p, e).ordenacao ? serieOrdenada(s, e.ordenacao) : s;
}

export interface Contexto { pedido: Pedido; escolha: Escolha; serie: Serie }
type Regra = (c: Contexto) => Comentario | null;

const nItens = (s: Serie) => s.rotulos.length;
const ctxMedida = (c: Contexto) => medidaDe(c.pedido, c.escolha.medida);
const ctxDim = (c: Contexto) => dimensaoDe(c.pedido, c.escolha.dimensao);
const comentario = (regra: IdRegra, nivel: Nivel, texto: string): Comentario => ({ regra, nivel, texto });
const PEDE_POR_TAXA = new Set(['soma-taxas', 'media-taxas']);
const NOME_DO_ITEM: Partial<Record<TipoGrafico, string>> = { barras: 'barras', linhas: 'pontos ligados', pizza: 'fatias', cartao: 'cartões', tabela: 'linhas na tabela' };

export const REGRAS: Record<IdRegra, Regra> = {
  'medida-fora': (c) => {
    const m = ctxMedida(c);
    if (c.pedido.respondem.medidas.includes(m.id) || PEDE_POR_TAXA.has(m.tipo)) return null;
    const certa = medidaDe(c.pedido, c.pedido.recomendado.medida);
    return comentario('medida-fora', 'grave', `A pergunta pede “${certa.rotulo}”; o painel mostra “${m.rotulo}”.${m.nota ? ` ${m.nota}` : ''}`);
  },
  'dimensao-fora': (c) => {
    const d = ctxDim(c);
    if (c.pedido.respondem.dimensoes.includes(d.id) || d.suja) return null;
    const certa = dimensaoDe(c.pedido, c.pedido.recomendado.dimensao);
    return comentario('dimensao-fora', 'grave', `A pergunta é por “${certa.rotulo}”; o painel quebra por “${d.rotulo}”.${d.nota ? ` ${d.nota}` : ''}`);
  },
  'soma-de-taxas': (c) => {
    if (ctxMedida(c).tipo !== 'soma-taxas') return null;
    const total = ctxDim(c).natureza === 'nenhuma' && c.serie.tipo === 'valores' ? c.serie.valores[0] : null;
    const aqui = total === null ? '' : ` Aqui a soma dá ${fmtValor('pct', total)}${total > 1 ? ', mais do que todas as ofertas juntas' : ''}.`;
    return comentario('soma-de-taxas', 'grave', `Somar as taxas de cada grupo não dá taxa nenhuma.${aqui} A taxa do conjunto é o total de aceites dividido pelo total de ofertas.`);
  },
  'media-de-taxas': (c) => {
    if (ctxMedida(c).tipo !== 'media-taxas') return null;
    const total = ctxDim(c).natureza === 'nenhuma' && c.serie.tipo === 'valores' ? ` (aqui, ${fmtValor('pct', c.serie.valores[0])})` : '';
    return comentario('media-de-taxas', 'aviso', `A média simples das taxas${total} dá o mesmo peso a um grupo pequeno e a um grande. A taxa do conjunto divide o total de aceites pelo total de ofertas.`);
  },
  'rotulos-sujos': (c) => {
    if (!ctxDim(c).suja) return null;
    return comentario('rotulos-sujos', 'grave', `O cadastro escreve o mesmo segmento de jeitos diferentes (${c.serie.rotulos.join(', ')}), e cada grafia vira um grupo à parte. Padronize os rótulos antes de contar.`);
  },
  'eixo-cortado': (c) => {
    if (c.escolha.grafico !== 'barras' || c.escolha.eixoZero || c.serie.tipo !== 'valores') return null;
    const corte = corteDoEixo(c.serie.valores);
    if (corte === 0) return null;
    const { rotulos, valores } = c.serie;
    const iMax = valores.indexOf(Math.max(...valores)), iMin = valores.indexOf(Math.min(...valores));
    const visual = (valores[iMax] - corte) / (valores[iMin] - corte), real = valores[iMax] / valores[iMin];
    const u = ctxMedida(c).unidade;
    return comentario('eixo-cortado', 'grave',
      `O eixo começa em ${fmtValor(u, corte)}: a barra de ${rotulos[iMax]} fica ${vezes(visual)} vezes a de ${rotulos[iMin]}, mas nos números ${rotulos[iMax]} vale ${vezes(real)} vez ${rotulos[iMin]}. Barra compara comprimento, então o eixo de barras começa no zero (regra prática).`);
  },
  'pizza-muitas-fatias': (c) => {
    if (c.escolha.grafico !== 'pizza' || nItens(c.serie) <= MAX_FATIAS) return null;
    return comentario('pizza-muitas-fatias', 'grave',
      `Pizza com ${nItens(c.serie)} fatias: ninguém compara tantos ângulos. A documentação do Power BI indica pizza para partes de um todo com poucas categorias; acima de ${MAX_FATIAS} fatias (regra prática), barras leem melhor.`);
  },
  'pizza-sem-todo': (c) => {
    const t = ctxMedida(c).tipo;
    if (c.escolha.grafico !== 'pizza' || t === 'soma' || t === 'contagem') return null;
    return comentario('pizza-sem-todo', 'grave', 'Fatias de pizza são partes de um todo, mas médias e taxas não se somam: o círculo inteiro não representa nada.');
  },
  'linha-sem-ordem': (c) => {
    const d = ctxDim(c);
    if (c.escolha.grafico !== 'linhas' || (d.natureza !== 'categoria' && d.natureza !== 'individuo')) return null;
    return comentario('linha-sem-ordem', 'grave',
      `A linha liga cada ponto ao vizinho como se houvesse um caminho entre eles, mas “${d.rotulo}” não tem ordem: as subidas e descidas só refletem a ordem em que os rótulos foram postos. Linhas são para o tempo (documentação do Power BI); para categorias, barras.`);
  },
  'tempo-fora-de-ordem': (c) => {
    if (ctxDim(c).natureza !== 'tempo' || c.escolha.ordenacao === 'natural' || c.escolha.grafico === 'dispersao' || c.escolha.grafico === 'cartao') return null;
    const linha = c.escolha.grafico === 'linhas';
    return comentario('tempo-fora-de-ordem', linha ? 'grave' : 'aviso',
      `Meses ordenados pelo valor saem da ordem do calendário e a tendência some${linha ? ': a linha passa a ligar meses que não são vizinhos' : ''}. Tempo fica na ordem do calendário.`);
  },
  'dois-eixos': (c) => {
    if (c.escolha.grafico !== 'dois-eixos') return null;
    return comentario('dois-eixos', 'grave',
      'Com dois eixos de escalas independentes, onde a linha cruza as colunas depende só de onde cada eixo começa e termina, não dos dados: mude uma escala e as duas medidas parecem andar juntas ou separadas. O Power BI aceita dois eixos Y no gráfico de combinação; como regra prática, para ver se duas medidas andam juntas, use a dispersão, uma no x e a outra no y.');
  },
  'dispersao-sem-par': (c) => {
    if (c.escolha.grafico !== 'dispersao' || ctxMedida(c).tipo === 'par') return null;
    return comentario('dispersao-sem-par', 'grave', 'A dispersão cruza dois valores numéricos por ponto (documentação do Power BI). Com uma medida só, não há relação para mostrar.');
  },
  'par-sem-dispersao': (c) => {
    const g = c.escolha.grafico;
    if (ctxMedida(c).tipo !== 'par' || g === 'dispersao' || g === 'tabela' || g === 'dois-eixos') return null;
    return comentario('par-sem-dispersao', 'grave', `${ROTULO_GRAFICO[g]} mostra uma medida só; com duas medidas de escalas diferentes, uma some. Para ver a relação entre duas medidas, dispersão.`);
  },
  'media-sem-contagem': (c) => {
    const t = ctxMedida(c).tipo;
    if ((t !== 'media' && t !== 'taxa') || c.escolha.mostrarContagem || c.escolha.grafico === 'dispersao' || c.serie.tipo !== 'valores') return null;
    const n = Math.min(...c.serie.contagens), rot = c.serie.rotulos[c.serie.contagens.indexOf(n)];
    const nome = t === 'media' ? 'Média' : 'Taxa';
    if (n < MIN_GRUPO) {
      return comentario('media-sem-contagem', 'grave',
        `${nome} sem a contagem ao lado: “${rot}” tem só ${fmtNum(n, 0)} itens e aparece com o mesmo peso dos outros. Com poucos itens, um ou dois valores mudam a ${t === 'media' ? 'média' : 'taxa'}; mostre o n de cada grupo (regra prática: menos de ${MIN_GRUPO} pede cautela).`);
    }
    return comentario('media-sem-contagem', 'aviso', `${nome} sem a contagem ao lado: quem lê não sabe quantos itens há por trás de cada ${t === 'media' ? 'média' : 'taxa'}. Mostre o n de cada grupo.`);
  },
  'cartao-com-dimensao': (c) => {
    if (c.escolha.grafico !== 'cartao' || ctxDim(c).natureza === 'nenhuma') return null;
    return comentario('cartao-com-dimensao', 'aviso', `O cartão destaca uma métrica-chave (documentação do Power BI). Com ${nItens(c.serie)} grupos viram ${nItens(c.serie)} cartões soltos, e comparar números soltos é mais lento do que comparar barras.`);
  },
  'grafico-de-um-valor': (c) => {
    const g = c.escolha.grafico;
    if (nItens(c.serie) !== 1 || (g !== 'barras' && g !== 'linhas' && g !== 'pizza')) return null;
    return comentario('grafico-de-um-valor', 'aviso', `${ROTULO_GRAFICO[g]} com um valor só: não há o que comparar. O cartão de número diz o mesmo com menos tinta.`);
  },
  'itens-demais': (c) => {
    const g = c.escolha.grafico, n = nItens(c.serie);
    if (n <= MAX_ITENS || g === 'dispersao' || g === 'dois-eixos') return null;
    if (g === 'tabela') return comentario('itens-demais', 'aviso', `Tabela com ${fmtNum(n, 0)} linhas serve para consultar um item, não para ver o conjunto.`);
    return comentario('itens-demais', 'grave', `${fmtNum(n, 0)} ${NOME_DO_ITEM[g]}: ninguém lê tantos itens. Acima de ${MAX_ITENS} (regra prática), agrupe ou troque de gráfico.`);
  },
  'ordenar-pelo-valor': (c) => {
    if (c.escolha.grafico !== 'barras' || ctxDim(c).natureza !== 'categoria' || nItens(c.serie) <= 3 || c.escolha.ordenacao !== 'natural') return null;
    return comentario('ordenar-pelo-valor', 'dica', 'Barras de categoria leem melhor do maior para o menor: o olho acha o primeiro e o último sem procurar.');
  },
  'grafico-alternativo': (c) => {
    if (c.escolha.grafico === c.pedido.recomendado.grafico) return null;
    return comentario('grafico-alternativo', 'dica', `${ROTULO_GRAFICO[c.escolha.grafico]} funciona, mas não é o mais direto aqui. ${c.pedido.porQueGrafico}`);
  },
};

const PESO: Record<Nivel, number> = { grave: 0, aviso: 1, dica: 2 };

/** Todas as regras na escolha. A dica de gráfico alternativo só aparece se nada grave apareceu antes. */
export function criticar(p: Pedido, e: Escolha, s: Serie = serieDe(p, e)): Critica {
  const ctx: Contexto = { pedido: p, escolha: e, serie: s };
  const achados = (Object.keys(REGRAS) as IdRegra[]).filter((id) => id !== 'grafico-alternativo').map((id) => REGRAS[id](ctx)).filter((x): x is Comentario => x !== null);
  if (!achados.some((x) => x.nivel === 'grave')) {
    const alt = REGRAS['grafico-alternativo'](ctx);
    if (alt) achados.push(alt);
  }
  const comentarios = achados.map((x, i) => [x, i] as const).sort((a, b) => PESO[a[0].nivel] - PESO[b[0].nivel] || a[1] - b[1]).map(([x]) => x);
  const veredito = comentarios.some((x) => x.nivel === 'grave') ? 'refazer' : comentarios.some((x) => x.nivel === 'aviso') ? 'ressalvas' : 'bom';
  return { veredito, comentarios };
}

export const TEXTO_DO_VEREDITO: Record<Critica['veredito'], string> = {
  bom: 'O painel responde à pergunta.',
  ressalvas: 'Responde, com ressalvas.',
  refazer: 'Refaça: do jeito que está, o painel engana ou não responde à pergunta.',
};

/** Texto para o <desc> do gráfico e para leitor de tela: o que é o painel e todos os números (até 40 itens). */
export function descricaoDoPainel(p: Pedido, e: Escolha): string {
  const m = medidaDe(p, e.medida), d = dimensaoDe(p, e.dimensao), s = serieDe(p, e);
  const cab = `${ROTULO_GRAFICO[e.grafico]}: ${m.rotulo}${d.natureza === 'nenhuma' ? '' : ` por ${d.rotulo}`}.`;
  const limite = 40;
  let itens: string[];
  if (s.tipo === 'valores') {
    const comN = e.mostrarContagem && controlesQueCabem(p, e).contagem;
    itens = s.rotulos.map((r, i) => `${r}: ${fmtValor(m.unidade, s.valores[i])}${comN ? ` (n = ${fmtNum(s.contagens[i], 0)})` : ''}`);
  } else {
    const ux = m.eixos?.unidadeX ?? m.unidade, uy = m.eixos?.unidadeY ?? m.unidade;
    itens = s.rotulos.map((r, i) => `${r}: ${m.eixos?.x ?? 'x'} ${fmtValor(ux, s.xs[i])}, ${m.eixos?.y ?? 'y'} ${fmtValor(uy, s.ys[i])}`);
  }
  const resto = itens.length > limite ? ` E mais ${fmtNum(itens.length - limite, 0)} itens.` : '';
  return `${cab} ${itens.slice(0, limite).join('; ')}.${resto}`;
}

/** Todos os textos que a tela pode mostrar (para os testes de texto): pedidos, fontes e a crítica de cada combinação. */
export function textosDosPaineis(): string[] {
  const out = new Set<string>([FONTE_POWER_BI.nome, FONTE_POWER_BI.resumo, ...Object.values(TEXTO_DO_VEREDITO), ...ORDENACOES.map((o) => o.rotulo), ...Object.values(ROTULO_GRAFICO)]);
  for (const p of PEDIDOS) {
    [p.area, p.titulo, p.pergunta, p.porQueGrafico, ...p.explicacao].forEach((t) => out.add(t));
    for (const m of p.medidas) { out.add(m.rotulo); if (m.nota) out.add(m.nota); }
    for (const d of p.dimensoes) { out.add(d.rotulo); if (d.nota) out.add(d.nota); }
    for (const m of p.medidas) for (const d of p.dimensoes) for (const g of p.graficos) for (const o of ORDENACOES) for (const z of [true, false]) for (const n of [true, false]) {
      const e: Escolha = { medida: m.id, dimensao: d.id, grafico: g, ordenacao: o.id, eixoZero: z, mostrarContagem: n };
      for (const c of criticar(p, e).comentarios) out.add(c.texto);
      out.add(descricaoDoPainel(p, e));
    }
    out.add(descricaoDoPainel(p, escolhaInicial(p)));
  }
  return [...out];
}


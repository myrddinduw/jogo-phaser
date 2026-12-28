/**
 * Cálculo das séries dos Painéis a partir do gerador do Banco Aurora. Usado só nos testes
 * (tests/paineisDados.test.ts): o site lê as séries prontas de dadosPaineis.ts, para o celular não gerar o banco.
 * Cada pedido tem uma série por combinação de medida e dimensão, na ordem "natural" (calendário ou A–Z).
 */
import type { AuroraDb, Cell, Table } from '../data/aurora';
import type { Serie, SeriesDosPaineis } from './tipos';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const SEM_CATEGORIA = '(sem categoria)';

const arred = (x: number, casas: number) => { const f = 10 ** casas; return Math.round(x * f) / f; };

function tabela(db: AuroraDb, nome: string) {
  const t: Table | undefined = db.find((x) => x.name === nome);
  if (!t) throw new Error(`tabela ${nome} não existe`);
  const ix = (c: string) => { const i = t.columns.findIndex((k) => k.name === c); if (i < 0) throw new Error(`${nome}.${c}`); return i; };
  return { rows: t.rows, ix };
}

/** segmento do cadastro → segmento limpo (as grafias plantadas no D1). */
export function segmentoLimpo(s: Cell): string {
  const t = String(s).trim().toLowerCase().replace(/\s+/g, '_');
  return t === 'privado' ? 'private' : t;
}

const ordemNatural = (a: string, b: string) => {
  if (a === SEM_CATEGORIA) return 1;
  if (b === SEM_CATEGORIA) return -1;
  const ma = MESES.indexOf(a), mb = MESES.indexOf(b);
  if (ma >= 0 && mb >= 0) return ma - mb;
  return a < b ? -1 : a > b ? 1 : 0;
};

/** Agrupa linhas pela chave e devolve os grupos na ordem natural. */
function agrupar<T>(linhas: T[], chave: (r: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const r of linhas) { const k = chave(r); const g = m.get(k); if (g) g.push(r); else m.set(k, [r]); }
  return [...m].sort((a, b) => ordemNatural(a[0], b[0]));
}

type Agregacao<T> = (g: T[]) => number;
function serieDeValores<T>(linhas: T[], chave: (r: T) => string, f: Agregacao<T>, casas: number): Serie {
  const gs = agrupar(linhas, chave);
  return { tipo: 'valores', rotulos: gs.map(([k]) => k), valores: gs.map(([, g]) => arred(f(g), casas)), contagens: gs.map(([, g]) => g.length) };
}
function serieDePares<T>(linhas: T[], chave: (r: T) => string, fx: Agregacao<T>, fy: Agregacao<T>): Serie {
  const gs = agrupar(linhas, chave);
  return { tipo: 'pares', rotulos: gs.map(([k]) => k), xs: gs.map(([, g]) => arred(fx(g), 2)), ys: gs.map(([, g]) => arred(fy(g), 2)) };
}
const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const media = (xs: number[]) => soma(xs) / xs.length;
const mesDe = (d: Cell) => MESES[Number(String(d).slice(5, 7)) - 1];
const TOTAL = () => 'Total';

export function calcularSeries(db: AuroraDb): SeriesDosPaineis {
  // ---- clientes: cada CPF uma vez (os 6 cadastros duplicados repetem CPF e nome)
  const cl = tabela(db, 'clientes');
  const vistos = new Set<string>();
  const clientes = cl.rows.filter((r) => { const k = `${r[cl.ix('cpf_mascarado')]}|${r[cl.ix('nome')]}`; if (vistos.has(k)) return false; vistos.add(k); return true; })
    .map((r) => ({ id: Number(r[cl.ix('id')]), segmento: String(r[cl.ix('segmento')]), renda: r[cl.ix('renda_mensal')] === null ? null : Number(r[cl.ix('renda_mensal')]) }));
  const porCliente = new Map(cl.rows.map((r) => [Number(r[cl.ix('id')]), { segmento: segmentoLimpo(r[cl.ix('segmento')]), renda: r[cl.ix('renda_mensal')] === null ? null : Number(r[cl.ix('renda_mensal')]) }]));
  const comRenda = clientes.filter((c) => c.renda !== null && c.renda > 0);
  const segmentos: Record<string, Serie> = {};
  for (const [dim, chave] of [['segmento', (c: { segmento: string }) => segmentoLimpo(c.segmento)], ['segmento-cadastro', (c: { segmento: string }) => c.segmento]] as const) {
    segmentos[`contagem|${dim}`] = serieDeValores(clientes, chave, (g) => g.length, 0);
    segmentos[`soma-renda|${dim}`] = serieDeValores(comRenda, chave, (g) => soma(g.map((c) => c.renda!)), 2);
    segmentos[`media-renda|${dim}`] = serieDeValores(comRenda, chave, (g) => media(g.map((c) => c.renda!)), 2);
  }

  // ---- transações do ano
  const tr = tabela(db, 'transacoes');
  const trans = tr.rows.map((r) => ({ mes: mesDe(r[tr.ix('data_transacao')]), canal: String(r[tr.ix('canal')]), valor: Number(r[tr.ix('valor')]) }));
  const mensal: Record<string, Serie> = {};
  for (const [dim, chave] of [['mes', (t: { mes: string }) => t.mes], ['canal', (t: { canal: string }) => t.canal]] as const) {
    mensal[`soma-valor|${dim}`] = serieDeValores(trans, chave, (g) => soma(g.map((t) => t.valor)), 2);
    mensal[`contagem|${dim}`] = serieDeValores(trans, chave, (g) => g.length, 0);
    mensal[`media-valor|${dim}`] = serieDeValores(trans, chave, (g) => media(g.map((t) => t.valor)), 2);
  }

  // ---- ofertas: cada cliente uma vez por campanha (os disparos duplicados são cópias)
  const of = tabela(db, 'ofertas');
  const cp = tabela(db, 'campanhas');
  const nomeCampanha = new Map(cp.rows.map((r) => [Number(r[cp.ix('id')]), String(r[cp.ix('nome')])]));
  const custoCampanha = new Map(cp.rows.map((r) => [String(r[cp.ix('nome')]), Number(r[cp.ix('custo')])]));
  const visto2 = new Set<string>();
  const ofertas = of.rows.filter((r) => { const k = `${r[of.ix('campanha_id')]}|${r[of.ix('cliente_id')]}`; if (visto2.has(k)) return false; visto2.add(k); return true; })
    .map((r) => ({ campanha: nomeCampanha.get(Number(r[of.ix('campanha_id')]))!, canal: String(r[of.ix('canal')]), segmento: String(r[of.ix('segmento')]), aceita: r[of.ix('aceita')] === true }));
  const taxa = (g: typeof ofertas) => g.filter((o) => o.aceita).length / g.length;
  const aceites = (g: typeof ofertas) => g.filter((o) => o.aceita).length;
  const canais: Record<string, Serie> = {};
  for (const [dim, chave] of [['canal', (o: { canal: string }) => o.canal], ['segmento', (o: { segmento: string }) => o.segmento]] as const) {
    canais[`taxa|${dim}`] = serieDeValores(ofertas, chave, taxa, 6);
    canais[`aceites|${dim}`] = serieDeValores(ofertas, chave, aceites, 0);
  }
  const porCampanha = agrupar(ofertas, (o) => o.campanha);
  const taxas = porCampanha.map(([, g]) => taxa(g));
  const geral: Record<string, Serie> = {
    'taxa|nenhuma': serieDeValores(ofertas, TOTAL, taxa, 6),
    'soma-taxas|nenhuma': { tipo: 'valores', rotulos: ['Total'], valores: [arred(soma(taxas), 6)], contagens: [ofertas.length] },
    'media-taxas|nenhuma': { tipo: 'valores', rotulos: ['Total'], valores: [arred(media(taxas), 6)], contagens: [ofertas.length] },
  };
  for (const m of ['taxa', 'soma-taxas', 'media-taxas']) geral[`${m}|campanha`] = serieDeValores(ofertas, (o) => o.campanha, taxa, 6);
  const custoAceites: Record<string, Serie> = {
    'par|campanha': serieDePares(ofertas, (o) => o.campanha, (g) => custoCampanha.get(g[0].campanha)!, aceites),
    'custo|campanha': serieDeValores(ofertas, (o) => o.campanha, (g) => custoCampanha.get(g[0].campanha)!, 2),
    'aceites|campanha': serieDeValores(ofertas, (o) => o.campanha, aceites, 0),
  };

  // ---- contas
  const ct = tabela(db, 'contas');
  const contas = ct.rows.map((r) => ({ status: String(r[ct.ix('status')]), tipo: String(r[ct.ix('tipo')]), saldo: Number(r[ct.ix('saldo')]) }));
  const saldo: Record<string, Serie> = {};
  for (const [dim, chave] of [['status', (c: { status: string }) => c.status], ['tipo', (c: { tipo: string }) => c.tipo]] as const) {
    saldo[`media-saldo|${dim}`] = serieDeValores(contas, chave, (g) => media(g.map((c) => c.saldo)), 2);
    saldo[`soma-saldo|${dim}`] = serieDeValores(contas, chave, (g) => soma(g.map((c) => c.saldo)), 2);
    saldo[`contagem|${dim}`] = serieDeValores(contas, chave, (g) => g.length, 0);
  }

  // ---- cartões × renda do cliente (só renda informada e positiva)
  const ca = tabela(db, 'cartoes');
  const cartoes = ca.rows.map((r) => ({ id: Number(r[ca.ix('id')]), limite: Number(r[ca.ix('limite')]), cliente: porCliente.get(Number(r[ca.ix('cliente_id')])) }))
    .filter((c) => c.cliente && c.cliente.renda !== null && c.cliente.renda > 0)
    .map((c) => ({ id: c.id, limite: c.limite, renda: c.cliente!.renda!, segmento: c.cliente!.segmento }));
  // Um cartão por rótulo, na ordem do id (o nome com zeros à esquerda mantém a ordem A–Z igual à do id).
  const rotuloCartao = (c: { id: number }) => `cartão ${String(c.id).padStart(3, '0')}`;
  const rendaLimite: Record<string, Serie> = {};
  for (const [dim, chave] of [['cartao', rotuloCartao], ['segmento', (c: { segmento: string }) => c.segmento], ['nenhuma', TOTAL]] as const) {
    rendaLimite[`par|${dim}`] = serieDePares(cartoes, chave, (g) => media(g.map((c) => c.renda)), (g) => media(g.map((c) => c.limite)));
    rendaLimite[`media-limite|${dim}`] = serieDeValores(cartoes, chave, (g) => media(g.map((c) => c.limite)), 2);
  }

  // ---- compras aprovadas no crédito por categoria do estabelecimento
  const es = tabela(db, 'estabelecimentos');
  const categoria = new Map(es.rows.map((r) => [Number(r[es.ix('id')]), String(r[es.ix('categoria')])]));
  const cx = tabela(db, 'cartoes_transacoes');
  const compras = cx.rows.filter((r) => r[cx.ix('status')] === 'aprovada').map((r) => ({
    categoria: categoria.get(Number(r[cx.ix('estabelecimento_id')])) ?? SEM_CATEGORIA, mes: mesDe(r[cx.ix('data_compra')]), valor: Number(r[cx.ix('valor')]),
  }));
  const categorias: Record<string, Serie> = {};
  for (const [dim, chave] of [['categoria', (c: { categoria: string }) => c.categoria], ['mes', (c: { mes: string }) => c.mes]] as const) {
    categorias[`soma-valor|${dim}`] = serieDeValores(compras, chave, (g) => soma(g.map((c) => c.valor)), 2);
    categorias[`contagem|${dim}`] = serieDeValores(compras, chave, (g) => g.length, 0);
    categorias[`media-valor|${dim}`] = serieDeValores(compras, chave, (g) => media(g.map((c) => c.valor)), 2);
  }

  return { segmentos, mensal, 'canais-taxa': canais, 'taxa-geral': geral, saldo, 'renda-limite': rendaLimite, 'custo-aceites': custoAceites, categorias };
}

/** Texto de src/paineis/dadosPaineis.ts (uma série por linha). */
export function conteudoDoModulo(s: SeriesDosPaineis): string {
  const linhas = [
    '/**',
    ' * Séries dos Painéis, calculadas do Banco Aurora (semente 1, a base de treino) por calcularSeries (calculo.ts).',
    ' * Ficam escritas aqui para o celular não gerar o banco; tests/paineisDados.test.ts confere cada número contra o',
    ' * gerador. Arquivo gerado: `GERAR_PAINEIS=1 npx vitest run tests/paineisDados.test.ts`. Não edite à mão.',
    ' */',
    "import type { SeriesDosPaineis } from './tipos';",
    '',
    'export const SERIES: SeriesDosPaineis = {',
  ];
  for (const [pedido, series] of Object.entries(s)) {
    linhas.push(`  ${JSON.stringify(pedido)}: {`);
    for (const [chave, serie] of Object.entries(series)) linhas.push(`    ${JSON.stringify(chave)}: ${JSON.stringify(serie)},`);
    linhas.push('  },');
  }
  linhas.push('};', '');
  return linhas.join('\n');
}

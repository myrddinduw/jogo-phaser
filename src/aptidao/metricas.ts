/**
 * Métricas de modelo: matriz de confusão com classe rara (fraude, inadimplência, cancelamento), sorteada pela
 * semente. Perguntas: acurácia, precisão, recall, taxa-base e "qual modelo é melhor para este custo".
 * Os distratores são as confusões típicas de entrevista: trocar precisão por recall, confiar na acurácia quando a
 * classe é rara, confundir taxa-base com taxa de alerta, escolher o modelo pela acurácia em vez do custo.
 */
import { arred, criarRng, escolher, fmtNum, fmtPct, fmtReais, inteiro, montar, type Rascunho, type Rng } from './comum';
import type { Dificuldade, Gerador } from './types';

/** vp: positivo previsto como positivo; fp: alarme falso; fn: positivo perdido; vn: negativo previsto como negativo. */
export interface Matriz { vp: number; fp: number; fn: number; vn: number }
export interface Custos { fp: number; fn: number }

export interface TemaMetricas {
  /** Plural do que é classificado ("transações"). */
  itens: string;
  /** Nome da classe rara e da outra ("fraude" / "não fraude"). */
  pos: string; neg: string;
  /** O que o modelo faz quando prevê a classe rara ("disparou um alerta"). */
  alerta: string;
  /** Custos: o que é um FP e um FN neste tema, e as faixas de valor (R$). */
  custoFp: string; custoFn: string;
  faixaFp: [number, number]; faixaFn: [number, number];
}

export const TEMAS_METRICAS: TemaMetricas[] = [
  {
    itens: 'transações de cartão', pos: 'fraude', neg: 'não fraude', alerta: 'alertas',
    custoFp: 'cada alarme falso custa uma ligação de checagem', custoFn: 'cada fraude perdida custa o valor estornado',
    faixaFp: [5, 20], faixaFn: [400, 2000],
  },
  {
    itens: 'propostas de crédito', pos: 'inadimplente', neg: 'adimplente', alerta: 'recusas',
    custoFp: 'cada bom pagador recusado custa o lucro que o banco deixa de ganhar',
    custoFn: 'cada inadimplente aprovado custa a perda do empréstimo',
    faixaFp: [100, 400], faixaFn: [2000, 8000],
  },
  {
    itens: 'clientes da conta digital', pos: 'cancelou', neg: 'ficou', alerta: 'ofertas de retenção',
    custoFp: 'cada oferta para quem ia ficar custa o desconto dado à toa',
    custoFn: 'cada cancelamento não previsto custa a margem do cliente',
    faixaFp: [20, 60], faixaFn: [300, 1200],
  },
];

export function medidas(m: Matriz) {
  const total = m.vp + m.fp + m.fn + m.vn;
  const positivos = m.vp + m.fn;
  const alertas = m.vp + m.fp;
  return {
    total, positivos, alertas,
    acuracia: (m.vp + m.vn) / total,
    precisao: alertas ? m.vp / alertas : 0,
    recall: positivos ? m.vp / positivos : 0,
    especificidade: (m.vn + m.fp) ? m.vn / (m.vn + m.fp) : 0,
    taxaBase: positivos / total,
    taxaAlerta: alertas / total,
    acuraciaNuncaAlerta: (total - positivos) / total,
  };
}

export const custoTotal = (m: Matriz, c: Custos) => m.fp * c.fp + m.fn * c.fn;

/** Porcentagem com 1 casa (0,973 → "97,3%"). */
const pct = (x: number) => fmtPct(arred(x * 100, 6), 1);
const n = (x: number) => fmtNum(x, 0);

export type TipoMetrica = 'acuracia' | 'precisao' | 'recall' | 'taxaBase';

const NOMES: Record<TipoMetrica, string> = {
  acuracia: 'a acurácia', precisao: 'a precisão', recall: 'o recall (sensibilidade)', taxaBase: 'a taxa-base (prevalência)',
};

export function rascMetrica(m: Matriz, tipo: TipoMetrica, tema: TemaMetricas): Rascunho {
  const md = medidas(m);
  const valor = { acuracia: md.acuracia, precisao: md.precisao, recall: md.recall, taxaBase: md.taxaBase }[tipo];
  const certa = pct(valor);
  const leitura = `Matriz de confusão de um modelo que classifica ${n(md.total)} ${tema.itens} em "${tema.pos}" ou "${tema.neg}". `;
  const pergunta = tipo === 'taxaBase'
    ? `Qual é a taxa-base (prevalência) da classe "${tema.pos}" nesses dados?`
    : tipo === 'acuracia' ? 'Qual é a acurácia do modelo?'
      : `Qual é ${NOMES[tipo]} do modelo para a classe "${tema.pos}"?`;
  let distratores: string[];
  let conta: string;
  if (tipo === 'acuracia') {
    distratores = [pct(md.acuraciaNuncaAlerta), pct(md.recall), pct(md.precisao), pct(md.especificidade), pct(m.vp / md.total)];
    conta = `acurácia = (VP + VN) ÷ total = (${n(m.vp)} + ${n(m.vn)}) ÷ ${n(md.total)} = ${n(m.vp + m.vn)} ÷ ${n(md.total)} = ${certa}. `
      + `Cuidado: um modelo que nunca prevê "${tema.pos}" teria ${pct(md.acuraciaNuncaAlerta)} de acurácia e não acharia nenhum caso; `
      + 'com classe rara, a acurácia sozinha engana.';
  } else if (tipo === 'precisao') {
    distratores = [pct(md.recall), pct(md.acuracia), pct(m.fp / (md.alertas || 1)), pct(m.vp / md.total), pct(md.especificidade)];
    conta = `precisão = VP ÷ (VP + FP) = ${n(m.vp)} ÷ ${n(md.alertas)} = ${certa}: de cada 100 previsões "${tema.pos}", `
      + `cerca de ${fmtNum(arred(md.precisao * 100, 6), 0)} estão certas. O recall (${pct(md.recall)}) divide pelos casos reais, não pelos previstos.`;
  } else if (tipo === 'recall') {
    distratores = [pct(md.precisao), pct(md.acuracia), pct(md.especificidade), pct(m.fn / (md.positivos || 1)), pct(m.vp / md.total)];
    conta = `recall = VP ÷ (VP + FN) = ${n(m.vp)} ÷ ${n(md.positivos)} = ${certa}: o modelo acha essa parte dos casos "${tema.pos}" `
      + `que existem. A precisão (${pct(md.precisao)}) divide pelo que o modelo previu, não pelo que existe.`;
  } else {
    distratores = [pct(md.taxaAlerta), pct(m.vp / md.total), pct(md.precisao), pct(md.positivos / (md.total - md.positivos)), pct(md.acuraciaNuncaAlerta)];
    conta = `taxa-base = casos reais "${tema.pos}" ÷ total = (VP + FN) ÷ total = (${n(m.vp)} + ${n(m.fn)}) ÷ ${n(md.total)} = ${certa}. `
      + `Não confunda com a taxa de previsões "${tema.pos}" do modelo, (VP + FP) ÷ total = ${pct(md.taxaAlerta)}.`;
  }
  return {
    enunciado: leitura + pergunta,
    certa,
    distratores,
    explicacao: `Na matriz: VP = ${n(m.vp)}, FN = ${n(m.fn)}, FP = ${n(m.fp)}, VN = ${n(m.vn)}. ${maiusculaInicial(conta)} Resposta: ${certa}.`,
    tabela: {
      colunas: ['Real \\ Previsto', `Previsto: ${tema.pos}`, `Previsto: ${tema.neg}`],
      linhas: [[`Real: ${tema.pos}`, m.vp, m.fn], [`Real: ${tema.neg}`, m.fp, m.vn]],
    },
    reserva: (i) => pct(arred(valor + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) * 0.013, 6)),
  };
}

const maiusculaInicial = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const opcaoModelo = (nome: 'A' | 'B', custo: number) => `Modelo ${nome}, custo de ${fmtReais(custo)}`;

/** Dois modelos na mesma base: qual custa menos com estes custos de erro? */
export function rascCusto(a: Matriz, b: Matriz, c: Custos, tema: TemaMetricas): Rascunho {
  const ca = custoTotal(a, c), cb = custoTotal(b, c);
  if (ca === cb) throw new Error('metricas: custos iguais');
  const melhor = ca < cb ? 'A' : 'B';
  const pior = melhor === 'A' ? 'B' : 'A';
  const custo = { A: ca, B: cb };
  const inv = { A: custoTotal(a, { fp: c.fn, fn: c.fp }), B: custoTotal(b, { fp: c.fn, fn: c.fp }) };
  const soFn = { A: a.fn * c.fn, B: b.fn * c.fn };
  const certa = opcaoModelo(melhor, custo[melhor]);
  const ma = medidas(a), mb = medidas(b);
  const linha = (nome: 'A' | 'B', m: Matriz, md: ReturnType<typeof medidas>) =>
    [`Modelo ${nome}`, m.vp, m.fp, m.fn, pct(md.acuracia)] as (string | number)[];
  const conta = (nome: 'A' | 'B', m: Matriz) => `${nome}: ${n(m.fp)} × ${fmtReais(c.fp)} + ${n(m.fn)} × ${fmtReais(c.fn)} = ${fmtReais(custo[nome])}`;
  const maisAcurado = ma.acuracia >= mb.acuracia ? 'A' : 'B';
  return {
    enunciado: `Dois modelos foram testados na mesma base, com ${n(ma.total)} ${tema.itens} (${n(ma.positivos)} da classe "${tema.pos}"). `
      + `${maiusculaInicial(tema.custoFp)} (${fmtReais(c.fp)}) e ${tema.custoFn} (${fmtReais(c.fn)}). `
      + 'Qual modelo é melhor para este custo?',
    certa,
    distratores: [
      opcaoModelo(pior, custo[pior]), // escolher o outro (em geral, o de maior acurácia)
      opcaoModelo(melhor, inv[melhor]), // trocar os custos de FP e FN
      opcaoModelo(pior, inv[pior]),
      opcaoModelo(melhor, soFn[melhor]), // esquecer o custo dos alarmes falsos
      opcaoModelo(pior, soFn[pior]),
    ],
    explicacao: `Custo total = FP × custo do alarme falso + FN × custo do caso perdido. ${conta('A', a)}; ${conta('B', b)}. `
      + `Resposta: ${certa}. `
      + (maisAcurado !== melhor
        ? `O modelo ${maisAcurado} tem acurácia maior (${pct(maisAcurado === 'A' ? ma.acuracia : mb.acuracia)}), mas erra justamente onde o erro é mais caro.`
        : `Aqui o modelo mais barato também tem a maior acurácia, mas é o custo que decide: com outros custos a escolha mudaria.`),
    tabela: {
      colunas: ['Modelo', `VP (${tema.pos} achado)`, 'FP (alarme falso)', `FN (${tema.pos} perdido)`, 'Acurácia'],
      linhas: [linha('A', a, ma), linha('B', b, mb)],
    },
    reserva: (i) => opcaoModelo(i % 2 ? pior : melhor, custo[melhor] + (Math.floor(i / 2) + 1) * c.fp * 7),
  };
}

// ---------------------------------------------------------------- sorteio

/** Base, % de positivos (em décimos de ponto) e quantos FP por VP, por dificuldade. */
const FAIXAS: Record<Dificuldade, { totais: number[]; prevMil: [number, number]; fpPorVp: [number, number] }> = {
  1: { totais: [500, 1000, 2000], prevMil: [40, 100], fpPorVp: [0.5, 3] },
  2: { totais: [2000, 5000, 10000], prevMil: [10, 50], fpPorVp: [1, 6] },
  3: { totais: [10000, 20000, 50000], prevMil: [2, 20], fpPorVp: [2, 10] },
};

function sortearMatriz(r: Rng, d: Dificuldade): Matriz {
  const f = FAIXAS[d];
  for (;;) {
    const total = escolher(r, f.totais);
    const positivos = Math.round((total * inteiro(r, f.prevMil[0], f.prevMil[1])) / 1000);
    if (positivos < 4) continue;
    const vp = inteiro(r, Math.ceil(positivos * 0.4), positivos - 1);
    const fp = Math.max(1, Math.round(vp * (f.fpPorVp[0] + r() * (f.fpPorVp[1] - f.fpPorVp[0]))));
    const fn = positivos - vp;
    const vn = total - positivos - fp;
    if (vn > 0) return { vp, fp, fn, vn };
  }
}

/** A: alerta muito (recall alto); B: alerta pouco (precisão alta, mais FN). Mesma base e mesmos positivos. */
function sortearPar(r: Rng, d: Dificuldade): [Matriz, Matriz] {
  for (;;) {
    const a = sortearMatriz(r, d);
    const positivos = a.vp + a.fn;
    const total = a.vp + a.fp + a.fn + a.vn;
    const vpB = inteiro(r, Math.max(1, Math.ceil(positivos * 0.3)), Math.max(1, a.vp - 1));
    const fpB = Math.max(0, Math.round(a.fp * (0.1 + r() * 0.3)));
    const b: Matriz = { vp: vpB, fp: fpB, fn: positivos - vpB, vn: total - positivos - fpB };
    if (vpB < a.vp && fpB < a.fp) return [a, b];
  }
}

const redondo = (r: Rng, [min, max]: [number, number], passo: number) => inteiro(r, Math.ceil(min / passo), Math.floor(max / passo)) * passo;

function sortear(r: Rng, d: Dificuldade): Rascunho {
  const tema = escolher(r, TEMAS_METRICAS);
  const tipos: ('custo' | TipoMetrica)[] = d === 1 ? ['acuracia', 'precisao', 'recall']
    : d === 2 ? ['precisao', 'recall', 'taxaBase', 'custo'] : ['recall', 'precisao', 'acuracia', 'taxaBase', 'custo', 'custo'];
  const tipo = escolher(r, tipos);
  if (tipo !== 'custo') return rascMetrica(sortearMatriz(r, d), tipo, tema);
  // Metade das vezes a semente pede o caso "pegadinha": o modelo de acurácia menor é o mais barato.
  const querPegadinha = r() < 0.5;
  for (let tentativa = 0; ; tentativa++) {
    const [m1, m2] = sortearPar(r, d);
    const c: Custos = { fp: redondo(r, tema.faixaFp, 5), fn: redondo(r, tema.faixaFn, 50) };
    const c1 = custoTotal(m1, c), c2 = custoTotal(m2, c);
    if (c1 === c2) continue;
    const pegadinha = (c1 < c2) !== (medidas(m1).acuracia > medidas(m2).acuracia);
    if (pegadinha !== querPegadinha && tentativa < 200) continue;
    // a posição do modelo "que alerta muito" varia com a semente
    return r() < 0.5 ? rascCusto(m1, m2, c, tema) : rascCusto(m2, m1, c, tema);
  }
}

export const gerar: Gerador = (seed, dificuldade) => {
  const r = criarRng(seed, 0x3e7 + dificuldade);
  return montar('metricas', seed, dificuldade, r, sortear(r, dificuldade), dificuldade === 1 ? 4 : 5);
};

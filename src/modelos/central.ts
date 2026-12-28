/**
 * Central de Modelos de crédito: o conteúdo das 5 etapas (previsão → ação → explicação), os números calculados uma vez
 * sobre o score sintético e as etapas feitas (só no aparelho). Nada aqui treina modelo: quem joga aprende a ler as
 * métricas e a decidir o limiar. Faixas "de mercado" aparecem só como regra de bolso, sem norma.
 */
import { fmtNum } from '../aptidao/comum';
import {
  acuracia, auc, distribuicaoNasFaixas, faixasPorQuantis, ks, LIMIAR_MAX, limiarOtimo, matrizDeConfusao, paresConcordantes,
  perdaPorLimiar, precisao, psi, recall, recusadosPorLimiar, type Matriz, type PontoKs, type PontoRoc,
} from './metricas';
import { aucDaVariavel, CUSTOS, gerarCarteira, gerarSafraNova, SEMENTE_DA_CENTRAL, VARIAVEIS_CANDIDATAS, type Cliente, type VariavelCandidata } from './score';

export const NOME_DA_CENTRAL = 'Central de Modelos';
export const TEXTO_DA_CENTRAL = 'Um score de crédito pronto, com clientes sintéticos, para aprender a ler e a decidir: matriz de confusão, custo do erro, KS e AUC, vazamento de variável e estabilidade.';
export const AVISO_SINTETICO = 'Dados sintéticos: 2.000 clientes gerados por sorteio com semente, sem nenhum dado de banco real. Os custos em reais são fictícios.';

/** Reais sem centavos, com espaço que não quebra entre "R$" e o número. */
export const fmtReais = (n: number) => `R$\u00a0${fmtNum(n, 0)}`;
/** Fração em porcentagem com 1 casa: 0,0815 → "8,2%". */
export const fmtPct = (x: number) => `${fmtNum(x * 100, 1)}%`;
const fmt = (x: number, casas = 2) => fmtNum(x, casas, true);

export interface DadosDaCentral {
  carteira: Cliente[];
  nova: Cliente[];
  maus: number;
  bons: number;
  taxaDeMaus: number;
  auc: number;
  ks: { ks: number; score: number };
  /** Pares (mau, bom) da carteira: concordantes, empates e total. */
  pares: { concordantes: number; empates: number; total: number };
  /** Acumuladas no score do KS. */
  noKs: PontoKs;
  rocDesenho: PontoRoc[];
  ksDesenho: PontoKs[];
  /** Perda (R$) em cada limiar, índice = limiar. */
  perdas: number[];
  otimo: { limiar: number; perda: number };
  limiarDeAcuracia: number;
  bordas: number[];
  distDesenv: number[];
  distNova: number[];
  psi: { total: number; faixas: number[] };
  variaveis: (VariavelCandidata & { auc: number })[];
  mediaDesenv: number;
  mediaNova: number;
}

let cache: DadosDaCentral | null = null;

/** Tudo o que a tela mostra, calculado uma vez (2.000 clientes: poucos milissegundos). */
export function dadosDaCentral(): DadosDaCentral {
  if (cache) return cache;
  const carteira = gerarCarteira(SEMENTE_DA_CENTRAL);
  const nova = gerarSafraNova(SEMENTE_DA_CENTRAL);
  const r = recusadosPorLimiar(carteira);
  const rocDesenho: PontoRoc[] = [];
  for (let l = 0; l <= 1000; l += 10) rocDesenho.push({ fpr: r.bons[l] / r.totalBons, tpr: r.maus[l] / r.totalMaus });
  rocDesenho.push({ fpr: 1, tpr: 1 });
  const k = ks(carteira);
  // Acumuladas com score ≤ s são os recusados com limiar s + 1.
  const ponto = (s: number): PontoKs => ({ score: s, maus: r.maus[s + 1] / r.totalMaus, bons: r.bons[s + 1] / r.totalBons });
  const scoresKs = [...new Set([...Array.from({ length: 101 }, (_, i) => i * 10), k.score])].sort((a, b) => a - b);
  const bordas = faixasPorQuantis(carteira.map((c) => c.score), 10);
  const distDesenv = distribuicaoNasFaixas(carteira.map((c) => c.score), bordas);
  const distNova = distribuicaoNasFaixas(nova.map((c) => c.score), bordas);
  const media = (cs: Cliente[]) => cs.reduce((s, c) => s + c.score, 0) / cs.length;
  cache = {
    carteira, nova, maus: r.totalMaus, bons: r.totalBons, taxaDeMaus: r.totalMaus / carteira.length,
    auc: auc(carteira), ks: k, pares: paresConcordantes(carteira), noKs: ponto(k.score),
    rocDesenho, ksDesenho: scoresKs.map(ponto),
    perdas: perdaPorLimiar(carteira, CUSTOS), otimo: limiarOtimo(carteira, CUSTOS),
    limiarDeAcuracia: limiarOtimo(carteira, { fn: 1, fp: 1 }).limiar,
    bordas, distDesenv, distNova, psi: psi(distDesenv, distNova),
    variaveis: VARIAVEIS_CANDIDATAS.map((v) => ({ ...v, auc: aucDaVariavel(carteira, v.id) })),
    mediaDesenv: media(carteira), mediaNova: media(nova),
  };
  return cache;
}

/** Matriz e taxas num limiar, para a etapa 1 e o painel da etapa 2. */
export function resumoDoLimiar(d: DadosDaCentral, limiar: number): { m: Matriz; precisao: number | null; recall: number | null; acuracia: number; perda: number } {
  const m = matrizDeConfusao(d.carteira, limiar);
  return { m, precisao: precisao(m), recall: recall(m), acuracia: acuracia(m), perda: d.perdas[Math.max(0, Math.min(LIMIAR_MAX, limiar))] };
}

export const fmtTaxa = (x: number | null) => (x === null ? 'sem recusados' : fmtPct(x));

// ---------------------------------------------------------------- leituras em regra de bolso

/** AUC: regra de bolso de quem trabalha com score de crédito; muda com o produto e o público. */
export function leituraDaAuc(a: number): string {
  if (a < 0.6) return 'separação fraca';
  if (a < 0.7) return 'separação regular';
  if (a < 0.8) return 'separação aceitável';
  if (a < 0.9) return 'separação boa';
  return 'alta demais para crédito: investigue vazamento antes de comemorar';
}

/** KS: regra de bolso do mercado de crédito. */
export function leituraDoKs(k: number): string {
  if (k < 0.2) return 'separação fraca';
  if (k < 0.3) return 'separação regular';
  if (k < 0.6) return 'separação boa';
  return 'alta demais para crédito: investigue vazamento antes de comemorar';
}

export type FaixaPsi = 'estavel' | 'atencao' | 'mudanca';
export const ROTULO_PSI: Record<FaixaPsi, string> = {
  estavel: 'Estável (abaixo de 0,1)',
  atencao: 'Atenção (de 0,1 a 0,25)',
  mudanca: 'Mudança relevante (0,25 ou mais)',
};
export function leituraDoPsi(p: number): { faixa: FaixaPsi; texto: string } {
  const faixa: FaixaPsi = p < 0.1 ? 'estavel' : p < 0.25 ? 'atencao' : 'mudanca';
  return { faixa, texto: ROTULO_PSI[faixa] };
}

/** Etapa 2: o limiar escolhido contra o ótimo calculado. */
export function comparacaoDoLimiar(d: DadosDaCentral, limiar: number): { noOtimo: boolean; excesso: number; texto: string } {
  const sua = d.perdas[limiar];
  const excesso = sua - d.otimo.perda;
  const base = `Com o limiar ${limiar}, a perda fica em ${fmtReais(sua)}. A menor perda possível é ${fmtReais(d.otimo.perda)}, no limiar ${d.otimo.limiar}.`;
  if (excesso === 0) return { noOtimo: true, excesso, texto: `${base} Você achou a menor perda.` };
  return { noOtimo: false, excesso, texto: `${base} Sua escolha custa ${fmtReais(excesso)} a mais (${fmtPct(excesso / d.otimo.perda)} acima do ótimo).` };
}

// ---------------------------------------------------------------- etapas

export type IdEtapa = 'matriz' | 'custo' | 'ks-auc' | 'vazamento' | 'psi';
export interface Escolha { pergunta: string; opcoes: string[]; certa: number }
export interface EtapaDaCentral {
  id: IdEtapa;
  titulo: string;
  /** O que a pessoa faz na ação (aparece acima dos controles). */
  acao: string;
  previsao: (d: DadosDaCentral) => Escolha;
  /** Etapas 3 a 5: a ação termina numa escolha (leitura, variável, faixa do PSI). */
  escolha?: (d: DadosDaCentral) => Escolha;
  /** Parágrafos da explicação. */
  explicacao: (d: DadosDaCentral) => string[];
}

export const ETAPAS_DA_CENTRAL: readonly EtapaDaCentral[] = [
  {
    id: 'matriz',
    titulo: 'Matriz de confusão',
    acao: 'Arraste o limiar. Quem tem score abaixo dele é recusado (o modelo diz "mau"); quem tem score igual ou acima é aprovado.',
    previsao: () => ({
      pergunta: 'Se o banco subir o limiar e passar a recusar mais gente, o que acontece com o recall dos maus (dos maus, quantos são recusados)?',
      opcoes: ['Cai', 'Sobe ou fica igual', 'Não depende do limiar'],
      certa: 1,
    }),
    explicacao: (d) => {
      const a = resumoDoLimiar(d, 500);
      return [
        'Positivo aqui é "mau pagador". VP = mau recusado, FP = bom recusado, VN = bom aprovado e FN = mau aprovado.',
        `Subir o limiar só acrescenta gente aos recusados: o VP nunca cai, então o recall (VP ÷ (VP + FN)) sobe ou fica igual. Em troca, o FP também cresce, e a precisão (VP ÷ (VP + FP)) costuma cair.`,
        `No limiar 500, por exemplo: VP ${fmtNum(a.m.vp, 0)}, FP ${fmtNum(a.m.fp, 0)}, VN ${fmtNum(a.m.vn, 0)}, FN ${fmtNum(a.m.fn, 0)}; recall ${fmtTaxa(a.recall)} e precisão ${fmtTaxa(a.precisao)}. Como só ${fmtPct(d.taxaDeMaus)} da carteira é mau, a maior parte dos recusados é de bons clientes.`,
      ];
    },
  },
  {
    id: 'custo',
    titulo: 'Custo do erro',
    acao: `Cada FN (empréstimo a um mau pagador) custa ${fmtReais(CUSTOS.fn)} e cada FP (bom cliente recusado) custa ${fmtReais(CUSTOS.fp)} de margem perdida. Valores fictícios. Escolha o limiar com a menor perda e fixe a escolha.`,
    previsao: () => ({
      pergunta: `Um mau aprovado custa ${fmtReais(CUSTOS.fn)} e um bom recusado, ${fmtReais(CUSTOS.fp)}. Comparado ao limiar que acerta mais clientes (maior acurácia), o limiar de menor perda fica…`,
      opcoes: ['no mesmo lugar', 'mais baixo (aprova mais)', 'mais alto (recusa mais)'],
      certa: 2,
    }),
    explicacao: (d) => [
      `O limiar de maior acurácia é ${d.limiarDeAcuracia}: com ${fmtPct(d.taxaDeMaus)} de maus, acertar mais clientes é quase aprovar todo mundo. Só que cada mau aprovado pesa ${fmt(CUSTOS.fn / CUSTOS.fp)} vezes um bom recusado.`,
      `Por isso o ótimo sobe para ${d.otimo.limiar}, com perda de ${fmtReais(d.otimo.perda)} contra ${fmtReais(d.perdas[d.limiarDeAcuracia])} no limiar de maior acurácia. A regra por trás: vale aprovar enquanto a chance de o cliente ser mau ficar abaixo de ${fmtReais(CUSTOS.fp)} ÷ (${fmtReais(CUSTOS.fn)} + ${fmtReais(CUSTOS.fp)}) = ${fmtPct(CUSTOS.fp / (CUSTOS.fn + CUSTOS.fp))}.`,
      'Na entrevista, a frase que mostra maturidade é: "escolho o limiar pelo custo de cada erro, não pela acurácia". Os custos de verdade vêm da área de negócio.',
    ],
  },
  {
    id: 'ks-auc',
    titulo: 'KS e AUC',
    acao: 'Veja a curva ROC e as curvas acumuladas do KS, já calculadas sobre a carteira sintética, e escolha a leitura certa.',
    previsao: () => ({
      pergunta: 'Sorteando um mau e um bom desta carteira, em quantos de cada 100 sorteios você espera que o mau tenha o score menor?',
      opcoes: ['Uns 99', 'Uns 50', 'Uns 80'],
      certa: 2,
    }),
    escolha: (d) => ({
      pergunta: 'Qual leitura cabe a este modelo?',
      opcoes: [
        `AUC ${fmt(d.auc)} quer dizer que o modelo acerta ${fmt(d.auc * 100, 0)}% dos clientes.`,
        `AUC ${fmt(d.auc)} e KS ${fmt(d.ks.ks)}: separação boa para um score de crédito, pela regra de bolso.`,
        `KS ${fmt(d.ks.ks)} quer dizer que ${fmt(d.ks.ks * 100, 0)}% dos maus são recusados.`,
      ],
      certa: 1,
    }),
    explicacao: (d) => [
      `AUC pela estatística de Mann-Whitney: dos ${fmtNum(d.pares.total, 0)} pares (mau, bom), em ${fmtNum(d.pares.concordantes, 0)} o mau tem o score menor e em ${fmtNum(d.pares.empates, 0)} há empate, que vale meio par. AUC = (${fmtNum(d.pares.concordantes, 0)} + meio de ${fmtNum(d.pares.empates, 0)}) ÷ ${fmtNum(d.pares.total, 0)} = ${fmt(d.auc, 3)}. É a mesma área sob a curva ROC.`,
      `KS é a maior distância entre as distribuições acumuladas de maus e de bons. Aqui ela fica no score ${d.ks.score}: ${fmtPct(d.noKs.maus)} dos maus e ${fmtPct(d.noKs.bons)} dos bons têm score até ${d.ks.score}, KS = ${fmt(d.ks.ks)}.`,
      `Regra de bolso do mercado de crédito (não é norma e muda com o produto e o público): AUC de 0,7 a 0,8 aceitável e de 0,8 a 0,9 boa; KS de 0,3 a 0,6 bom. Acima de 0,9 de AUC ou de 0,6 de KS, desconfie de vazamento.`,
      'Nenhuma das duas é taxa de acerto: as duas medem o quanto o score ordena maus antes de bons, sem escolher limiar.',
    ],
  },
  {
    id: 'vazamento',
    titulo: 'Vazamento de variável',
    acao: 'Quatro variáveis candidatas, com a AUC de cada uma sozinha. Ache a que vaza o alvo (informação que não existe na hora de decidir).',
    previsao: () => ({
      pergunta: 'Uma variável que sozinha dá AUC 0,97 num score de crédito é…',
      opcoes: ['a melhor notícia possível', 'normal para crédito', 'motivo para desconfiar'],
      certa: 2,
    }),
    escolha: (d) => ({
      pergunta: 'Qual variável vaza o alvo?',
      opcoes: d.variaveis.map((v) => v.nome),
      certa: d.variaveis.findIndex((v) => v.vaza),
    }),
    explicacao: (d) => {
      const v = d.variaveis.find((x) => x.vaza)!;
      return [
        `"${v.nome}" só existe um mês depois da contratação: na hora de aprovar a proposta, ninguém sabe esse número. E o alvo (mau = 1) é justamente atrasar depois da contratação, então a variável é quase o próprio alvo com outro nome. Por isso a AUC dela sozinha chega a ${fmt(v.auc)}.`,
        'Na validação, o modelo com essa variável parece ótimo; em produção ela vem vazia ou zerada e o modelo desaba. Para evitar, monte cada variável com a data de corte da decisão e pergunte "eu teria isso no dia da proposta?".',
        `As outras três existem na data da proposta e separam pouco sozinhas (AUC de ${fmt(Math.min(...d.variaveis.filter((x) => !x.vaza).map((x) => x.auc)))} a ${fmt(Math.max(...d.variaveis.filter((x) => !x.vaza).map((x) => x.auc)))}), o normal para uma variável de crédito.`,
      ];
    },
  },
  {
    id: 'psi',
    titulo: 'Estabilidade (PSI)',
    acao: 'Compare a safra de desenvolvimento com uma safra nova, faixa a faixa (10 faixas com 10% da base de desenvolvimento cada), e escolha a leitura do PSI.',
    previsao: () => ({
      pergunta: 'Se o público que pede crédito muda e o modelo continua o mesmo, o PSI mede…',
      opcoes: ['a queda da AUC', 'a mudança na distribuição do score', 'a taxa de maus da safra nova'],
      certa: 1,
    }),
    escolha: () => ({
      pergunta: 'Pela regra de bolso, como fica este PSI?',
      opcoes: [ROTULO_PSI.estavel, ROTULO_PSI.atencao, ROTULO_PSI.mudanca],
      certa: 1,
    }),
    explicacao: (d) => [
      `PSI = soma, faixa a faixa, de (nova − desenv.) × ln(nova ÷ desenv.), com as frações de cada base. Aqui dá ${fmt(d.psi.total, 3)}: o score médio caiu de ${fmt(d.mediaDesenv, 0)} para ${fmt(d.mediaNova, 0)}, e as faixas de baixo engordaram.`,
      'Leitura em regra de bolso do mercado (não é norma): abaixo de 0,1 estável, de 0,1 a 0,25 atenção, a partir de 0,25 mudança relevante.',
      'PSI alto diz que o público mudou, não que o modelo piorou. O próximo passo é olhar KS e inadimplência da safra nova quando o alvo amadurecer. Faixa vazia quebra o ln: junte faixas antes de calcular.',
    ],
  },
];

/** Todos os textos fixos e calculados das etapas, para os testes de texto. */
export function textosDaCentral(d: DadosDaCentral): string[] {
  const out = [NOME_DA_CENTRAL, TEXTO_DA_CENTRAL, AVISO_SINTETICO, ...Object.values(ROTULO_PSI)];
  for (const e of ETAPAS_DA_CENTRAL) {
    const p = e.previsao(d);
    out.push(e.titulo, e.acao, p.pergunta, ...p.opcoes, ...e.explicacao(d));
    if (e.escolha) { const c = e.escolha(d); out.push(c.pergunta, ...c.opcoes); }
  }
  out.push(comparacaoDoLimiar(d, 300).texto, comparacaoDoLimiar(d, d.otimo.limiar).texto);
  for (const x of [0.55, 0.65, 0.75, 0.85, 0.95]) out.push(leituraDaAuc(x), leituraDoKs(x - 0.5));
  return out;
}

// ---------------------------------------------------------------- etapas feitas (só no aparelho)

export const CHAVE_ETAPAS_MODELOS = 'detetive.modelos.etapas';
type KV = Pick<Storage, 'getItem' | 'setItem'>;
const IDS = ETAPAS_DA_CENTRAL.map((e) => e.id) as string[];

export function lerEtapasFeitas(kv: KV | undefined): IdEtapa[] {
  try {
    const v: unknown = JSON.parse(kv?.getItem(CHAVE_ETAPAS_MODELOS) ?? '[]');
    if (!Array.isArray(v)) return [];
    return IDS.filter((id) => v.includes(id)) as IdEtapa[];
  } catch { return []; }
}

export function marcarEtapaFeita(kv: KV | undefined, id: IdEtapa): IdEtapa[] {
  const feitas = lerEtapasFeitas(kv);
  const novas = IDS.filter((x) => x === id || feitas.includes(x as IdEtapa)) as IdEtapa[];
  try { kv?.setItem(CHAVE_ETAPAS_MODELOS, JSON.stringify(novas)); } catch { /* aparelho sem armazenamento: segue sem guardar */ }
  return novas;
}

/** localStorage, se houver (modo privado e testes sem DOM ficam sem). */
export function armazenamento(): KV | undefined {
  try { const s = window.localStorage; s.getItem('x'); return s; } catch { return undefined; }
}

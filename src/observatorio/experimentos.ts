/**
 * Os 4 experimentos guiados do Observatório: cada um pede uma previsão, roda a simulação (com semente = rodada) e
 * explica o resultado. Lógica e textos puros; a tela fica em src/ui/observatorio/.
 */
import { fmtNum } from '../aptidao/comum';
import { PARES_AB, type ParAB } from './dadosAB';
import {
  assimetria, faixaCentral, histograma, media, mediasDeAmostras, populacaoAssimetrica, simularEstimativas,
  simularFalsosPositivos, testePermutacao, testeZDuasProporcoes, type Histograma, type ResultadoPermutacao, type ResultadoTesteZ,
} from './simulacao';

export type IdExperimento = 'falsos-positivos' | 'grandes-numeros' | 'limite-central' | 'teste-ab';
export interface OpcaoPrevisao { id: string; texto: string }
export interface DefExperimento { id: IdExperimento; numero: number; titulo: string; resumo: string; pergunta: string; opcoes: OpcaoPrevisao[] }

/** Taxa de aceite usada nas simulações dos experimentos 1 e 2 (perto da média das campanhas do Banco Aurora). */
export const TAXA_BASE = 0.1;
export const CAMPANHAS_SIMULADAS = 1000;
export const TAMANHOS_GRANDES_NUMEROS = [20, 200, 2000] as const;
export const ESTIMATIVAS_POR_TAMANHO = 1000;
export const TAMANHOS_LIMITE_CENTRAL = [1, 5, 30] as const;
export const MEDIAS_SIMULADAS = 2000;
export const EMBARALHAMENTOS = 1000;
/** Tamanho da amostra (clientes por grupo) no controle deslizante do experimento 1. */
export const AMOSTRA_FALSOS = { min: 50, max: 2000, passo: 50, inicial: 500 } as const;

export const pct = (x: number, casas = 1) => `${fmtNum(x * 100, casas)}%`;
export const fmtP = (p: number) => (p < 0.001 ? 'menor que 0,001' : fmtNum(p, 3, true));
const inteiro = (n: number) => fmtNum(n, 0);
const reais = (n: number) => `R$ ${fmtNum(n, 2, true)}`;

export const EXPERIMENTOS: readonly DefExperimento[] = [
  {
    id: 'falsos-positivos', numero: 1, titulo: 'Campanhas que ganham por acaso',
    resumo: 'Falso positivo: o que p < 0,05 quer dizer quando não existe efeito nenhum.',
    pergunta: `Imagine ${inteiro(CAMPANHAS_SIMULADAS)} testes A/B em que as duas versões da campanha são idênticas: os dois grupos têm a mesma taxa de aceite, ${pct(TAXA_BASE, 0)}. Quantos testes você acha que vão parecer ter uma vencedora, com p < 0,05?`,
    opcoes: [
      { id: 'nenhuma', texto: 'Nenhum: sem efeito, o teste não acusa nada' },
      { id: 'cinco', texto: 'Perto de 50 (5%)' },
      { id: 'quarto', texto: 'Perto de 250 (25%)' },
      { id: 'amostra', texto: 'Depende da amostra: com muitos clientes, quase todos' },
    ],
  },
  {
    id: 'grandes-numeros', numero: 2, titulo: 'Quantos clientes bastam?',
    resumo: 'Lei dos grandes números: a estimativa fica mais precisa com a amostra, mas devagar.',
    pergunta: `A taxa de aceite verdadeira é ${pct(TAXA_BASE, 0)}. Você estima essa taxa ${inteiro(ESTIMATIVAS_POR_TAMANHO)} vezes com amostras de 20, 200 e 2.000 clientes. Quando a amostra fica 10 vezes maior, a faixa onde caem 95% das estimativas fica…`,
    opcoes: [
      { id: 'dez', texto: '10 vezes mais estreita' },
      { id: 'dobro', texto: '2 vezes mais estreita' },
      { id: 'raiz', texto: 'Cerca de 3 vezes mais estreita' },
      { id: 'igual', texto: 'Do mesmo tamanho: a amostra não muda a precisão' },
    ],
  },
  {
    id: 'limite-central', numero: 3, titulo: 'Médias viram um sino',
    resumo: 'Teorema central do limite: a média de amostras de valores assimétricos tende ao sino.',
    pergunta: 'Valores de compra no cartão têm muitas compras pequenas e poucas enormes (uma cauda longa à direita). Se você sortear muitas amostras de 30 compras e fizer o histograma das médias, que forma aparece?',
    opcoes: [
      { id: 'cauda', texto: 'A mesma cauda longa à direita das compras' },
      { id: 'plana', texto: 'Uma faixa plana: todas as médias igualmente prováveis' },
      { id: 'picos', texto: 'Dois picos, um de compras pequenas e outro de grandes' },
      { id: 'sino', texto: 'Um sino quase simétrico em volta da média' },
    ],
  },
  {
    id: 'teste-ab', numero: 4, titulo: 'Teste A/B nas ofertas do Banco Aurora',
    resumo: 'Diferença de taxas entre duas campanhas: p-valor por permutação e pelo teste z.',
    pergunta: `Se as duas campanhas convertessem igual, a diferença observada seria só acaso. Embaralhando ${inteiro(EMBARALHAMENTOS)} vezes qual cliente ficou em qual campanha, com que frequência você acha que sai uma diferença tão grande quanto a real?`,
    opcoes: [
      { id: 'raro', texto: 'Quase nunca: menos de 1% das vezes' },
      { id: 'as-vezes', texto: 'De vez em quando: entre 1% e 10% das vezes' },
      { id: 'comum', texto: 'Com frequência: mais de 10% das vezes' },
    ],
  },
];

export const experimento = (id: IdExperimento) => EXPERIMENTOS.find((e) => e.id === id)!;

// ---------- 1. Falsos positivos ----------

export interface ResultadoFalsosTela { n: number; total: number; positivos: number; fracao: number; histograma: Histograma; certa: string }

/** `rodada` é a semente: "Simular de novo" avança a rodada. */
export function rodarFalsos(rodada: number, n: number): ResultadoFalsosTela {
  const r = simularFalsosPositivos(rodada, { repeticoes: CAMPANHAS_SIMULADAS, n, taxa: TAXA_BASE });
  return { n, total: CAMPANHAS_SIMULADAS, positivos: r.positivos, fracao: r.fracao, histograma: histograma(r.pValores, 20, 0, 1), certa: 'cinco' };
}

// ---------- 2. Lei dos grandes números ----------

export interface AmostraEstimativas { n: number; estimativas: number[]; faixa: [number, number]; teorica: number }
export interface ResultadoGrandesNumeros { amostras: AmostraEstimativas[]; certa: string }

export function rodarGrandesNumeros(rodada: number): ResultadoGrandesNumeros {
  const amostras = TAMANHOS_GRANDES_NUMEROS.map((n) => {
    const estimativas = simularEstimativas(rodada, { n, repeticoes: ESTIMATIVAS_POR_TAMANHO, taxa: TAXA_BASE });
    // Largura que a conta prevê: 2 × 1,96 × √(p(1 − p)/n).
    return { n, estimativas, faixa: faixaCentral(estimativas, 0.95), teorica: 2 * 1.96 * Math.sqrt((TAXA_BASE * (1 - TAXA_BASE)) / n) };
  });
  return { amostras, certa: 'raiz' };
}

// ---------- 3. Teorema central do limite ----------

export interface ResultadoLimiteCentral {
  n: number; populacao: number[]; medias: number[]; mediaPopulacao: number; assimetriaPopulacao: number; assimetriaMedias: number;
  histPopulacao: Histograma; histMedias: Histograma; certa: string;
}

const POPULACAO = 20000;
let cachePop: { rodada: number; pop: number[] } | null = null;
function populacao(rodada: number): number[] {
  if (cachePop?.rodada !== rodada) cachePop = { rodada, pop: populacaoAssimetrica(rodada, POPULACAO) };
  return cachePop.pop;
}

export function rodarLimiteCentral(rodada: number, n: number): ResultadoLimiteCentral {
  const pop = populacao(rodada);
  const medias = mediasDeAmostras(rodada, pop, n, MEDIAS_SIMULADAS);
  const ordenada = [...pop].sort((a, b) => a - b);
  const teto = ordenada[Math.floor(0.99 * (ordenada.length - 1))]; // o 1% mais caro fica na última faixa
  return {
    n, populacao: pop, medias, mediaPopulacao: media(pop), assimetriaPopulacao: assimetria(pop), assimetriaMedias: assimetria(medias),
    histPopulacao: histograma(pop, 24, 0, teto), histMedias: histograma(medias, 24, 0, teto), certa: 'sino',
  };
}

// ---------- 4. Teste A/B ----------

export interface ResultadoTesteAB { par: ParAB; z: ResultadoTesteZ; permutacao: ResultadoPermutacao; histograma: Histograma; certa: string }

export function categoriaDoPValor(p: number): 'raro' | 'as-vezes' | 'comum' {
  return p < 0.01 ? 'raro' : p <= 0.1 ? 'as-vezes' : 'comum';
}

export function rodarTesteAB(rodada: number, idPar: string): ResultadoTesteAB {
  const par = PARES_AB.find((p) => p.id === idPar) ?? PARES_AB[0];
  const { a, b } = par;
  const z = testeZDuasProporcoes(a.aceitas, a.ofertas, b.aceitas, b.ofertas);
  const permutacao = testePermutacao(rodada, a.aceitas, a.ofertas, b.aceitas, b.ofertas, EMBARALHAMENTOS);
  const lim = Math.max(Math.abs(z.diferenca) * 1.5, ...permutacao.diferencas.map(Math.abs));
  return { par, z, permutacao, histograma: histograma(permutacao.diferencas, 25, -lim, lim), certa: categoriaDoPValor(permutacao.pValor) };
}

// ---------- Textos depois da simulação ----------

type Resultado = ResultadoFalsosTela | ResultadoGrandesNumeros | ResultadoLimiteCentral | ResultadoTesteAB;

function linhaDaPrevisao(id: IdExperimento, previsao: string, certa: string): string {
  const e = experimento(id);
  const sua = e.opcoes.find((o) => o.id === previsao)?.texto ?? '';
  const boa = e.opcoes.find((o) => o.id === certa)?.texto ?? '';
  return previsao === certa
    ? `Sua previsão: "${sua}". A simulação concorda.`
    : `Sua previsão: "${sua}". A simulação mostra outra coisa: "${boa}". Vale olhar o gráfico com calma antes de seguir.`;
}

/** Parágrafos mostrados depois da simulação: a previsão, o resultado com os números e a explicação. */
export function textosDoExperimento(id: IdExperimento, r: Resultado, previsao: string): string[] {
  const linhas = [linhaDaPrevisao(id, previsao, r.certa)];
  if (id === 'falsos-positivos') {
    const f = r as ResultadoFalsosTela;
    linhas.push(
      `Resultado: ${inteiro(f.positivos)} de ${inteiro(f.total)} testes (${pct(f.fracao)}) deram p < 0,05, com ${inteiro(f.n)} clientes em cada grupo e nenhuma diferença real entre as versões.`,
      'O p-valor responde: se não houvesse efeito, com que frequência um resultado tão extremo apareceria? Quando não há efeito, p < 0,05 acontece em 5% das vezes, por definição. Por isso o histograma dos p-valores fica quase plano: sem efeito, qualquer p-valor é igualmente provável.',
      'Mexa no tamanho da amostra: a fração de falsos positivos continua perto de 5%. Amostra maior não protege contra o acaso; ela ajuda a enxergar efeitos que existem. Se você testar 20 métricas e comemorar a única com p < 0,05, a chance de ser acaso é grande.',
    );
  } else if (id === 'grandes-numeros') {
    const g = r as ResultadoGrandesNumeros;
    for (const a of g.amostras) {
      linhas.push(`Com ${inteiro(a.n)} clientes, 95% das estimativas ficaram entre ${pct(a.faixa[0])} e ${pct(a.faixa[1])} (largura de ${fmtNum((a.faixa[1] - a.faixa[0]) * 100, 1)} pontos percentuais; a conta prevê ${fmtNum(a.teorica * 100, 1)}).`);
    }
    linhas.push(
      'A estimativa se aproxima da taxa verdadeira conforme a amostra cresce (lei dos grandes números), mas o erro cai com a raiz quadrada de n: o erro padrão de uma proporção é √(p(1 − p)/n). Amostra 10 vezes maior deixa a faixa √10 ≈ 3,2 vezes mais estreita.',
      'Na prática: para cortar o erro pela metade, você precisa de 4 vezes mais clientes. Uma taxa calculada com 20 clientes pode sair de 0% a 25% só por sorteio.',
    );
  } else if (id === 'limite-central') {
    const l = r as ResultadoLimiteCentral;
    linhas.push(
      `As compras simuladas têm média de ${reais(l.mediaPopulacao)} e assimetria de ${fmtNum(l.assimetriaPopulacao, 2)} (0 é simétrico; quanto maior, mais longa a cauda à direita). As médias de ${inteiro(MEDIAS_SIMULADAS)} amostras de ${inteiro(l.n)} compra${l.n > 1 ? 's' : ''} têm assimetria de ${fmtNum(l.assimetriaMedias, 2)}.`,
      'Teorema central do limite: a média de muitas observações independentes tende à distribuição normal, mesmo quando os valores originais são assimétricos. Compare 1, 5 e 30 compras por amostra: o sino aparece aos poucos e fica mais estreito, porque o erro padrão da média é o desvio dos valores dividido por √n.',
      'É isso que permite usar a normal no teste z de uma diferença de taxas ou de médias. Com cauda muito longa ou amostra pequena, a aproximação piora: confira com uma simulação antes de confiar.',
    );
  } else {
    const t = r as ResultadoTesteAB;
    const { a, b } = t.par;
    const mesmoLado = (t.permutacao.pValor < 0.05) === (t.z.pValor < 0.05);
    linhas.push(
      `Dados reais da tabela ofertas (base de treino): ${a.nome} teve ${inteiro(a.aceitas)} aceites em ${inteiro(a.ofertas)} clientes (${pct(t.z.p1)}); ${b.nome}, ${inteiro(b.aceitas)} em ${inteiro(b.ofertas)} (${pct(t.z.p2)}). Diferença: ${fmtNum(t.z.diferenca * 100, 1)} pontos percentuais.`,
      `Permutação: em ${inteiro(t.permutacao.extremos)} de ${inteiro(EMBARALHAMENTOS)} embaralhamentos a diferença foi tão grande quanto a real, nos dois sentidos. p-valor da permutação: ${fmtP(t.permutacao.pValor)}.`,
      `Teste z de duas proporções (proporção agrupada de ${pct(t.z.pAgrupada)}, erro padrão de ${fmtNum(t.z.erroPadrao * 100, 2)} pontos): z = ${fmtNum(t.z.z, 2)}, p-valor de ${fmtP(t.z.pValor)}.`,
      mesmoLado
        ? `Os dois métodos ficam do mesmo lado de 0,05. A fórmula do teste z é um atalho para o que o embaralhamento faz na força bruta: a normal aproxima a distribuição das diferenças quando não há efeito.`
        : 'Os dois métodos ficam em lados diferentes de 0,05. Com poucos aceites, a diferença só anda em degraus e a normal suaviza esses degraus: perto do limite, o método muda a conclusão. Um p-valor perto de 0,05 não é veredito; é um pedido de mais dados.',
      'Cuidado com a leitura: estas campanhas não sortearam quem recebeu cada oferta, foram em meses diferentes e oferecem produtos diferentes. O teste diz se a diferença é maior que o acaso costuma produzir, não por que ela aconteceu. Num teste A/B de verdade, o sorteio de quem recebe cada versão é o que permite atribuir a diferença à campanha.',
    );
  }
  return linhas;
}

/** Texto alternativo de um histograma: cada faixa com a sua contagem. */
export function descricaoDoHistograma(h: Histograma, formatar: (x: number) => string): string {
  return `${h.contagens.map((c, i) => `de ${formatar(h.limites[i])} a ${formatar(h.limites[i + 1])}: ${inteiro(c)}`).join('; ')}.`;
}

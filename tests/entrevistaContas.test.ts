/**
 * Contas dos cartões técnicos de ML e crédito (`conferido_por: calculo`): cada número citado no `exemplo` é dado do
 * enunciado (`entradas`) ou é refeito aqui em TypeScript e precisa aparecer no exemplo exatamente como calculado
 * (`contas`: [texto calculado, o que é]). Um número do exemplo que não esteja numa das duas listas falha o teste.
 */
import { describe, expect, it } from 'vitest';
import { cartoesTecnicos } from '../src/selecao/entrevista';
import { fmtNum } from '../src/aptidao/comum';

/** Número pt-BR com casas fixas; sinal de menos tipográfico (−). */
const f = (x: number, casas = 0) => fmtNum(x, casas, true).replace('-', '−');
const pct = (x: number, casas = 1) => `${f(x * 100, casas)}%`;
const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const acumulado = (xs: number[]) => xs.map((_, i) => soma(xs.slice(0, i + 1)) / soma(xs));

interface Contas { entradas: string[]; contas: string[] }

// ------------------------------------------------------------ ML
// Alerta de fraude: 10.000 transações, 50 fraudes; o modelo dispara 300 alertas, 40 deles fraude.
const TOTAL = 10000, FRAUDES = 50, ALERTAS = 300, VP = 40;
const FP = ALERTAS - VP, FN = FRAUDES - VP, VN = TOTAL - FRAUDES - FP;
const precisao = VP / ALERTAS, recall = VP / FRAUDES;

// Modelo B do cartão de custo: 30 fraudes achadas com 60 alarmes falsos. Custos: FN R$ 1.000, FP R$ 10.
const VP_B = 30, FP_B = 60, FN_B = FRAUDES - VP_B, VN_B = TOTAL - FRAUDES - FP_B;
const C_FN = 1000, C_FP = 10;
const custoA = FP * C_FP + FN * C_FN, custoB = FP_B * C_FP + FN_B * C_FN;

// Score em 5 faixas (faixa 1 = pior score).
const MAUS = [40, 25, 15, 12, 8], BONS = [100, 150, 200, 250, 300];
const cm = acumulado(MAUS), cb = acumulado(BONS);
const dist = cm.map((m, i) => m - cb[i]);
const ks = Math.max(...dist), faixaKs = dist.indexOf(ks) + 1;
// AUC por faixas: P(mau em faixa pior que bom) + metade dos empates na mesma faixa.
const pm = MAUS.map((m) => m / soma(MAUS)), pb = BONS.map((b) => b / soma(BONS));
const auc = soma(pm.map((m, i) => m * (soma(pb.slice(i + 1)) + pb[i] / 2)));
const auc3 = Math.round(auc * 1000) / 1000;

// Validação fora do tempo: alvo em 12 meses, dados observados até dez/2024.
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesAno = (m: number) => `${MESES[((m % 12) + 12) % 12]}/${Math.floor(m / 12)}`;
const OBS = 2024 * 12 + 11, JANELA = 12;
const ultimaMadura = OBS - JANELA;

// ------------------------------------------------------------ crédito
const EAD = 10000, PD = 0.05, LGD = 0.6, CONTRATOS = 1000;

const SAFRAS = [
  { safra: 'jan/2024', n: 1000, o30: 40, o90: 20 },
  { safra: 'fev/2024', n: 1200, o30: 54, o90: 30 },
  { safra: 'mar/2024', n: 800, o30: 56, o90: null },
];

const BONS_R = [300, 400, 300], MAUS_R = [60, 30, 10];
const pbR = BONS_R.map((b) => b / soma(BONS_R)), pmR = MAUS_R.map((m) => m / soma(MAUS_R));
const woe = pbR.map((b, i) => Math.log(b / pmR[i]));
const ivTermos = woe.map((w, i) => (pbR[i] - pmR[i]) * w);

const DESENV = [0.2, 0.3, 0.3, 0.2], ATUAL = [0.1, 0.25, 0.35, 0.3];
const psiTermos = ATUAL.map((a, i) => (a - DESENV[i]) * Math.log(a / DESENV[i]));
const psi = soma(psiTermos);

const CONTAS: Record<string, Contas> = {
  'ml-acuracia-classe-rara': {
    entradas: ['10.000', '50', '300', '40'],
    contas: [
      `taxa-base de ${pct(FRAUDES / TOTAL)}`,
      `acerta ${f(TOTAL - FRAUDES)}`,
      `acurácia de ${pct((TOTAL - FRAUDES) / TOTAL)}, recall de ${pct(0, 0)}`,
      `FP = ${f(FP)}, FN = ${f(FN)}, VN = ${f(VN)}`,
      `(${f(VP)} + ${f(VN)}) ÷ ${f(TOTAL)} = ${pct((VP + VN) / TOTAL)}`,
      `pega ${pct(recall, 0)} das fraudes`,
    ],
  },
  'ml-precisao-recall-f1': {
    entradas: ['40', '260', '10', '2', '100', '1'], // 1: do nome F1
    contas: [
      `= ${pct(precisao)}: de cada 100 alertas, cerca de ${f(precisao * 100)} são fraude`,
      `= ${pct(recall, 0)}: o modelo pega ${pct(recall, 0)} das fraudes`,
      `= ${pct((2 * precisao * recall) / (precisao + recall))}`,
      `= ${pct((2 * VP) / (2 * VP + FP + FN))}`,
    ],
  },
  'ml-matriz-confusao-custo': {
    entradas: ['10.000', '50', '1.000', '10', '40', '260', '30', '60'],
    contas: [
      `FN = ${f(FN)} → custo = ${f(FP)} × ${f(C_FP)} + ${f(FN)} × ${f(C_FN)} = R$ ${f(custoA)}; acurácia de ${pct((VP + VN) / TOTAL)}`,
      `FN = ${f(FN_B)} → custo = ${f(FP_B)} × ${f(C_FP)} + ${f(FN_B)} × ${f(C_FN)} = R$ ${f(custoB)}; acurácia de ${pct((VP_B + VN_B) / TOTAL)}`,
      `R$ ${f(custoB - custoA)} mais barato`,
    ],
  },
  'ml-auc-ks-gini': {
    entradas: ['5', '1', '2', '100', '1.000', ...MAUS.map(String), ...BONS.map(String)],
    contas: [
      `Acumulado de maus: ${cm.map((x) => pct(x, 0)).join(', ')}`,
      `de bons: ${cb.map((x) => pct(x, 0)).join(', ')}`,
      `${f(cm[faixaKs - 1] * 100)} − ${f(cb[faixaKs - 1] * 100)} = ${f(ks * 100)} pontos (na faixa ${faixaKs})`,
      `= ${f(auc3, 3)} → Gini = 2 × ${f(auc3, 3)} − 1 = ${f(2 * auc - 1, 2)}`,
    ],
  },
  'ml-out-of-time': {
    entradas: ['2023', '2024', '90', '12'],
    contas: [
      `até ${mesAno(OBS)}`,
      `(${f(JANELA)} meses observados): jan/2023 a ${mesAno(ultimaMadura)}`,
      `teste fora do tempo: out/2023 a ${mesAno(ultimaMadura)}`,
    ],
  },
  'credito-pd-lgd-ead': {
    entradas: ['10.000', '12', '5', '60', '1.000'],
    contas: [
      `EAD × LGD = R$ ${f(EAD * LGD)}`,
      `= ${f(PD, 2)} × ${f(LGD, 2)} × ${f(EAD)} = R$ ${f(PD * LGD * EAD)}`,
      `perda esperada de R$ ${f(PD * LGD * EAD * CONTRATOS)}`,
    ],
  },
  'credito-safra-over': {
    entradas: ['30', '90', '3', '6', '2024', ...SAFRAS.flatMap((s) => [f(s.n), String(s.o30), ...(s.o90 === null ? [] : [String(s.o90)])])],
    contas: [
      ...SAFRAS.map((s) => `${s.safra} · ${f(s.n)} · ${s.o30} (${pct(s.o30 / s.n)})${s.o90 === null ? '' : ` · ${s.o90} (${pct(s.o90 / s.n)})`}`),
      `(${pct(SAFRAS[2].o30 / SAFRAS[2].n)} contra ${pct(SAFRAS[0].o30 / SAFRAS[0].n)} e ${pct(SAFRAS[1].o30 / SAFRAS[1].n)})`,
    ],
  },
  'credito-woe-iv': {
    entradas: ['1.000', '100', ...BONS_R.map(String), ...MAUS_R.map(String)],
    contas: [
      ...['baixa', 'média', 'alta'].map((faixa, i) =>
        `${faixa} · ${BONS_R[i]} · ${MAUS_R[i]} · ${pct(pbR[i], 0)} · ${pct(pmR[i], 0)} · ${f(woe[i], 2)}`),
      `= ${ivTermos.map((t) => f(t, 3)).join(' + ')} = ${f(soma(ivTermos), 2)}`,
    ],
  },
  'credito-psi': {
    entradas: ['1', '2', '3', '4', '0,1', '0,25', ...[...DESENV, ...ATUAL].map((x) => String(Math.round(x * 100)))],
    contas: [
      ...psiTermos.map((t, i) => `${i + 1} · ${pct(DESENV[i], 0)} · ${pct(ATUAL[i], 0)} · ${f(t, 3)}`),
      `PSI = soma = ${f(psi, 3)}`,
    ],
  },
};

const numeros = (s: string) => s.match(/\d+(?:[.,]\d+)*/g) ?? [];

describe('contas dos cartões de ML e crédito', () => {
  const cartoes = cartoesTecnicos();
  const porCalculo = cartoes.filter((c) => c.conferidoPor === 'calculo');

  it('todo cartão com conferido_por: calculo tem as contas aqui, e só eles', () => {
    expect(porCalculo.map((c) => c.id).sort()).toEqual(Object.keys(CONTAS).sort());
  });

  it.each(Object.keys(CONTAS))('%s: cada conta refeita aparece no exemplo', (id) => {
    const c = cartoes.find((x) => x.id === id)!;
    for (const conta of CONTAS[id].contas) expect(c.exemplo, `${id}: falta "${conta}"`).toContain(conta);
  });

  it.each(Object.keys(CONTAS))('%s: todo número do exemplo é entrada ou resultado de uma conta', (id) => {
    const c = cartoes.find((x) => x.id === id)!;
    const conhecidos = new Set([...CONTAS[id].entradas, ...CONTAS[id].contas.flatMap(numeros)]);
    for (const n of numeros(c.exemplo)) expect(conhecidos.has(n), `${id}: número ${n} sem conta nem entrada`).toBe(true);
  });

  it('números-chave dos exemplos', () => {
    expect(pct((VP + VN) / TOTAL)).toBe('97,3%');
    expect(pct(precisao)).toBe('13,3%');
    expect([custoA, custoB]).toEqual([12600, 20600]);
    expect(ks).toBeCloseTo(0.4, 10);
    expect(f(2 * auc - 1, 2)).toBe('0,49');
    expect(PD * LGD * EAD).toBeCloseTo(300, 10);
    expect(f(soma(ivTermos), 2)).toBe('0,46');
    expect(f(psi, 3)).toBe('0,127');
    expect(psi > 0.1 && psi < 0.25).toBe(true); // faixa de "atenção" pela regra de bolso
  });
});

/** Porcentagem: cadeia de aumentos/descontos, p.p. × %, regra de três, juros simples e compostos. */
import { arred, criarRng, escolher, fmtNum, fmtPct, fmtReais, inteiro, montar, type Rascunho, type Rng } from './comum';
import type { Gerador } from './types';

/** Variação total (%) de uma cadeia de variações percentuais: [10, 10] → 21. */
export function variacaoEmCadeia(passos: number[]): number {
  return (passos.reduce((acc, p) => acc * (1 + p / 100), 1) - 1) * 100;
}

const variacaoTexto = (v: number) => {
  const a = arred(v, 4);
  if (a === 0) return 'Sem variação';
  return a > 0 ? `Aumento de ${fmtPct(a)}` : `Queda de ${fmtPct(-a)}`;
};
const fator = (p: number) => fmtNum(arred(1 + p / 100, 6), 4);
/** "1,5 ponto percentual", "2 pontos percentuais" (singular abaixo de 2). */
export const pontosPercentuais = (n: number) => `${fmtNum(n)} ${Math.abs(n) < 2 ? 'ponto percentual' : 'pontos percentuais'}`;
const passoTexto = (p: number) => (p >= 0 ? `sobe ${fmtPct(p)}` : `cai ${fmtPct(-p)}`);

const TEMAS_CADEIA = [
  'A tarifa de um pacote de serviços',
  'O preço de um produto da loja parceira',
  'O saldo médio dos clientes de uma agência',
  'O número de chamados no atendimento',
  'O volume de transações por PIX',
];
const MESES = ['em janeiro', 'em fevereiro', 'em março'];

export function rascCadeia(passos: number[], tema = 0): Rascunho {
  const v = variacaoEmCadeia(passos);
  const soma = passos.reduce((a, b) => a + b, 0);
  const etapas = passos.map((p, i) => `${passoTexto(p)} ${MESES[i]}`);
  const lista = etapas.length === 2 ? `${etapas[0]} e ${etapas[1]}` : `${etapas.slice(0, -1).join(', ')} e ${etapas[etapas.length - 1]}`;
  const certa = variacaoTexto(v);
  const conta = passos.map(fator).join(' × ');
  return {
    enunciado: `${TEMAS_CADEIA[tema % TEMAS_CADEIA.length]} ${lista}. Qual foi a variação total no período?`,
    certa,
    distratores: [
      variacaoTexto(soma), // somar as porcentagens
      variacaoTexto(-v), // sinal trocado
      variacaoTexto(passos[passos.length - 1]), // só a última etapa
      variacaoTexto(v + (v >= 0 ? 1 : -1)),
    ],
    // Se a soma dá o mesmo texto da resposta (ex.: +10% e 0%), a frase do erro clássico se contradiria.
    explicacao: `Porcentagens em cadeia se multiplicam, não se somam: ${conta} = ${fmtNum(arred(1 + v / 100, 6), 4)}. `
      + `Resposta: ${certa}.` + (variacaoTexto(soma) === certa ? '' : ` Somar as porcentagens daria ${fmtPct(soma)}, que é o erro clássico.`),
    reserva: (i) => variacaoTexto(arred(v, 2) + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 2)),
  };
}

/** A taxa foi de `de`% para `para`%: em quantos por cento aumentou? */
export function rascPontoPercentual(de: number, para: number): Rascunho {
  const pp = arred(para - de, 4);
  const rel = arred((pp / de) * 100, 4);
  const certa = fmtPct(rel);
  return {
    enunciado: `A taxa de inadimplência de uma carteira passou de ${fmtPct(de)} para ${fmtPct(para)}. `
      + 'Em quantos por cento a taxa aumentou (variação relativa)?',
    certa,
    distratores: [
      fmtPct(pp), // confundir pontos percentuais com porcentagem
      fmtPct((pp / para) * 100), // dividir pelo valor novo
      fmtPct((para / de) * 100), // razão, sem subtrair 100%
      fmtPct(rel + 10),
    ],
    explicacao: `A taxa subiu ${pontosPercentuais(pp)} (p.p.): ${fmtPct(para)} − ${fmtPct(de)}. `
      + `Em porcentagem, o aumento é ${fmtNum(pp)} ÷ ${fmtNum(de)} = ${fmtNum(rel / 100, 4)}, ou seja, ${certa}. `
      + `Responder ${fmtPct(pp)} confunde p.p. com %.`,
    reserva: (i) => fmtPct(rel + (i + 2) * 5),
  };
}

/** Uma taxa de `de`% aumenta `rel`%: qual a nova taxa? (sentido inverso do p.p.) */
export function rascAumentoDeTaxa(de: number, rel: number): Rascunho {
  const nova = arred(de * (1 + rel / 100), 4);
  const certa = fmtPct(nova);
  return {
    enunciado: `A taxa de aprovação de crédito era ${fmtPct(de)} e aumentou ${fmtPct(rel)}. Qual é a nova taxa?`,
    certa,
    distratores: [
      fmtPct(de + rel), // somar como se fossem p.p.
      fmtPct(arred(de * rel / 100, 4)), // só o aumento
      fmtPct(arred(de + rel / 100, 4)), // somar centésimos
      fmtPct(arred(nova + 1, 4)),
    ],
    explicacao: `Aumentar ${fmtPct(rel)} é multiplicar por ${fator(rel)}: ${fmtPct(de)} × ${fator(rel)} = ${certa}. `
      + `Somar ${pontosPercentuais(rel)} daria ${fmtPct(de + rel)}, que confunde % com p.p.`,
    reserva: (i) => fmtPct(arred(nova + (i + 2) * 0.5, 4)),
  };
}

/** Regra de três. direta: `a` horas → `b` contratos; quantos em `c` horas? inversa: `a` analistas levam `b` dias; e `c` analistas? */
export function rascRegraDeTres(tipo: 'direta' | 'inversa', a: number, b: number, c: number): Rascunho {
  if (tipo === 'direta') {
    const x = (b * c) / a;
    const fx = fmtNum(x);
    return {
      enunciado: `Em ${a} horas, uma equipe confere ${b} contratos. No mesmo ritmo, quantos contratos ela confere em ${c} horas?`,
      certa: fx,
      distratores: [fmtNum(b + (c - a)), fmtNum((b * a) / c), fmtNum(b * c), fmtNum(x + b / a)],
      explicacao: `Grandezas diretamente proporcionais: ${b} ÷ ${a} = ${fmtNum(b / a)} contratos por hora; `
        + `× ${c} horas = ${fx}. Resposta: ${fx}.`,
      reserva: (i) => fmtNum(x + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) * 5),
    };
  }
  const x = (a * b) / c;
  const dias = (n: number) => `${fmtNum(n)} ${n === 1 ? 'dia' : 'dias'}`;
  return {
    enunciado: `${a} analistas levam ${b} dias para revisar uma carteira de contratos. Com ${c} analistas, `
      + 'no mesmo ritmo, quantos dias levariam?',
    certa: dias(x),
    distratores: [dias((b * c) / a), dias(b + (a - c)), dias(b - (a - c)), dias(a * b)],
    explicacao: `Menos gente leva mais tempo (grandezas inversamente proporcionais): o trabalho total é ${a} × ${b} = `
      + `${a * b} analista-dias; ÷ ${c} = ${dias(x)}. Resposta: ${dias(x)}. Fazer regra de três direta daria ${dias((b * c) / a)}.`,
    reserva: (i) => dias(x + i + 2),
  };
}

export function rascJurosSimples(capital: number, taxa: number, meses: number): Rascunho {
  const juros = capital * (taxa / 100) * meses;
  const m = capital + juros;
  const certa = fmtReais(m);
  return {
    enunciado: `${fmtReais(capital)} são aplicados a juros simples de ${fmtPct(taxa)} ao mês por ${meses} meses. `
      + 'Qual é o montante no fim do prazo?',
    certa,
    distratores: [
      fmtReais(capital * (1 + taxa / 100) ** meses), // compostos no lugar de simples
      fmtReais(juros), // só os juros
      fmtReais(capital * (1 + taxa / 100)), // um mês só
      fmtReais(m + capital * (taxa / 100)), // um mês a mais
    ],
    explicacao: `Juros simples incidem sempre sobre o capital: ${fmtReais(capital)} × ${fmtPct(taxa)} × ${meses} = `
      + `${fmtReais(juros)} de juros. Montante: ${fmtReais(capital)} + ${fmtReais(juros)} = ${certa}.`,
    reserva: (i) => fmtReais(m + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) * 50),
  };
}

export function rascJurosCompostos(capital: number, taxa: number, meses: number): Rascunho {
  const m = capital * (1 + taxa / 100) ** meses;
  const certa = fmtReais(m);
  const passos: string[] = [];
  let v = capital;
  for (let i = 0; i < meses; i++) {
    const nv = v * (1 + taxa / 100);
    passos.push(`${fmtReais(v)} × ${fator(taxa)} = ${fmtReais(nv)}`);
    v = nv;
  }
  return {
    enunciado: `${fmtReais(capital)} são aplicados a juros compostos de ${fmtPct(taxa)} ao mês por ${meses} meses. `
      + 'Qual é o montante no fim do prazo?',
    certa,
    distratores: [
      fmtReais(capital * (1 + (taxa / 100) * meses)), // juros simples no lugar de compostos
      fmtReais(capital * (1 + taxa / 100) ** (meses - 1)), // um período a menos
      fmtReais(m - capital), // só os juros
      fmtReais(capital * (1 + taxa / 100) ** (meses + 1)), // um período a mais
    ],
    explicacao: `Nos juros compostos, cada mês rende sobre o saldo do mês anterior: ${passos.join('; ')}. Resposta: ${certa}. `
      + `Com juros simples seriam ${fmtReais(capital * (1 + (taxa / 100) * meses))}.`,
    reserva: (i) => fmtReais(m + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) * 10),
  };
}

const PCTS = [10, 20, 25, 50];

function sortearPP(r: Rng): Rascunho {
  for (;;) {
    const de = escolher(r, [2, 4, 5, 8, 10, 12, 16, 20, 40]);
    const rel = escolher(r, [10, 20, 25, 50, 75, 100]);
    const para = de * (1 + rel / 100);
    if (Number.isInteger(para * 2)) return rascPontoPercentual(de, para);
  }
}

function sortear(r: Rng, d: 1 | 2 | 3): Rascunho {
  const tema = inteiro(r, 0, 99);
  if (d === 1) {
    const t = inteiro(r, 0, 2);
    if (t === 0) return rascCadeia([escolher(r, PCTS), escolher(r, PCTS)], tema);
    if (t === 1) return sortearPP(r);
    const a = inteiro(r, 2, 5);
    let c = inteiro(r, 2, 10);
    if (c === a) c += a;
    return rascRegraDeTres('direta', a, a * inteiro(r, 5, 30), c);
  }
  if (d === 2) {
    const t = inteiro(r, 0, 3);
    if (t === 0) return rascCadeia([escolher(r, PCTS), -escolher(r, PCTS)], tema);
    if (t === 1) return rascAumentoDeTaxa(escolher(r, [2, 4, 5, 8, 10, 12, 20]), escolher(r, [25, 50, 100]));
    if (t === 2) return rascJurosSimples(escolher(r, [1000, 2000, 4000, 5000]), escolher(r, [2, 3, 5]), inteiro(r, 2, 6));
    const a = inteiro(r, 3, 8);
    let c = inteiro(r, 2, 12);
    if (c === a) c += 1;
    return rascRegraDeTres('direta', a, a * inteiro(r, 12, 40), c);
  }
  const t = inteiro(r, 0, 2);
  if (t === 0) {
    const p = [escolher(r, PCTS), -escolher(r, PCTS), escolher(r, PCTS)];
    return rascCadeia(embaralharPassos(r, p), tema);
  }
  if (t === 1) {
    const meses = r() < 0.5 ? 2 : 3;
    const taxa = meses === 2 ? escolher(r, [5, 10, 20]) : escolher(r, [10, 20]);
    return rascJurosCompostos(escolher(r, [1000, 2000, 5000, 10000]), taxa, meses);
  }
  // inversa com resultado inteiro: a × b divisível por c
  for (;;) {
    const a = inteiro(r, 3, 12);
    const b = inteiro(r, 4, 20);
    const c = inteiro(r, 2, 12);
    if (c !== a && (a * b) % c === 0) return rascRegraDeTres('inversa', a, b, c);
  }
}

function embaralharPassos(r: Rng, p: number[]): number[] {
  return r() < 0.5 ? p : [p[1], p[0], p[2]];
}

export const gerar: Gerador = (seed, dificuldade) => {
  const r = criarRng(seed, 0x9c7 + dificuldade);
  return montar('porcentagem', seed, dificuldade, r, sortear(r, dificuldade), dificuldade === 1 ? 4 : 5);
};

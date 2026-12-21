/** Lógica condicional: modus ponens/tollens, falácias, contrapositiva, negação de "todo"/"algum", Wason. */
import { criarRng, escolher, fmtNum, inteiro, maiuscula, montar, type Rascunho, type Rng } from './comum';
import type { Dificuldade, Gerador } from './types';

/** Regra "se p, então q", com as negações escritas à mão (o português não nega por concatenação). */
export interface TemaCond { p: string; naoP: string; q: string; naoQ: string }
/** Sujeito de frases com quantificador ("Todos os contratos foram assinados"). */
export interface TemaQuant { sg: string; pl: string; fem: boolean; verboSg: string; verboPl: string }
/** Fichas da tarefa de Wason: frente (p / não p) e verso (q / não q). */
export interface TemaWason { regra: string; p: string; naoP: string; q: string; naoQ: string }

const COND: TemaCond[] = [
  { p: 'o cliente atrasa a fatura', naoP: 'o cliente não atrasa a fatura', q: 'o score do cliente cai', naoQ: 'o score do cliente não cai' },
  { p: 'a transação passa de R$ 10 mil', naoP: 'a transação não passa de R$ 10 mil', q: 'o gerente precisa autorizar', naoQ: 'o gerente não precisa autorizar' },
  { p: 'a meta do trimestre é batida', naoP: 'a meta do trimestre não é batida', q: 'a equipe recebe bônus', naoQ: 'a equipe não recebe bônus' },
  { p: 'o sistema fica fora do ar', naoP: 'o sistema não fica fora do ar', q: 'os pagamentos atrasam', naoQ: 'os pagamentos não atrasam' },
  { p: 'a conta é salário', naoP: 'a conta não é salário', q: 'a tarifa é isenta', naoQ: 'a tarifa não é isenta' },
  { p: 'o relatório fica pronto até sexta', naoP: 'o relatório não fica pronto até sexta', q: 'a diretoria revisa na segunda', naoQ: 'a diretoria não revisa na segunda' },
  { p: 'o pedido de crédito tem garantia', naoP: 'o pedido de crédito não tem garantia', q: 'a taxa é reduzida', naoQ: 'a taxa não é reduzida' },
];

const QUANT: TemaQuant[] = [
  { sg: 'contrato', pl: 'contratos', fem: false, verboSg: 'foi assinado', verboPl: 'foram assinados' },
  { sg: 'fatura', pl: 'faturas', fem: true, verboSg: 'foi paga', verboPl: 'foram pagas' },
  { sg: 'agência', pl: 'agências', fem: true, verboSg: 'bateu a meta', verboPl: 'bateram a meta' },
  { sg: 'relatório', pl: 'relatórios', fem: false, verboSg: 'foi revisado', verboPl: 'foram revisados' },
  { sg: 'transação', pl: 'transações', fem: true, verboSg: 'foi conferida', verboPl: 'foram conferidas' },
  { sg: 'cliente', pl: 'clientes', fem: false, verboSg: 'recebeu o extrato', verboPl: 'receberam o extrato' },
];

const NADA = 'Nada se pode concluir com certeza.';
const frase = (s: string) => `${maiuscula(s)}.`;
const se = (a: string, b: string) => `Se ${a}, então ${b}.`;

export function rascModus(t: TemaCond, fato: 'p' | 'naoP' | 'q' | 'naoQ'): Rascunho {
  const regra = `Regra da empresa: se ${t.p}, então ${t.q}.`;
  const descumpriu = 'A regra foi descumprida.';
  let certa: string;
  let distratores: string[];
  let porque: string;
  if (fato === 'p') {
    certa = frase(t.q);
    distratores = [frase(t.naoQ), NADA, descumpriu];
    porque = `A condição aconteceu (${t.p}), então a consequência vale (modus ponens).`;
  } else if (fato === 'naoQ') {
    certa = frase(t.naoP);
    distratores = [NADA, frase(t.p), descumpriu];
    porque = `Se ${t.p}, teria de valer "${t.q}"; como ${t.naoQ}, a condição não pode ter acontecido (modus tollens).`;
  } else if (fato === 'q') {
    certa = NADA;
    distratores = [frase(t.p), frase(t.naoP), descumpriu];
    porque = `A regra não diz que "${t.q}" só acontece quando ${t.p}. Concluir "${t.p}" é a falácia de afirmar o consequente.`;
  } else {
    certa = NADA;
    distratores = [frase(t.naoQ), frase(t.q), descumpriu];
    porque = `A regra só fala do que acontece quando ${t.p}. Concluir "${t.naoQ}" é a falácia de negar o antecedente.`;
  }
  return {
    enunciado: `${regra} Hoje, ${t[fato]}. O que se pode concluir com certeza?`,
    certa,
    distratores,
    explicacao: `${porque} Resposta: ${certa}`,
  };
}

export function rascContrapositiva(t: TemaCond): Rascunho {
  const certa = se(t.naoQ, t.naoP);
  return {
    enunciado: `Qual afirmação é equivalente a "Se ${t.p}, então ${t.q}"?`,
    certa,
    distratores: [
      se(t.q, t.p), // recíproca
      se(t.naoP, t.naoQ), // inversa (negar o antecedente)
      se(t.p, t.naoQ),
      `${maiuscula(t.p)} e ${t.naoQ}.`,
    ],
    explicacao: `A contrapositiva troca e nega as duas partes e vale sempre que a original vale: ${certa} `
      + 'A recíproca ("se q, então p") e a inversa ("se não p, então não q") não são equivalentes.',
  };
}

export function rascNegacaoCondicional(t: TemaCond): Rascunho {
  const certa = `${maiuscula(t.p)} e ${t.naoQ}.`;
  return {
    enunciado: `Um auditor quer mostrar que a regra "Se ${t.p}, então ${t.q}" é falsa. Qual é a negação dessa regra?`,
    certa,
    distratores: [
      se(t.p, t.naoQ), // "negar" a consequência mantendo o se-então
      se(t.naoP, t.naoQ),
      `${maiuscula(t.naoP)} e ${t.naoQ}.`,
      `${maiuscula(t.naoP)} e ${t.q}.`,
    ],
    explicacao: `"Se p, então q" só é falsa quando p acontece e q não: ${certa} A negação de um se-então não é outro se-então.`,
  };
}

const artigo = (t: TemaQuant) => ({
  todos: t.fem ? 'Todas as' : 'Todos os',
  um: t.fem ? 'uma' : 'um',
  nenhum: t.fem ? 'Nenhuma' : 'Nenhum',
  algum: t.fem ? 'Alguma' : 'Algum',
  apenas: t.fem ? 'Apenas uma' : 'Apenas um',
});

export function rascNegacaoTodo(t: TemaQuant): Rascunho {
  const a = artigo(t);
  const original = `${a.todos} ${t.pl} ${t.verboPl}`;
  const certa = `Pelo menos ${a.um} ${t.sg} não ${t.verboSg}.`;
  return {
    enunciado: `Qual é a negação de "${original}"?`,
    certa,
    distratores: [
      `${a.nenhum} ${t.sg} ${t.verboSg}.`, // negação forte demais
      `Pelo menos ${a.um} ${t.sg} ${t.verboSg}.`,
      `${a.apenas} ${t.sg} não ${t.verboSg}.`,
      `${t.fem ? 'Algumas' : 'Alguns'} ${t.pl} ${t.verboPl}.`,
    ],
    explicacao: `Para negar "todos", basta um contraexemplo: ${certa} "${a.nenhum} ${t.sg} ${t.verboSg}" é forte demais: `
      + 'também é falso quando só uma parte foi.',
  };
}

export function rascNegacaoAlgum(t: TemaQuant): Rascunho {
  const a = artigo(t);
  const original = `${a.algum} ${t.sg} ${t.verboSg}`;
  const certa = `${a.nenhum} ${t.sg} ${t.verboSg}.`;
  return {
    enunciado: `Qual é a negação de "${original}"?`,
    certa,
    distratores: [
      `Pelo menos ${a.um} ${t.sg} não ${t.verboSg}.`, // negação errada mais comum
      `${a.todos} ${t.pl} ${t.verboPl}.`,
      `${a.apenas} ${t.sg} ${t.verboSg}.`,
    ],
    explicacao: `"${original}" quer dizer "pelo menos ${a.um} ${t.verboSg}". A negação é que ${a.nenhum.toLowerCase()} ${t.verboSg}: ${certa}`,
  };
}

const ficha = (s: string) => `“${s}”`;

export function rascWason(t: TemaWason): Rascunho {
  const certa = `${ficha(t.p)} e ${ficha(t.naoQ)}`;
  const fichas = [t.p, t.naoP, t.q, t.naoQ];
  return {
    enunciado: `Regra: ${t.regra} Cada ficha tem um lado com o dado do registro e outro com a situação. `
      + `Você vê: ${fichas.map(ficha).join(', ')}. Quais fichas você precisa virar, no mínimo, para saber se a regra foi cumprida?`,
    certa,
    distratores: [
      `${ficha(t.p)} e ${ficha(t.q)}`, // procurar confirmação
      `Só ${ficha(t.p)}`,
      `${ficha(t.p)}, ${ficha(t.q)} e ${ficha(t.naoQ)}`,
      'As quatro fichas',
    ],
    explicacao: `Só um caso quebra a regra: o dado que exige (${t.p}) sem a situação exigida (${t.naoQ}). `
      + `Então é preciso virar ${certa}. Virar ${ficha(t.q)} não ajuda: a regra não proíbe essa situação em outros casos.`,
  };
}

function sortearWason(r: Rng): TemaWason {
  const t = inteiro(r, 0, 2);
  if (t === 0) {
    const lim = escolher(r, [5, 10, 20]);
    return {
      regra: `toda transação acima de R$ ${lim} mil precisa de autorização do gerente.`,
      p: `R$ ${fmtNum(lim * 1000 + inteiro(r, 1, 9) * 1000)}`,
      naoP: `R$ ${fmtNum(inteiro(r, 1, lim - 1) * 1000 + inteiro(r, 0, 9) * 100)}`,
      q: 'Autorizada', naoQ: 'Sem autorização',
    };
  }
  if (t === 1) {
    const lim = escolher(r, [400, 500, 600]);
    return {
      regra: `todo empréstimo para score abaixo de ${lim} precisa de garantia.`,
      p: `Score ${lim - inteiro(r, 2, 15) * 10}`,
      naoP: `Score ${lim + inteiro(r, 2, 30) * 10}`,
      q: 'Com garantia', naoQ: 'Sem garantia',
    };
  }
  return {
    regra: 'toda conta empresarial precisa ter CNPJ cadastrado.',
    p: 'Conta empresarial', naoP: 'Conta pessoal', q: 'CNPJ cadastrado', naoQ: 'Sem CNPJ',
  };
}

function sortear(r: Rng, d: Dificuldade): Rascunho {
  const c = escolher(r, COND);
  const qt = escolher(r, QUANT);
  if (d === 1) {
    const t = inteiro(r, 0, 2);
    if (t === 0) return rascModus(c, 'p');
    if (t === 1) return rascModus(c, 'naoQ');
    return rascContrapositiva(c);
  }
  if (d === 2) {
    const t = inteiro(r, 0, 3);
    if (t === 0) return rascModus(c, 'q');
    if (t === 1) return rascModus(c, 'naoP');
    if (t === 2) return rascNegacaoTodo(qt);
    return rascNegacaoAlgum(qt);
  }
  const t = inteiro(r, 0, 2);
  if (t === 0) {
    const w = sortearWason(r);
    return rascWason({ ...w, regra: maiuscula(w.regra) });
  }
  if (t === 1) return rascNegacaoCondicional(c);
  return rascModus(c, escolher(r, ['q', 'naoP'] as const));
}

export const gerar: Gerador = (seed, dificuldade) => {
  const r = criarRng(seed, 0x10c + dificuldade);
  const rasc = sortear(r, dificuldade);
  return montar('logica', seed, dificuldade, r, rasc, rasc.distratores.length >= 4 ? 5 : 4);
};

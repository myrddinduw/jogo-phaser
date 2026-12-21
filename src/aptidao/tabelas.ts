/** Leitura de tabela ou gráfico de barras: crescimento, diferença, participação e média. */
import { arred, criarRng, embaralhar, escolher, fmtNum, fmtPct, inteiro, montar, type Rascunho, type Rng } from './comum';
import type { Dificuldade, Gerador, GraficoBarras, TabelaDados } from './types';

interface Tema { titulo: string; coluna: string; unidade: string; rotulos: string[] }

const TEMAS: Tema[] = [
  { titulo: 'Captação líquida por agência', coluna: 'Agência', unidade: 'R$ mil', rotulos: ['Centro', 'Norte', 'Sul', 'Leste', 'Oeste', 'Paulista'] },
  { titulo: 'Clientes ativos por produto', coluna: 'Produto', unidade: 'mil clientes', rotulos: ['Conta digital', 'Cartão', 'Crédito pessoal', 'Seguro', 'Investimentos', 'Consórcio'] },
  { titulo: 'Chamados atendidos por canal', coluna: 'Canal', unidade: 'chamados', rotulos: ['App', 'Agência', 'Telefone', 'Chat', 'E-mail', 'WhatsApp'] },
  { titulo: 'Contratos fechados por região', coluna: 'Região', unidade: 'contratos', rotulos: ['Sudeste', 'Sul', 'Nordeste', 'Norte', 'Centro-Oeste', 'Exterior'] },
];
const PERIODOS: [string, string][] = [['2025', '2026'], ['1º tri', '2º tri'], ['Jan', 'Fev']];

const n0 = (n: number) => fmtNum(n, 1);
const p1 = (n: number) => fmtPct(arred(n, 4), 1);
const linhaNum = (l: (string | number)[], i: number) => Number(l[i]);

export function rascMaiorCrescimento(tabela: TabelaDados, modo: 'absoluto' | 'percentual'): Rascunho {
  const [, c1, c2] = tabela.colunas;
  const dados = tabela.linhas.map((l) => {
    const a = linhaNum(l, 1);
    const b = linhaNum(l, 2);
    return { nome: String(l[0]), a, b, abs: b - a, pct: ((b - a) / a) * 100 };
  });
  const arg = (f: (d: (typeof dados)[number]) => number) => dados.reduce((m, d) => (f(d) > f(m) ? d : m)).nome;
  const certa = arg(modo === 'absoluto' ? (d) => d.abs : (d) => d.pct);
  const tipicos = modo === 'absoluto' ? [arg((d) => d.b), arg((d) => d.pct)] : [arg((d) => d.abs), arg((d) => d.b)];
  const resto = dados.map((d) => d.nome);
  const detalhe = dados.map((d) => `${d.nome} ${d.abs >= 0 ? '+' : '−'}${n0(Math.abs(d.abs))} (${p1(d.pct)})`).join('; ');
  return {
    enunciado: modo === 'absoluto'
      ? `Qual linha teve o maior crescimento absoluto entre ${c1} e ${c2}?`
      : `Qual linha teve o maior crescimento percentual entre ${c1} e ${c2}?`,
    certa,
    distratores: [...tipicos, ...resto],
    explicacao: `Variação entre ${c1} e ${c2}: ${detalhe}. O maior crescimento ${modo} é de ${certa}.`
      + (modo === 'percentual' ? ' Percentual = (novo − antigo) ÷ antigo; um valor pequeno que dobra cresce mais em % do que um grande que sobe pouco.' : ''),
    tabela,
  };
}

export function rascDiferenca(tabela: TabelaDados, ia: number, ib: number, col: 1 | 2, unidade: string): Rascunho {
  const la = tabela.linhas[ia];
  const lb = tabela.linhas[ib];
  const va = linhaNum(la, col);
  const vb = linhaNum(lb, col);
  const outra = col === 1 ? 2 : 1;
  const x = va - vb;
  return {
    enunciado: `Na coluna ${tabela.colunas[col]}, quanto ${la[0]} teve a mais que ${lb[0]} (em ${unidade})?`,
    certa: n0(x),
    distratores: [n0(linhaNum(la, outra) - linhaNum(lb, outra)), n0(va + vb), n0(linhaNum(la, 2) - linhaNum(la, 1)), n0(x + 10)],
    explicacao: `Na coluna ${tabela.colunas[col]}: ${la[0]} = ${n0(va)} e ${lb[0]} = ${n0(vb)}; ${n0(va)} − ${n0(vb)} = ${n0(x)}. `
      + `Resposta: ${n0(x)}.`,
    reserva: (i) => n0(x + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) * 5),
    tabela,
  };
}

export function rascParticipacao(grafico: GraficoBarras, alvo: number): Rascunho {
  const total = grafico.barras.reduce((s, b) => s + b.valor, 0);
  const b = grafico.barras[alvo];
  const pct = (b.valor / total) * 100;
  const outra = grafico.barras[(alvo + 1) % grafico.barras.length];
  const maior = Math.max(...grafico.barras.map((x) => x.valor));
  const certa = p1(pct);
  return {
    enunciado: `Qual é a participação de ${b.rotulo} no total do gráfico?`,
    certa,
    distratores: [
      p1((b.valor / (total - b.valor)) * 100), // dividir pelo resto, não pelo total
      p1((outra.valor / total) * 100), // ler a barra vizinha
      p1(100 / grafico.barras.length), // supor partes iguais
      p1((b.valor / maior) * 100), // dividir pela maior barra
    ],
    explicacao: `Total = ${grafico.barras.map((x) => n0(x.valor)).join(' + ')} = ${n0(total)}. `
      + `Participação de ${b.rotulo} = ${n0(b.valor)} ÷ ${n0(total)} = ${certa}.`,
    reserva: (i) => p1(pct + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) * 2.5),
    grafico,
  };
}

export function rascMedia(grafico: GraficoBarras): Rascunho {
  const vs = grafico.barras.map((b) => b.valor);
  const soma = vs.reduce((a, b) => a + b, 0);
  const n = vs.length;
  const m = soma / n;
  const ord = [...vs].sort((a, b) => a - b);
  const mediana = n % 2 ? ord[(n - 1) / 2] : (ord[n / 2 - 1] + ord[n / 2]) / 2;
  const certa = n0(m);
  return {
    enunciado: `Qual é a média dos valores do gráfico?`,
    certa,
    distratores: [n0(mediana), n0(soma / (n - 1)), n0((ord[0] + ord[n - 1]) / 2), n0(soma / (n + 1))],
    explicacao: `Média = soma ÷ quantidade = (${vs.map(n0).join(' + ')}) ÷ ${n} = ${n0(soma)} ÷ ${n} = ${certa}. `
      + `A mediana (${n0(mediana)}) é outra medida.`,
    reserva: (i) => n0(m + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1) * 5),
    grafico,
  };
}

/** Tabela de duas colunas com n linhas e um único máximo para os critérios pedidos. */
function sortearTabela(r: Rng, n: number, tema: Tema): TabelaDados {
  const [c1, c2] = escolher(r, PERIODOS);
  const nomes = embaralhar(r, tema.rotulos).slice(0, n);
  for (;;) {
    const linhas = nomes.map((nome) => {
      const a = inteiro(r, 4, 60) * 10;
      const b = a + inteiro(r, -4, 20) * 5;
      return [nome, a, Math.max(b, 10)] as (string | number)[];
    });
    const abs = linhas.map((l) => linhaNum(l, 2) - linhaNum(l, 1));
    const pct = linhas.map((l, i) => abs[i] / linhaNum(l, 1));
    const v2 = linhas.map((l) => linhaNum(l, 2));
    const unico = (xs: number[]) => xs.filter((x) => x === Math.max(...xs)).length === 1;
    const valores = new Set(linhas.flatMap((l) => [l[1], l[2]]));
    // os máximos precisam ser únicos e diferentes entre si (para a pegadinha valer)
    const iAbs = abs.indexOf(Math.max(...abs));
    const iPct = pct.indexOf(Math.max(...pct));
    if (unico(abs) && unico(pct) && unico(v2) && iAbs !== iPct && valores.size === n * 2) return { colunas: [tema.coluna, c1, c2], linhas };
  }
}

function sortearGrafico(r: Rng, n: number, tema: Tema, paraMedia: boolean): GraficoBarras {
  const nomes = embaralhar(r, tema.rotulos).slice(0, n);
  for (;;) {
    let valores: number[];
    if (paraMedia) {
      valores = nomes.map(() => inteiro(r, 2, 60) * 5);
      const resto = valores.reduce((a, b) => a + b, 0) % n;
      valores[n - 1] += n - resto === n ? 0 : n - resto;
    } else {
      const total = escolher(r, [200, 400, 500, 1000].filter((t) => t / 10 >= n * 3));
      valores = nomes.slice(0, -1).map(() => inteiro(r, 2, Math.floor(total / 10 / n) * 2 - 2) * 10);
      valores.push(total - valores.reduce((a, b) => a + b, 0));
    }
    if (new Set(valores).size === n && valores.every((v) => v >= 10)) {
      return { titulo: tema.titulo, unidade: tema.unidade, barras: nomes.map((rotulo, i) => ({ rotulo, valor: valores[i] })) };
    }
  }
}

function sortear(r: Rng, d: Dificuldade): Rascunho {
  const tema = escolher(r, TEMAS);
  const n = d + 3; // 4, 5 ou 6 linhas
  const tipos = d === 1 ? ['diferenca', 'media', 'abs'] : d === 2 ? ['abs', 'participacao', 'media'] : ['pct', 'participacao', 'diferenca'];
  const t = escolher(r, tipos);
  if (t === 'media') return rascMedia(sortearGrafico(r, n, tema, true));
  if (t === 'participacao') return rascParticipacao(sortearGrafico(r, n, tema, false), inteiro(r, 0, n - 1));
  const tabela = sortearTabela(r, n, tema);
  if (t === 'abs') return rascMaiorCrescimento(tabela, 'absoluto');
  if (t === 'pct') return rascMaiorCrescimento(tabela, 'percentual');
  const col = escolher(r, [1, 2] as const);
  const ord = tabela.linhas.map((_, i) => i).sort((a, b) => linhaNum(tabela.linhas[b], col) - linhaNum(tabela.linhas[a], col));
  const ia = ord[inteiro(r, 0, n - 2)];
  const ib = ord[inteiro(r, ord.indexOf(ia) + 1, n - 1)];
  return rascDiferenca(tabela, ia, ib, col, tema.unidade);
}

export const gerar: Gerador = (seed, dificuldade) => {
  const r = criarRng(seed, 0x7ab + dificuldade);
  const rasc = sortear(r, dificuldade);
  const tema = rasc.tabela ? TEMAS.find((t) => t.coluna === rasc.tabela!.colunas[0])! : null;
  const dados = tema ? `Tabela: ${tema.titulo} (${tema.unidade}). ` : `Gráfico: ${rasc.grafico!.titulo} (${rasc.grafico!.unidade}). `;
  return montar('tabelas', seed, dificuldade, r, { ...rasc, enunciado: dados + rasc.enunciado }, dificuldade === 1 ? 4 : 5);
};

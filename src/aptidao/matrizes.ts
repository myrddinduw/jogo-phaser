/**
 * Matrizes de figuras (raciocínio fluido): grade 3×3 com a 9ª célula vazia.
 *
 * Cada célula é primeiro um objeto de atributos (`Celula`: forma, estilo, quantidade, rotação); as regras e os
 * distratores são decididos nesse nível e só no fim viram SVG. Assim os testes conferem a lógica sem olhar o desenho.
 *
 * Segurança do SVG: `figuraSvg` e `opcoesSvg` são montados apenas por este arquivo, a partir de números e de
 * textos fixos daqui (nada vem de quem joga nem de rede). Não há <script>, atributos on*, href/xlink:href nem
 * fontes externas (só a genérica "sans-serif"); os padrões usam `url(#id)` local. Por isso é seguro inserir com
 * `dangerouslySetInnerHTML`. Se algum dia entrar texto de fora aqui, ele precisa ser escapado antes.
 *
 * Acessibilidade: cada estilo combina cor (todas claras, com bom contraste no fundo escuro) com um preenchimento
 * diferente (cheio, vazado, listrado, pontilhado), para que a diferença não dependa só da cor.
 */
import { mulberry32 } from '../data/rng';
import type { Dificuldade, Gerador, Questao } from './types';

export type Forma = 'circulo' | 'quadrado' | 'triangulo' | 'losango' | 'estrela' | 'seta' | 'meialua' | 'gota';

export interface Celula {
  forma: Forma;
  /** Índice em ESTILOS (cor + preenchimento). */
  estilo: number;
  /** Quantidade de figuras iguais na célula (1 a 4). */
  quantidade: number;
  /** Graus no sentido horário (0 = apontando para cima). */
  rotacao: number;
}

export type Atributo = keyof Celula;
export const ATRIBUTOS: readonly Atributo[] = ['forma', 'estilo', 'quantidade', 'rotacao'];

/** latino: cada valor uma vez por linha e por coluna; coluna/linha: constante na coluna/linha;
 * mais1/menos1: a quantidade sobe/desce 1 por coluna; gira: +90° por coluna. */
export type TipoRegra = 'latino' | 'coluna' | 'linha' | 'mais1' | 'menos1' | 'gira';
export interface Regra { atributo: Atributo; tipo: TipoRegra }

export interface ModeloMatriz {
  regras: Regra[];
  /** As 8 células conhecidas, por linha (a 9ª, embaixo à direita, é a pergunta). */
  celulas: Celula[];
  opcoes: Celula[];
  resposta: number;
}

const FORMAS_SIMETRICAS: Forma[] = ['circulo', 'quadrado', 'triangulo', 'losango', 'estrela'];
/** Formas que mudam visivelmente a cada giro de 90°. */
const FORMAS_GIRO: Forma[] = ['triangulo', 'seta', 'meialua', 'gota'];
const QUANTIDADES = [1, 2, 3, 4];
const ROTACOES = [0, 90, 180, 270];

interface Estilo { cor: string; cores: [string, string, string, string]; preench: 'cheio' | 'vazado' | 'listrado' | 'pontilhado' }
export const ESTILOS: Estilo[] = [
  { cor: '#FFD166', cores: ['amarelo', 'amarela', 'amarelos', 'amarelas'], preench: 'cheio' },
  { cor: '#4CC9F0', cores: ['azul', 'azul', 'azuis', 'azuis'], preench: 'vazado' },
  { cor: '#FF7AB6', cores: ['rosa', 'rosa', 'rosa', 'rosa'], preench: 'listrado' },
  { cor: '#7BE495', cores: ['verde', 'verde', 'verdes', 'verdes'], preench: 'pontilhado' },
];

const NOMES: Record<Forma, { s: string; p: string; f: boolean }> = {
  circulo: { s: 'círculo', p: 'círculos', f: false },
  quadrado: { s: 'quadrado', p: 'quadrados', f: false },
  triangulo: { s: 'triângulo', p: 'triângulos', f: false },
  losango: { s: 'losango', p: 'losangos', f: false },
  estrela: { s: 'estrela', p: 'estrelas', f: true },
  seta: { s: 'seta', p: 'setas', f: true },
  meialua: { s: 'meia-lua', p: 'meias-luas', f: true },
  gota: { s: 'gota', p: 'gotas', f: true },
};
const DIRECAO: Record<number, string> = { 0: 'para cima', 90: 'para a direita', 180: 'para baixo', 270: 'para a esquerda' };

// ---------------------------------------------------------------- conferência das regras (nível de atributos)

const valoresDistintos = (xs: unknown[]) => new Set(xs).size === xs.length;

/** Confere uma regra numa grade completa de 9 células (por linha). */
function confereRegra(tipo: TipoRegra | 'constante', v: (string | number)[]): boolean {
  const L = (r: number) => [v[r * 3], v[r * 3 + 1], v[r * 3 + 2]];
  const C = (c: number) => [v[c], v[c + 3], v[c + 6]];
  const linhas = [0, 1, 2].map(L);
  const colunas = [0, 1, 2].map(C);
  switch (tipo) {
    case 'constante':
      return new Set(v).size === 1;
    case 'latino':
      return new Set(v).size === 3 && linhas.every(valoresDistintos) && colunas.every(valoresDistintos);
    case 'coluna':
      return colunas.every((c) => new Set(c).size === 1) && valoresDistintos(colunas.map((c) => c[0]));
    case 'linha':
      return linhas.every((l) => new Set(l).size === 1) && valoresDistintos(linhas.map((l) => l[0]));
    case 'mais1':
    case 'menos1': {
      const passo = tipo === 'mais1' ? 1 : -1;
      return (linhas as number[][]).every((l) => l[1] - l[0] === passo && l[2] - l[1] === passo);
    }
    case 'gira':
      return (linhas as number[][]).every((l) => (l[1] - l[0] + 360) % 360 === 90 && (l[2] - l[1] + 360) % 360 === 90);
  }
}

/** A candidata, posta na 9ª célula, satisfaz todas as regras (e mantém o que é constante)? */
export function satisfaz(m: Pick<ModeloMatriz, 'regras' | 'celulas'>, candidata: Celula): boolean {
  const grade = [...m.celulas, candidata];
  return ATRIBUTOS.every((a) => {
    const regra = m.regras.find((r) => r.atributo === a);
    return confereRegra(regra ? regra.tipo : 'constante', grade.map((c) => c[a]));
  });
}

// ---------------------------------------------------------------- geração

function embaralhar<T>(xs: T[], rnd: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const escolher = <T>(xs: T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];

type Valor = string | number;

export function gerarModelo(seed: number, dificuldade: Dificuldade): ModeloMatriz {
  const rnd = mulberry32((seed * 2654435761 + dificuldade * 97 + 13) >>> 0);
  const atributos = embaralhar([...ATRIBUTOS], rnd).slice(0, dificuldade);
  const comGiro = atributos.includes('rotacao');
  const dominio: Record<Atributo, Valor[]> = {
    forma: comGiro ? FORMAS_GIRO : FORMAS_SIMETRICAS,
    estilo: [0, 1, 2, 3],
    quantidade: QUANTIDADES,
    rotacao: ROTACOES,
  };

  const regras: Regra[] = [];
  // valor de cada atributo por (linha, coluna)
  const valorEm: Partial<Record<Atributo, (r: number, c: number) => Valor>> = {};
  for (const a of ATRIBUTOS) {
    if (!atributos.includes(a)) {
      const fixo: Valor = a === 'rotacao' ? 0 : a === 'quantidade' ? escolher([1, 2, 3], rnd) : escolher(dominio[a], rnd);
      valorEm[a] = () => fixo;
      continue;
    }
    let tipo: TipoRegra;
    if (a === 'rotacao') {
      tipo = 'gira';
      const inicio = [0, 1, 2].map(() => escolher(ROTACOES, rnd));
      valorEm[a] = (r, c) => (inicio[r] + 90 * c) % 360;
    } else if (a === 'quantidade' && rnd() < 0.5) {
      tipo = rnd() < 0.5 ? 'mais1' : 'menos1';
      const inicio = [0, 1, 2].map(() => (tipo === 'mais1' ? escolher([1, 2], rnd) : escolher([3, 4], rnd)));
      const passo = tipo === 'mais1' ? 1 : -1;
      valorEm[a] = (r, c) => inicio[r] + passo * c;
    } else {
      tipo = escolher<TipoRegra>(['latino', 'coluna', 'linha'], rnd);
      const vals = embaralhar(dominio[a], rnd).slice(0, 3);
      const desloc = rnd() < 0.5 ? 1 : 2; // linhas deslocadas para a esquerda ou para a direita
      if (tipo === 'latino') valorEm[a] = (r, c) => vals[(c + desloc * r) % 3];
      else if (tipo === 'coluna') valorEm[a] = (_r, c) => vals[c];
      else valorEm[a] = (r) => vals[r];
    }
    regras.push({ atributo: a, tipo });
  }
  // ordem estável das regras (a da sorte não importa para quem lê)
  regras.sort((x, y) => ATRIBUTOS.indexOf(x.atributo) - ATRIBUTOS.indexOf(y.atributo));

  const celulaEm = (r: number, c: number): Celula => ({
    forma: valorEm.forma!(r, c) as Forma,
    estilo: valorEm.estilo!(r, c) as number,
    quantidade: valorEm.quantidade!(r, c) as number,
    rotacao: valorEm.rotacao!(r, c) as number,
  });
  const celulas: Celula[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (r * 3 + c < 8) celulas.push(celulaEm(r, c));
  const certa = celulaEm(2, 2);

  // Distratores: a resposta com exatamente um atributo trocado (o erro típico).
  const vizinhos = [celulas[6], celulas[7], celulas[2], celulas[5]]; // mesma linha e mesma coluna
  const podeGirar = FORMAS_GIRO.includes(certa.forma);
  const candidatos = (a: Atributo, tipicos: boolean): Valor[] => {
    if (a === 'rotacao' && !podeGirar) return [];
    let vals: Valor[] = tipicos ? vizinhos.map((v) => v[a]) : dominio[a];
    if (a === 'forma' && certa.rotacao !== 0) vals = vals.filter((f) => FORMAS_GIRO.includes(f as Forma));
    return embaralhar([...new Set(vals)].filter((v) => v !== certa[a]), rnd);
  };
  const total = dificuldade === 1 ? 4 : 5;
  const escolhidos: Celula[] = [];
  const usados = new Set<string>();
  const tenta = (a: Atributo, v: Valor) => {
    const k = `${a}=${v}`;
    if (escolhidos.length >= total - 1 || usados.has(k)) return false;
    usados.add(k);
    escolhidos.push({ ...certa, [a]: v });
    return true;
  };
  // 1) um erro típico por regra; 2) mais erros nas regras; 3) quebras do que é constante; 4) qualquer valor.
  for (const r of embaralhar(regras, rnd)) {
    const vs = [...candidatos(r.atributo, true), ...candidatos(r.atributo, false)];
    for (const v of vs) if (tenta(r.atributo, v)) break;
  }
  for (const r of embaralhar(regras, rnd)) for (const v of candidatos(r.atributo, true)) tenta(r.atributo, v);
  const constantes = embaralhar(ATRIBUTOS.filter((a) => !atributos.includes(a)), rnd);
  for (const a of constantes) for (const v of candidatos(a, false).slice(0, 1)) tenta(a, v);
  for (const a of embaralhar([...ATRIBUTOS], rnd)) for (const v of candidatos(a, false)) tenta(a, v);

  const resposta = Math.floor(rnd() * total);
  const opcoes = [...escolhidos];
  opcoes.splice(resposta, 0, certa);
  return { regras, celulas, opcoes, resposta };
}

// ---------------------------------------------------------------- SVG

const FORMA_SVG: Record<Forma, string> = {
  circulo: '<circle r="15"',
  quadrado: '<rect x="-13" y="-13" width="26" height="26"',
  triangulo: '<polygon points="0,-16 15,12 -15,12"',
  losango: '<polygon points="0,-17 15,0 0,17 -15,0"',
  estrela: `<polygon points="${estrela()}"`,
  seta: '<polygon points="0,-17 14,-2 5,-2 5,16 -5,16 -5,-2 -14,-2"',
  meialua: '<path d="M-16 7A16 16 0 0 1 16 7Z"',
  gota: '<path d="M0-17L11-1A13 13 0 1 1-11-1Z"',
};
function estrela(): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 7 : 17;
    const ang = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${Math.round(Math.cos(ang) * r)},${Math.round(Math.sin(ang) * r + 1)}`);
  }
  return pts.join(' ');
}

const POSICOES: [number, number][][] = [
  [],
  [[50, 50]],
  [[29, 50], [71, 50]],
  [[50, 29], [29, 71], [71, 71]],
  [[29, 29], [71, 29], [29, 71], [71, 71]],
];

const FUNDO_CELULA = '#0f1118';
const BORDA_CELULA = '#3a4058';

/** Padrões (listrado/pontilhado) usados por estas células, com ids próprios do SVG. */
function defs(celulas: Celula[], id: string): string {
  const usados = [...new Set(celulas.map((c) => c.estilo))].sort();
  const ps = usados.map((e) => {
    const { cor, preench } = ESTILOS[e];
    if (preench === 'listrado')
      return `<pattern id="${id}p${e}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="${cor}"/></pattern>`;
    if (preench === 'pontilhado')
      return `<pattern id="${id}p${e}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.7" fill="${cor}"/></pattern>`;
    return '';
  });
  const s = ps.join('');
  return s ? `<defs>${s}</defs>` : '';
}

function figuras(c: Celula, x: number, y: number, id: string): string {
  const { cor, preench } = ESTILOS[c.estilo];
  const fill = preench === 'cheio' ? cor : preench === 'vazado' ? 'none' : `url(#${id}p${c.estilo})`;
  const rot = c.rotacao ? ` rotate(${c.rotacao})` : '';
  const formas = POSICOES[c.quantidade]
    .map(([px, py]) => `${FORMA_SVG[c.forma]} transform="translate(${x + px} ${y + py})${rot}"/>`)
    .join('');
  return `<g fill="${fill}" stroke="${cor}">${formas}</g>`;
}

const quadro = (x: number, y: number, extra = '') =>
  `<rect x="${x + 1}" y="${y + 1}" width="98" height="98" rx="8" fill="${FUNDO_CELULA}" stroke="${BORDA_CELULA}" stroke-width="2"${extra}/>`;

function svgGrade(celulas: Celula[], id: string): string {
  const passo = 108;
  let corpo = '';
  celulas.forEach((c, i) => {
    const x = (i % 3) * passo;
    const y = Math.floor(i / 3) * passo;
    corpo += quadro(x, y) + figuras(c, x, y, id);
  });
  const x9 = 2 * passo;
  corpo += quadro(x9, x9, ' stroke-dasharray="6 5"');
  corpo += `<text x="${x9 + 50}" y="${x9 + 67}" text-anchor="middle" font-family="sans-serif" font-size="48" font-weight="700" fill="#e8e9f0">?</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 316 316" width="100%" stroke-width="3" stroke-linejoin="round" role="img" aria-label="Grade de 3 por 3 figuras; a última célula, embaixo à direita, está vazia com um ponto de interrogação.">${defs(celulas, id)}${corpo}</svg>`;
}

function svgOpcao(c: Celula, id: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" stroke-width="3" stroke-linejoin="round" role="img" aria-label="${descrever(c)}">${defs([c], id)}${quadro(0, 0)}${figuras(c, 0, 0, id)}</svg>`;
}

// ---------------------------------------------------------------- textos

const flex = (palavras: [string, string, string, string], fem: boolean, plural: boolean) =>
  palavras[(fem ? 1 : 0) + (plural ? 2 : 0)];
const flexPreench = (p: string, fem: boolean, plural: boolean) => (fem ? p.slice(0, -1) + 'a' : p) + (plural ? 's' : '');

export function descrever(c: Celula): string {
  const n = NOMES[c.forma];
  const plural = c.quantidade > 1;
  const e = ESTILOS[c.estilo];
  let s = `${c.quantidade} ${plural ? n.p : n.s} ${flex(e.cores, n.f, plural)} ${flexPreench(e.preench, n.f, plural)}`;
  if (FORMAS_GIRO.includes(c.forma)) s += `, apontando ${DIRECAO[c.rotacao]}`;
  return s;
}

const nomeEstilo = (e: number) => `${ESTILOS[e].cores[0]} ${ESTILOS[e].preench}`;
const lista = (xs: string[]) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

function textoRegra(r: Regra, grade: Celula[]): string {
  const col = (a: Atributo) => [0, 1, 2].map((c) => grade[c][a]);
  const nomeValor = (a: Atributo, v: Valor) =>
    a === 'forma' ? NOMES[v as Forma].s : a === 'estilo' ? nomeEstilo(v as number) : String(v);
  const oQue = { forma: 'a forma', estilo: 'a cor com o preenchimento', quantidade: 'a quantidade de figuras', rotacao: 'a direção' }[r.atributo];
  const cada = { forma: 'cada forma', estilo: 'cada combinação de cor e preenchimento', quantidade: 'cada quantidade', rotacao: 'cada direção' }[r.atributo];
  const valores = () => [...new Set(grade.map((c) => c[r.atributo]))].map((v) => nomeValor(r.atributo, v));
  switch (r.tipo) {
    case 'latino':
      return `Em cada linha e em cada coluna aparece uma vez ${cada} (${lista(valores())}).`;
    case 'coluna':
      return `Em cada coluna, ${oQue} se repete (${lista(col(r.atributo).map((v) => nomeValor(r.atributo, v)))}, da esquerda para a direita).`;
    case 'linha':
      return `Em cada linha, ${oQue} se repete e muda de uma linha para a outra.`;
    case 'mais1':
      return 'Em cada linha, a quantidade de figuras aumenta 1 de uma coluna para a próxima.';
    case 'menos1':
      return 'Em cada linha, a quantidade de figuras diminui 1 de uma coluna para a próxima.';
    case 'gira':
      return 'Em cada linha, a figura gira 90° no sentido horário de uma coluna para a próxima.';
  }
}

function textoConstantes(regras: Regra[], c: Celula): string {
  const variam = new Set(regras.map((r) => r.atributo));
  const partes: string[] = [];
  if (!variam.has('forma')) partes.push(`a forma (${NOMES[c.forma].s})`);
  if (!variam.has('estilo')) partes.push(`a cor com o preenchimento (${nomeEstilo(c.estilo)})`);
  if (!variam.has('quantidade')) partes.push(`a quantidade (${c.quantidade})`);
  if (!variam.has('rotacao') && FORMAS_GIRO.includes(c.forma)) partes.push(`a direção (${DIRECAO[c.rotacao]})`);
  return partes.length ? ` Não mudam em nenhuma célula: ${lista(partes)}.` : '';
}

const LETRAS = ['A', 'B', 'C', 'D', 'E'];

export const gerar: Gerador = (seed, dificuldade): Questao => {
  const m = gerarModelo(seed, dificuldade);
  const certa = m.opcoes[m.resposta];
  const grade = [...m.celulas, certa];
  const id = `mz${String(seed).replace(/[^0-9a-z]/gi, '_')}d${dificuldade}`;
  const letras = LETRAS.slice(0, m.opcoes.length);
  const explicacao =
    m.regras.map((r) => textoRegra(r, grade)).join(' ') +
    textoConstantes(m.regras, certa) +
    ` Por isso a célula que falta tem ${descrever(certa)}: opção ${letras[m.resposta]}.` +
    ' Cada outra opção quebra uma das regras.';
  return {
    id: `matrizes:${seed}:${dificuldade}`,
    categoria: 'matrizes',
    dificuldade,
    enunciado: 'Qual figura completa a grade? Observe o que muda em cada linha e em cada coluna.',
    figuraSvg: svgGrade(m.celulas, `${id}g`),
    opcoes: letras,
    opcoesSvg: m.opcoes.map((c, i) => svgOpcao(c, `${id}o${i}`)),
    resposta: m.resposta,
    explicacao,
  };
};

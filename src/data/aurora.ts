import { mulberry32 } from './rng';

export type Cell = string | number | boolean | null;
export type ColumnType = 'INTEGER' | 'VARCHAR' | 'DATE' | 'DECIMAL(12,2)' | 'BOOLEAN';
export interface Table {
  name: string;
  columns: { name: string; type: ColumnType }[];
  rows: Cell[][];
}
export type AuroraDb = Table[];

const NOMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Felipe', 'Gabriela', 'Heitor', 'Isabela', 'João', 'Larissa',
  'Marcos', 'Natália', 'Otávio', 'Paula', 'Rafael', 'Sofia', 'Tiago', 'Valéria', 'William', 'Yasmin', 'Lucas',
  'Mariana', 'Pedro', 'Beatriz', 'Gustavo', 'Camila', 'Rodrigo', 'Juliana', 'André'];
const SOBRENOMES = ['Silva', 'Souza', 'Oliveira', 'Santos', 'Lima', 'Pereira', 'Costa', 'Rodrigues', 'Almeida',
  'Nascimento', 'Carvalho', 'Ribeiro', 'Gomes', 'Martins', 'Rocha', "D'Ávila", 'Barbosa', 'Teixeira', 'Moreira', 'Cardoso'];
const CIDADES: [string, string][] = [['São Paulo', 'SP'], ['Campinas', 'SP'], ['Rio de Janeiro', 'RJ'], ['Niterói', 'RJ'],
  ['Belo Horizonte', 'MG'], ['Curitiba', 'PR'], ['Porto Alegre', 'RS'], ['Salvador', 'BA'], ['Recife', 'PE'],
  ['Fortaleza', 'CE'], ['Brasília', 'DF'], ['Manaus', 'AM']];

/** Gera o Banco Aurora (dados 100% sintéticos). A semente muda os valores, nunca o esquema. */
export function generateAurora(seed: number): AuroraDb {
  const rnd = mulberry32(seed);
  const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const chance = (p: number) => rnd() < p;
  const money = (min: number, max: number) => Math.round((min + rnd() * (max - min)) * 100) / 100;
  const date = (y0: number, y1: number) => {
    const y = int(y0, y1), m = int(1, 12), d = int(1, 28);
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };

  // Agências: uma por cidade.
  const agencias: Table = {
    name: 'agencias',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'nome', type: 'VARCHAR' }, { name: 'cidade', type: 'VARCHAR' }, { name: 'uf', type: 'VARCHAR' }],
    rows: CIDADES.map(([c, uf], i) => [i + 1, `Agência ${c}`, c, uf]),
  };

  // Clientes: 294 únicos + 6 duplicados (mesmo CPF e nome, id novo).
  const clientes: Table = {
    name: 'clientes',
    columns: [
      { name: 'id', type: 'INTEGER' }, { name: 'nome', type: 'VARCHAR' }, { name: 'cpf_mascarado', type: 'VARCHAR' },
      { name: 'cidade', type: 'VARCHAR' }, { name: 'uf', type: 'VARCHAR' }, { name: 'data_nascimento', type: 'DATE' },
      { name: 'renda_mensal', type: 'DECIMAL(12,2)' }, { name: 'telefone', type: 'VARCHAR' }, { name: 'email', type: 'VARCHAR' },
      { name: 'segmento', type: 'VARCHAR' }, { name: 'data_cadastro', type: 'DATE' }, { name: 'agencia_id', type: 'INTEGER' },
    ],
    rows: [],
  };
  const usedCpf = new Set<string>();
  const nullTel = new Set<number>(), nullEmail = new Set<number>();
  while (nullTel.size < 30) nullTel.add(int(1, 294));
  while (nullEmail.size < 24) nullEmail.add(int(1, 294));
  const negRenda = new Set<number>(), futuro = new Set<number>();
  while (negRenda.size < 4) negRenda.add(int(1, 294));
  while (futuro.size < 3) { const x = int(1, 294); if (!negRenda.has(x)) futuro.add(x); }
  for (let id = 1; id <= 294; id++) {
    const nome = `${pick(NOMES)} ${pick(SOBRENOMES)}`;
    let cpf: string;
    do cpf = `***.${String(int(0, 999)).padStart(3, '0')}.${String(int(0, 999)).padStart(3, '0')}-**`; while (usedCpf.has(cpf));
    usedCpf.add(cpf);
    const ag = int(1, CIDADES.length);
    const [cidade, uf] = CIDADES[ag - 1];
    const seg = chance(0.08) ? 'private' : chance(0.25) ? 'alta_renda' : 'varejo';
    const renda = seg === 'private' ? money(40000, 150000) : seg === 'alta_renda' ? money(12000, 40000) : money(1412, 12000);
    const user = nome.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(' ', '.');
    clientes.rows.push([
      id, nome, cpf, cidade, uf,
      futuro.has(id) ? date(2031, 2040) : date(1950, 2004),
      negRenda.has(id) ? -money(100, 5000) : renda,
      nullTel.has(id) ? null : `(${int(11, 99)}) 9${int(1000, 9999)}-${int(1000, 9999)}`,
      nullEmail.has(id) ? null : `${user}${id}@email.com`,
      seg, date(2015, 2024), ag,
    ]);
  }
  const dupSrc = new Set<number>();
  for (let k = 0; k < 6; k++) {
    let src: number;
    do src = int(1, 294); while (negRenda.has(src) || futuro.has(src));
    dupSrc.add(src);
    const orig = clientes.rows[src - 1].slice();
    orig[0] = 295 + k;
    orig[10] = date(2023, 2024);
    clientes.rows.push(orig);
  }

  // Contas: 1 ou 2 por cliente.
  const contas: Table = {
    name: 'contas',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'cliente_id', type: 'INTEGER' }, { name: 'tipo', type: 'VARCHAR' },
      { name: 'saldo', type: 'DECIMAL(12,2)' }, { name: 'status', type: 'VARCHAR' }, { name: 'data_abertura', type: 'DATE' }],
    rows: [],
  };
  for (const c of clientes.rows) {
    const n = chance(0.4) ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const status = chance(0.05) ? 'encerrada' : chance(0.04) ? 'bloqueada' : 'ativa';
      contas.rows.push([contas.rows.length + 1, c[0], k === 0 ? 'corrente' : 'poupanca', money(-2000, 80000), status, date(2015, 2024)]);
    }
  }

  const cartoes: Table = {
    name: 'cartoes',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'cliente_id', type: 'INTEGER' }, { name: 'bandeira', type: 'VARCHAR' },
      { name: 'limite', type: 'DECIMAL(12,2)' }, { name: 'status', type: 'VARCHAR' }],
    rows: [],
  };
  for (const c of clientes.rows) {
    const n = chance(0.2) ? 2 : chance(0.85) ? 1 : 0;
    for (let k = 0; k < n; k++) {
      cartoes.rows.push([cartoes.rows.length + 1, c[0], pick(['Visa', 'Mastercard', 'Elo']), money(500, 50000), chance(0.06) ? 'bloqueado' : 'ativo']);
    }
  }

  // Transações em 2024. A cidade costuma ser a do cliente.
  const transacoes: Table = {
    name: 'transacoes',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'conta_id', type: 'INTEGER' }, { name: 'data_transacao', type: 'DATE' },
      { name: 'valor', type: 'DECIMAL(12,2)' }, { name: 'tipo', type: 'VARCHAR' }, { name: 'cidade', type: 'VARCHAR' },
      { name: 'canal', type: 'VARCHAR' }],
    rows: [],
  };
  const cidadeDoCliente = new Map(clientes.rows.map((c) => [c[0], c[3] as string]));
  const contaCidade = contas.rows.map((c) => cidadeDoCliente.get(c[1])!);
  const tipos = ['pix', 'pix', 'pix', 'compra', 'compra', 'saque', 'ted', 'deposito'];
  const canais: Record<string, string[]> = { pix: ['app', 'internet'], compra: ['app', 'internet'], saque: ['caixa_eletronico', 'agencia'],
    ted: ['app', 'internet', 'agencia'], deposito: ['agencia', 'caixa_eletronico'] };
  const usadosSaque = new Set<string>();
  for (let i = 0; i < 5980; i++) {
    const ci = int(0, contas.rows.length - 1);
    const tipo = pick(tipos);
    const data = date(2024, 2024);
    // evita fraudes acidentais: no máximo um saque por conta/dia fora das fraudes plantadas
    if (tipo === 'saque' && usadosSaque.has(`${ci}|${data}`)) continue;
    if (tipo === 'saque') usadosSaque.add(`${ci}|${data}`);
    const cidade = chance(0.93) ? contaCidade[ci] : pick(CIDADES)[0];
    const valor = tipo === 'saque' ? int(2, 100) * 10 : money(5, tipo === 'ted' ? 20000 : 3000);
    transacoes.rows.push([0, contas.rows[ci][0], data, valor, tipo, cidade, pick(canais[tipo])]);
  }
  // Fraudes plantadas: 6 contas com dois saques no mesmo dia em cidades diferentes.
  const fraudadas = new Set<number>();
  while (fraudadas.size < 6) fraudadas.add(int(0, contas.rows.length - 1));
  for (const ci of fraudadas) {
    const data = date(2024, 2024);
    const casa = contaCidade[ci];
    let longe: string;
    do longe = pick(CIDADES)[0]; while (longe === casa);
    transacoes.rows.push([0, contas.rows[ci][0], data, int(30, 100) * 10, 'saque', casa, 'caixa_eletronico']);
    transacoes.rows.push([0, contas.rows[ci][0], data, int(120, 200) * 10, 'saque', longe, 'caixa_eletronico']);
  }
  transacoes.rows.sort((a, b) => String(a[2]).localeCompare(String(b[2])) || Number(a[1]) - Number(b[1]));
  transacoes.rows.forEach((r, i) => (r[0] = i + 1));

  plantarAnomaliasD1(seed, clientes, contas, new Set([...negRenda, ...futuro, ...dupSrc]));
  return [agencias, clientes, contas, cartoes, transacoes];
}

const SEGMENTOS_SUJOS = ['Varejo', 'VAREJO', 'alta renda', 'Alta_Renda', 'privado'];
/** cidade suja → cidade limpa de origem e UF (a UF continua certa). */
const CIDADES_SUJAS: [string, string, string][] = [[' São Paulo', 'São Paulo', 'SP'], ['SAO PAULO', 'São Paulo', 'SP'],
  ['Curitiba ', 'Curitiba', 'PR'], ['rio de janeiro', 'Rio de Janeiro', 'RJ']];

/**
 * Anomalias que o Distrito 1 acha só com WHERE (emenda 20/12): segmento fora do domínio, cidade suja,
 * UF que não bate com a cidade e poupança negativa. Cada uma num cliente diferente, fora dos já anômalos e
 * dos copiados pelos duplicados. Usa um sorteio próprio para não mudar o resto da base. As transações já
 * foram geradas com a cidade limpa.
 */
function plantarAnomaliasD1(seed: number, clientes: Table, contas: Table, ocupados: Set<number>): void {
  const rnd = mulberry32(seed * 7919 + 17);
  const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
  const livre = (filtro: (row: Cell[]) => boolean = () => true): Cell[] => {
    for (;;) {
      const id = int(1, 294);
      const row = clientes.rows[id - 1];
      if (!ocupados.has(id) && filtro(row)) { ocupados.add(id); return row; }
    }
  };
  for (const seg of SEGMENTOS_SUJOS) livre()[9] = seg;
  for (const [suja, limpa, uf] of CIDADES_SUJAS) {
    const row = livre((r) => r[3] === limpa);
    row[3] = suja;
    row[4] = uf;
  }
  const ufs = [...new Set(CIDADES.map(([, uf]) => uf))];
  for (let k = 0; k < 3; k++) {
    const row = livre();
    const outras = ufs.filter((u) => u !== row[4]);
    row[4] = outras[int(0, outras.length - 1)];
  }
  // Poupança não fica negativa: zera o sinal das sorteadas e planta exatamente 3.
  const poupancas = contas.rows.filter((r) => r[2] === 'poupanca');
  for (const r of poupancas) if (Number(r[3]) < 0) r[3] = -Number(r[3]);
  const candidatas = poupancas.filter((r) => !ocupados.has(Number(r[1])) && Number(r[1]) <= 294);
  for (let k = 0; k < 3; k++) {
    const r = candidatas.splice(int(0, candidatas.length - 1), 1)[0];
    ocupados.add(Number(r[1]));
    r[3] = -(int(1000, 150000) / 100);
  }
}

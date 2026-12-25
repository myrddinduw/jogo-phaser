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
  const [campanhas, ofertas] = plantarD2(seed, clientes, contas, transacoes);
  const [estabelecimentos, cartoesTransacoes, liquidacoes] = plantarD3(seed, cartoes);
  return [agencias, clientes, contas, cartoes, transacoes, campanhas, ofertas, estabelecimentos, cartoesTransacoes, liquidacoes];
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

/** Campanha da inversão de Simpson (d2-14, d2-15): a agência converte mais em cada segmento e menos no total. */
export const CAMPANHA_SIMPSON = 5;
/** Campanha minúscula e com taxa alta, que puxa a média das taxas para cima (média de médias). */
export const CAMPANHA_PEQUENA = 6;

/** id, nome, produto, início, fim e chance de aceitar (as campanhas 5 e 6 têm plano próprio). */
const CAMPANHAS: [number, string, string, string, string, number][] = [
  [1, 'Cartão Aurora Mais', 'cartao', '2024-02-01', '2024-03-31', 0.10],
  [2, 'Crédito Pessoal Fácil', 'emprestimo', '2024-03-01', '2024-05-31', 0.06],
  [3, 'Seguro Residencial', 'seguro', '2024-04-01', '2024-06-30', 0.04],
  [4, 'Investe Aurora', 'investimento', '2024-05-01', '2024-07-31', 0.08],
  [CAMPANHA_SIMPSON, 'Cartão Platinum', 'cartao', '2024-06-01', '2024-08-31', 0],
  [CAMPANHA_PEQUENA, 'Consórcio Auto', 'consorcio', '2024-08-01', '2024-08-31', 0],
  [7, 'Portabilidade de Salário', 'conta', '2024-09-01', '2024-10-31', 0.12],
  [8, 'Pix Parcelado', 'emprestimo', '2024-10-01', '2024-12-31', 0.05],
];
/** segmento do cadastro (com as sujeiras do D1) → segmento limpo, que `ofertas` guarda desnormalizado. */
const SEGMENTO_LIMPO: Record<string, string> = { varejo: 'varejo', Varejo: 'varejo', VAREJO: 'varejo',
  alta_renda: 'alta_renda', 'alta renda': 'alta_renda', Alta_Renda: 'alta_renda', private: 'private', privado: 'private' };

/**
 * Ampliação do Distrito 2 (GROUP BY), só por acréscimo e com sorteio próprio, depois de tudo: nenhuma linha,
 * id ou número das tabelas antigas muda.
 * - `campanhas`: 8 campanhas de nomes fixos; só o custo é sorteado.
 * - `ofertas`: uma oferta por cliente (1–294, sem os cadastros duplicados) e campanha, com segmento limpo e canal
 *   desnormalizados (o D2 não usa JOIN). Campanhas 1–4, 7 e 8: 120–260 ofertas, conversão baixa. Campanha 5:
 *   inversão de Simpson (app quase só alta_renda, agência quase só varejo). Campanha 6: 10–14 ofertas, metade
 *   aceitas. Aceitas às vezes sem `valor_contratado` (contrato pendente); recusadas nunca têm valor.
 *   Depois, 4–8 disparos duplicados (cópia de uma oferta com id novo), nunca nas campanhas 5 e 6.
 * - `transacoes`: 5–9 contas com dois saques legítimos no mesmo dia e na mesma cidade (≤ R$ 1.000, em dia sem
 *   outro saque da conta, ids depois do último), para que `HAVING COUNT(*) > 1` não acerte o chefe do D2 por sorte.
 */
function plantarD2(seed: number, clientes: Table, contas: Table, transacoes: Table): [Table, Table] {
  const rnd = mulberry32(seed * 104729 + 23);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const money = (a: number, b: number) => Math.round((a + rnd() * (b - a)) * 100) / 100;
  const dia = (ini: string, fim: string) => {
    const a = Date.parse(ini), b = Date.parse(fim);
    return new Date(a + Math.floor(rnd() * ((b - a) / 864e5 + 1)) * 864e5).toISOString().slice(0, 10);
  };

  const campanhas: Table = {
    name: 'campanhas',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'nome', type: 'VARCHAR' }, { name: 'produto', type: 'VARCHAR' },
      { name: 'data_inicio', type: 'DATE' }, { name: 'data_fim', type: 'DATE' }, { name: 'custo', type: 'DECIMAL(12,2)' }],
    rows: CAMPANHAS.map(([id, nome, produto, ini, fim]) => [id, nome, produto, ini, fim, money(5000, 60000)]),
  };
  const ofertas: Table = {
    name: 'ofertas',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'campanha_id', type: 'INTEGER' }, { name: 'cliente_id', type: 'INTEGER' },
      { name: 'segmento', type: 'VARCHAR' }, { name: 'canal', type: 'VARCHAR' }, { name: 'data_oferta', type: 'DATE' },
      { name: 'aceita', type: 'BOOLEAN' }, { name: 'valor_contratado', type: 'DECIMAL(12,2)' }],
    rows: [],
  };
  const seg = (c: Cell[]) => SEGMENTO_LIMPO[c[9] as string];
  const add = (camp: number, c: Cell[], canal: string, aceita: boolean, ini: string, fim: string) => {
    const valor = aceita ? (rnd() < 0.08 ? null : money(200, 20000)) : null;
    ofertas.rows.push([ofertas.rows.length + 1, camp, c[0], seg(c), canal, dia(ini, fim), aceita, valor]);
  };
  const embaralhados = () => {
    const xs = clientes.rows.slice(0, 294);
    for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
    return xs;
  };
  for (const [id, , , ini, fim, p] of CAMPANHAS) {
    if (id === CAMPANHA_SIMPSON) {
      const xs = embaralhados();
      const alta = xs.filter((c) => seg(c) === 'alta_renda'), varejo = xs.filter((c) => seg(c) === 'varejo');
      const d = seed % 2; // pequena variação entre as sementes
      // [clientes, canal, ofertas, aceitas]: por segmento a agência converte mais; no total, menos.
      const plano: [Cell[][], string, number, number][] = [[alta, 'app', 40 + d * 2, 12 + d], [alta, 'agencia', 8, 3],
        [varejo, 'app', 20, 1], [varejo, 'agencia', 80 - d * 4, 8]];
      for (const [pool, canal, n, ok] of plano) for (let k = 0; k < n; k++) add(id, pool.shift()!, canal, k < ok, ini, fim);
    } else if (id === CAMPANHA_PEQUENA) {
      const n = int(10, 14), ok = Math.ceil(n / 2), xs = embaralhados();
      for (let k = 0; k < n; k++) add(id, xs[k], 'agencia', k < ok, ini, fim);
    } else {
      const n = int(120, 260), xs = embaralhados();
      for (let k = 0; k < n; k++) add(id, xs[k], pick(['app', 'app', 'email', 'sms', 'agencia']), rnd() < p, ini, fim);
    }
  }
  // Disparos duplicados: cópias de ofertas diferentes, fora das campanhas 5 e 6.
  const copiaveis = ofertas.rows.filter((o) => o[1] !== CAMPANHA_SIMPSON && o[1] !== CAMPANHA_PEQUENA);
  const dups = int(4, 8);
  for (let k = 0; k < dups; k++) {
    const o = copiaveis.splice(int(0, copiaveis.length - 1), 1)[0].slice();
    o[0] = ofertas.rows.length + 1;
    ofertas.rows.push(o);
  }

  // Saques legítimos: dois no mesmo dia e na mesma cidade (a do cliente, só cadastros com cidade limpa).
  const cidadesLimpas = new Set(CIDADES.map(([c]) => c));
  const cidadeCli = new Map(clientes.rows.map((c) => [c[0], c[3] as string]));
  const ocupado = new Set(transacoes.rows.filter((r) => r[4] === 'saque').map((r) => `${r[1]}|${r[2]}`));
  let proximo = transacoes.rows.length + 1;
  const pares = int(5, 9);
  for (let n = 0; n < pares;) {
    const conta = pick(contas.rows);
    const d = dia('2024-01-01', '2024-12-28');
    const cidade = cidadeCli.get(conta[1])!;
    if (ocupado.has(`${conta[0]}|${d}`) || !cidadesLimpas.has(cidade)) continue;
    ocupado.add(`${conta[0]}|${d}`);
    for (let k = 0; k < 2; k++) transacoes.rows.push([proximo++, conta[0], d, int(2, 100) * 10, 'saque', cidade, 'caixa_eletronico']);
    n++;
  }
  return [campanhas, ofertas];
}

/** ids dos dois "Posto Estrela" (mesmo nome, cidades diferentes): nome não é chave. */
export const ESTAB_HOMONIMOS = [11, 14];
/** 34 estabelecimentos de nomes e categorias fixos (a posição na lista é o id). */
const ESTABELECIMENTOS: [string, string][] = [
  ['Mercado Bom Dia', 'supermercado'], ['Supermercado Vila Nova', 'supermercado'], ['Atacado Central', 'supermercado'],
  ['Mercadinho da Praça', 'supermercado'], ['Hortifruti Verde', 'supermercado'],
  ['Cantina Bella', 'restaurante'], ['Restaurante Sabor Caseiro', 'restaurante'], ['Lanchonete Avenida', 'restaurante'],
  ['Pizzaria Forno a Lenha', 'restaurante'], ['Padaria Pão Quente', 'restaurante'],
  ['Posto Estrela', 'posto'], ['Posto Rota 10', 'posto'], ['Auto Posto Ponte', 'posto'], ['Posto Estrela', 'posto'],
  ['Farmácia Vida Plena', 'farmacia'], ['Drogaria Bem-Estar', 'farmacia'], ['Drogaria Central', 'farmacia'],
  ['Farmácia Saúde Já', 'farmacia'],
  ['Loja Moda Viva', 'vestuario'], ['Calçados Passo Certo', 'vestuario'], ['Boutique Lírio', 'vestuario'], ['Malharia Serra', 'vestuario'],
  ['Eletro Mais', 'eletronicos'], ['Casa do Celular', 'eletronicos'], ['Info Shop', 'eletronicos'], ['Tecno Center', 'eletronicos'],
  ['Viaje Bem Turismo', 'viagem'], ['Hotel Mirante', 'viagem'], ['Companhia Aérea Horizonte', 'viagem'], ['Pousada Recanto', 'viagem'],
  ['Loja Virtual Clique', 'online'], ['Marketplace Tudo Aqui', 'online'], ['Streaming Cine Casa', 'online'],
  ['App Delivery Rápido', 'online'],
];
/** Faixa de valor (R$) de uma compra em cada categoria. */
const FAIXA_CATEGORIA: Record<string, [number, number]> = { supermercado: [20, 900], restaurante: [15, 300], posto: [50, 400],
  farmacia: [10, 350], vestuario: [40, 1200], eletronicos: [80, 6000], viagem: [150, 5000], online: [10, 1500] };

/**
 * Ampliação do Distrito 3 (JOIN), só com tabelas novas e sorteio próprio, depois de tudo: nenhuma linha das 7
 * tabelas antigas muda (só lê `cartoes`). A ordem dos sorteios abaixo fixa os números do spec §3.
 * - `estabelecimentos`: 34, nomes e categorias fixos, cidade sorteada entre as 12 limpas; os dois "Posto Estrela"
 *   (ids 11 e 14) em cidades diferentes; depois 4–8 estabelecimentos (nunca 11 nem 14) ficam sem nenhuma compra.
 * - `cartoes_transacoes`: 1.000–1.200 compras comuns (valor pela faixa da categoria; acima de R$ 300, 45% em 2–6
 *   parcelas sem passar de 2024-12-31; cartão bloqueado → negada, senão 4% negada); depois 5–9 aprovadas distintas
 *   ficam com `estabelecimento_id` NULL (compra no exterior); depois 3–6 compras aprovadas de cartões órfãos
 *   (`cartao_id` acima do maior id de `cartoes`); depois 4–7 cobranças em duplicidade (cópia de uma aprovada com
 *   estabelecimento, id novo).
 * - `liquidacoes`: uma linha por parcela de toda compra aprovada (negadas não têm), em centavos iguais com o resto na
 *   última, data = compra + 1 + 30 × (parcela − 1). Padrões, em aprovadas comuns (com estabelecimento, não órfãs,
 *   fora das duplicadas e das originais delas): a1 2–3 compras sem liquidação; a2 1–3 parceladas sem a última
 *   parcela; a3 1–2 à vista com a única liquidação cancelada; c 3–6 com a parcela 1 cancelada e reliquidada 2 dias
 *   depois; b 2–4 liquidações de compras que não existem (ids distintos acima do último). a1 + a2 + a3 é o
 *   resultado do chefe do D3 (4–8 compras).
 */
function plantarD3(seed: number, cartoes: Table): [Table, Table, Table] {
  const rnd = mulberry32(seed * 130363 + 31);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const centavos = (a: number, b: number) => Math.round((a + rnd() * (b - a)) * 100);
  const addDias = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  const cidades = CIDADES.map(([c]) => c);

  const estabelecimentos: Table = {
    name: 'estabelecimentos',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'nome', type: 'VARCHAR' }, { name: 'categoria', type: 'VARCHAR' },
      { name: 'cidade', type: 'VARCHAR' }],
    rows: ESTABELECIMENTOS.map(([nome, categoria], i) => [i + 1, nome, categoria, pick(cidades)]),
  };
  const [h1, h2] = ESTAB_HOMONIMOS.map((id) => estabelecimentos.rows[id - 1]);
  while (h2[3] === h1[3]) h2[3] = pick(cidades);
  const semCompra = new Set<number>();
  const nSem = int(4, 8);
  while (semCompra.size < nSem) {
    const id = int(1, ESTABELECIMENTOS.length);
    if (!ESTAB_HOMONIMOS.includes(id)) semCompra.add(id);
  }
  const ativos = estabelecimentos.rows.filter((e) => !semCompra.has(e[0] as number));

  const compras: Table = {
    name: 'cartoes_transacoes',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'cartao_id', type: 'INTEGER' }, { name: 'estabelecimento_id', type: 'INTEGER' },
      { name: 'data_compra', type: 'DATE' }, { name: 'valor', type: 'DECIMAL(12,2)' }, { name: 'parcelas', type: 'INTEGER' },
      { name: 'status', type: 'VARCHAR' }],
    rows: [],
  };
  const valorEmCentavos = new Map<number, number>();
  const dia = () => addDias('2024-01-01', int(0, 362));
  const novaCompra = (cartaoId: number, bloqueado: boolean, e: Cell[], status?: string) => {
    const [lo, hi] = FAIXA_CATEGORIA[e[2] as string];
    const v = centavos(lo, hi);
    const d = dia();
    const mesesAteFim = Math.floor(((Date.parse('2024-12-31') - Date.parse(d)) / 864e5 - 1) / 30) + 1;
    const parcelas = v > 30000 && rnd() < 0.45 ? Math.min(int(2, 6), mesesAteFim) : 1;
    const st = status ?? (bloqueado ? 'negada' : rnd() < 0.04 ? 'negada' : 'aprovada');
    const id = compras.rows.length + 1;
    valorEmCentavos.set(id, v);
    const r: Cell[] = [id, cartaoId, e[0], d, v / 100, parcelas, st];
    compras.rows.push(r);
    return r;
  };
  const n = int(1000, 1200);
  for (let i = 0; i < n; i++) {
    const k = pick(cartoes.rows);
    novaCompra(k[0] as number, k[4] === 'bloqueado', pick(ativos));
  }
  // Compras no exterior: estabelecimento NULL. O sorteio só vê aprovadas ainda com estabelecimento, então são distintas.
  const aprovadasComEstab = () => compras.rows.filter((r) => r[6] === 'aprovada' && r[2] !== null);
  const nNulos = int(5, 9);
  for (let k = 0; k < nNulos; k++) pick(aprovadasComEstab())[2] = null;
  // Cartões órfãos: cartao_id que não existe em `cartoes`.
  const maxCartao = Math.max(...cartoes.rows.map((r) => r[0] as number));
  const orfas = new Set<number>();
  const nOrfas = int(3, 6);
  for (let k = 0; k < nOrfas; k++) orfas.add(novaCompra(maxCartao + int(1, 40), false, pick(ativos), 'aprovada')[0] as number);
  // Cobrança em duplicidade: cópia de uma aprovada com estabelecimento, com id novo.
  const originais = new Set<number>(), copias = new Set<number>();
  const nDups = int(4, 7);
  for (let k = 0; k < nDups; k++) {
    let o: Cell[];
    do o = pick(aprovadasComEstab()); while (originais.has(o[0] as number) || orfas.has(o[0] as number));
    originais.add(o[0] as number);
    const copia = o.slice();
    copia[0] = compras.rows.length + 1;
    valorEmCentavos.set(copia[0] as number, valorEmCentavos.get(o[0] as number)!);
    compras.rows.push(copia);
    copias.add(copia[0] as number);
  }

  const liquidacoes: Table = {
    name: 'liquidacoes',
    columns: [{ name: 'id', type: 'INTEGER' }, { name: 'transacao_id', type: 'INTEGER' }, { name: 'parcela', type: 'INTEGER' },
      { name: 'data_liquidacao', type: 'DATE' }, { name: 'valor', type: 'DECIMAL(12,2)' }, { name: 'status', type: 'VARCHAR' }],
    rows: [],
  };
  const comuns = compras.rows.filter((r) => r[6] === 'aprovada' && r[2] !== null && !orfas.has(r[0] as number)
    && !originais.has(r[0] as number) && !copias.has(r[0] as number));
  const tirar = (f: (r: Cell[]) => boolean) => {
    const r = pick(comuns.filter(f));
    comuns.splice(comuns.indexOf(r), 1);
    return r[0] as number;
  };
  const a1 = new Set<number>(), a2 = new Set<number>(), a3 = new Set<number>(), c = new Set<number>();
  for (let k = int(2, 3); k > 0; k--) a1.add(tirar(() => true));
  for (let k = int(1, 3); k > 0; k--) a2.add(tirar((r) => (r[5] as number) >= 2));
  for (let k = int(1, 2); k > 0; k--) a3.add(tirar((r) => r[5] === 1));
  for (let k = int(3, 6); k > 0; k--) c.add(tirar(() => true));
  const liquidar = (tid: number, parcela: number, data: string, valor: number, status: string) =>
    liquidacoes.rows.push([liquidacoes.rows.length + 1, tid, parcela, data, valor, status]);
  for (const r of compras.rows) {
    const id = r[0] as number;
    if (r[6] !== 'aprovada' || a1.has(id)) continue;
    const parcelas = r[5] as number, v = valorEmCentavos.get(id)!;
    const base = Math.floor(v / parcelas);
    for (let k = 1; k <= parcelas; k++) {
      if (a2.has(id) && k === parcelas) break;
      const vk = (k === parcelas ? v - base * (parcelas - 1) : base) / 100;
      const d = addDias(r[3] as string, 1 + 30 * (k - 1));
      const reliquidada = c.has(id) && k === 1;
      if (reliquidada) liquidar(id, k, d, vk, 'cancelada');
      liquidar(id, k, reliquidada ? addDias(d, 2) : d, vk, a3.has(id) ? 'cancelada' : 'liquidada');
    }
  }
  // Liquidações de compras que não existem.
  const usados = new Set(liquidacoes.rows.map((l) => l[1] as number));
  for (let k = int(2, 4); k > 0; k--) {
    let tid: number;
    do tid = compras.rows.length + int(1, 300); while (usados.has(tid));
    usados.add(tid);
    liquidar(tid, 1, dia(), centavos(20, 900) / 100, 'liquidada');
  }
  return [estabelecimentos, compras, liquidacoes];
}

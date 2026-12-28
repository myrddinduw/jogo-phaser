import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { CAMPANHA_PEQUENA, CAMPANHA_SIMPSON, DATA_CARGA_PIX, ESTAB_HOMONIMOS, generateAurora, type Cell, type Table } from '../src/data/aurora';
import { auroraToSql } from '../src/data/toSql';
import { mulberry32 } from '../src/data/rng';
import { bancoDaSemente } from './node/duckNode';

/**
 * Banco gerado uma vez por semente neste arquivo (gerar custa dezenas de ms e os testes de leitura pediam o mesmo banco
 * dezenas de vezes). Congelado: um teste que tentasse mexer nas linhas falha em vez de contaminar os outros. Os testes de
 * determinismo continuam chamando generateAurora de novo.
 */
const GERADAS = new Map<number, Table[]>();
const gerada = (seed: number): Table[] => {
  let db = GERADAS.get(seed);
  if (!db) {
    db = generateAurora(seed);
    for (const tb of db) { tb.rows.forEach((r) => Object.freeze(r)); Object.freeze(tb.rows); Object.freeze(tb.columns); Object.freeze(tb); }
    Object.freeze(db);
    GERADAS.set(seed, db);
  }
  return db;
};

const t = (name: string, seed = 1): Table => {
  const db = gerada(seed);
  const found = db.find((x) => x.name === name);
  if (!found) throw new Error(`tabela ${name} ausente`);
  return found;
};
const col = (tb: Table, c: string) => tb.columns.findIndex((x) => x.name === c);

describe('rng', () => {
  it('é determinístico e fica em [0,1)', () => {
    const a = mulberry32(7), b = mulberry32(7);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('Banco Aurora', () => {
  it('mesma semente gera o mesmo SQL; sementes diferentes, SQL diferente', () => {
    expect(auroraToSql(generateAurora(1))).toBe(auroraToSql(generateAurora(1)));
    expect(auroraToSql(generateAurora(1))).not.toBe(auroraToSql(generateAurora(2)));
  });

  it('tem as tabelas e volumes esperados', () => {
    expect(t('agencias').rows).toHaveLength(12);
    expect(t('clientes').rows).toHaveLength(300);
    expect(t('contas').rows.length).toBeGreaterThanOrEqual(380);
    expect(t('contas').rows.length).toBeLessThanOrEqual(460);
    expect(t('cartoes').rows.length).toBeGreaterThanOrEqual(300);
    expect(t('cartoes').rows.length).toBeLessThanOrEqual(400);
    expect(t('transacoes').rows.length).toBeGreaterThanOrEqual(5500);
    expect(t('transacoes').rows.length).toBeLessThanOrEqual(6500);
  });

  it.each([1, 2, 3, 4, 5])('planta NULLs e anomalias de cadastro (semente %i)', (seed) => {
    const c = t('clientes', seed);
    const tel = col(c, 'telefone'), email = col(c, 'email'), cpf = col(c, 'cpf_mascarado');
    const renda = col(c, 'renda_mensal'), nasc = col(c, 'data_nascimento');
    const nullTel = c.rows.filter((r) => r[tel] === null).length;
    expect(nullTel).toBeGreaterThanOrEqual(20);
    expect(nullTel).toBeLessThanOrEqual(40);
    expect(c.rows.filter((r) => r[email] === null).length).toBeGreaterThanOrEqual(12);
    const cpfs = c.rows.map((r) => r[cpf]);
    expect(cpfs.length - new Set(cpfs).size).toBe(6);
    expect(c.rows.filter((r) => Number(r[renda]) < 0)).toHaveLength(4);
    expect(c.rows.filter((r) => String(r[nasc]) > '2026-12-31')).toHaveLength(3);
  });

  it.each([1, 2])('planta contas com dois saques no mesmo dia em cidades diferentes (semente %i)', (seed) => {
    const tr = t('transacoes', seed);
    const conta = col(tr, 'conta_id'), data = col(tr, 'data_transacao'), tipo = col(tr, 'tipo'), cidade = col(tr, 'cidade');
    const byKey = new Map<string, Set<unknown>>();
    for (const r of tr.rows) {
      if (r[tipo] !== 'saque') continue;
      const k = `${r[conta]}|${r[data]}`;
      if (!byKey.has(k)) byKey.set(k, new Set());
      byKey.get(k)!.add(r[cidade]);
    }
    const suspeitas = new Set([...byKey].filter(([, s]) => s.size > 1).map(([k]) => k.split('|')[0]));
    expect(suspeitas.size).toBeGreaterThanOrEqual(5);
  });

  it('gera SQL com CREATE TABLE e escapa aspas', () => {
    const sql = auroraToSql([{ name: 'x', columns: [{ name: 'n', type: 'VARCHAR' }], rows: [["D'Ávila"], [null]] }]);
    expect(sql).toContain('CREATE TABLE x (n VARCHAR);');
    expect(sql).toContain("('D''Ávila')");
    expect(sql).toContain('(NULL)');
  });
});

describe('pista do caso-chefe', () => {
  it.each([1, 2])('saques acima de R$ 1.000 são só os plantados (semente %i)', (seed) => {
    const tr = t('transacoes', seed);
    const tipo = col(tr, 'tipo'), valor = col(tr, 'valor');
    const altos = tr.rows.filter((r) => r[tipo] === 'saque' && Number(r[valor]) > 1000);
    expect(altos).toHaveLength(6);
  });
});

describe('anomalias do Distrito 1 (emenda 20/12)', () => {
  const DOMINIO = new Set(['varejo', 'alta_renda', 'private']);
  const UF: Record<string, string> = { 'São Paulo': 'SP', Campinas: 'SP', 'Rio de Janeiro': 'RJ', Niterói: 'RJ',
    'Belo Horizonte': 'MG', Curitiba: 'PR', 'Porto Alegre': 'RS', Salvador: 'BA', Recife: 'PE', Fortaleza: 'CE',
    Brasília: 'DF', Manaus: 'AM' };
  const SUJAS: Record<string, string> = { ' São Paulo': 'SP', 'SAO PAULO': 'SP', 'Curitiba ': 'PR', 'rio de janeiro': 'RJ' };

  /** Para cada cliente, a lista de anomalias que ele tem. */
  const anomalias = (seed: number) => {
    const c = t('clientes', seed);
    const [seg, cid, uf, renda, nasc] = ['segmento', 'cidade', 'uf', 'renda_mensal', 'data_nascimento'].map((n) => col(c, n));
    return c.rows.map((r) => {
      const a: string[] = [];
      if (!DOMINIO.has(String(r[seg]))) a.push('segmento');
      if (!(String(r[cid]) in UF)) a.push('cidade');
      else if (UF[String(r[cid])] !== r[uf]) a.push('uf');
      if (Number(r[renda]) < 0) a.push('renda');
      if (String(r[nasc]) > '2026-12-31') a.push('nascimento');
      return { id: r[0], cpf: r[col(c, 'cpf_mascarado')], a, cidade: String(r[cid]), uf: r[uf], seg: r[seg] };
    });
  };

  it.each([1, 2])('planta 5 segmentos fora do domínio (semente %i)', (seed) => {
    const segs = anomalias(seed).filter((x) => x.a.includes('segmento')).map((x) => x.seg).sort();
    expect(segs).toEqual(['Alta_Renda', 'VAREJO', 'Varejo', 'alta renda', 'privado'].sort());
  });

  it.each([1, 2])('planta 4 cidades sujas com a UF certa (semente %i)', (seed) => {
    const sujas = anomalias(seed).filter((x) => x.a.includes('cidade'));
    expect(sujas.map((x) => x.cidade).sort()).toEqual(Object.keys(SUJAS).sort());
    for (const x of sujas) expect(x.uf).toBe(SUJAS[x.cidade]);
  });

  it.each([1, 2])('planta 3 UFs que não batem com a cidade (semente %i)', (seed) => {
    expect(anomalias(seed).filter((x) => x.a.includes('uf'))).toHaveLength(3);
  });

  it.each([1, 2, 3, 4, 5])('planta exatamente 3 poupanças com saldo negativo (semente %i)', (seed) => {
    const ct = t('contas', seed);
    const neg = ct.rows.filter((r) => r[col(ct, 'tipo')] === 'poupanca' && Number(r[col(ct, 'saldo')]) < 0);
    expect(neg).toHaveLength(3);
  });

  it.each([1, 2])('cada cliente tem no máximo uma anomalia e os duplicados não copiam nenhuma (semente %i)', (seed) => {
    const xs = anomalias(seed);
    for (const x of xs) expect(x.a.length).toBeLessThanOrEqual(1);
    const porCpf = new Map<unknown, typeof xs>();
    for (const x of xs) porCpf.set(x.cpf, [...(porCpf.get(x.cpf) ?? []), x]);
    for (const grupo of porCpf.values()) if (grupo.length > 1) for (const x of grupo) expect(x.a).toEqual([]);
  });

  it.each([1, 2, 3, 4, 5])('poupanças negativas são de clientes sem outra anomalia nem duplicados (semente %i)', (seed) => {
    const xs = anomalias(seed);
    const cpfCount = new Map<unknown, number>();
    for (const x of xs) cpfCount.set(x.cpf, (cpfCount.get(x.cpf) ?? 0) + 1);
    const limpo = new Set(xs.filter((x) => x.a.length === 0 && cpfCount.get(x.cpf) === 1).map((x) => x.id));
    const ct = t('contas', seed);
    for (const r of ct.rows) if (r[col(ct, 'tipo')] === 'poupanca' && Number(r[col(ct, 'saldo')]) < 0) expect(limpo.has(r[1])).toBe(true);
  });
});

describe('ampliação do Distrito 2', () => {
  // Hash do SQL das 5 tabelas antigas antes da ampliação (commit 0fc0bd5) e quantas transações havia.
  const ANTES: Record<number, [number, string]> = {
    1: [5989, '52139eb4b626c206feac82616b442249b695a586cf3f8d5e81def1b3065d4178'],
    2: [5987, '00be4c45046975593678710ec45efe5098787099a5f3300922f6c9a0e4c6696a'],
  };
  // Quantidades definitivas por semente (spec §3).
  const DUPLICADOS: Record<number, number> = { 1: 6, 2: 7 };
  const SEEDS = [1, 2];
  const NOMES_CAMPANHAS = ['Cartão Aurora Mais', 'Crédito Pessoal Fácil', 'Seguro Residencial', 'Investe Aurora',
    'Cartão Platinum', 'Consórcio Auto', 'Portabilidade de Salário', 'Pix Parcelado'];

  const ofertas = (seed: number) => {
    const o = t('ofertas', seed);
    const [id, camp, cli, seg, canal, data, aceita, valor] = ['id', 'campanha_id', 'cliente_id', 'segmento', 'canal',
      'data_oferta', 'aceita', 'valor_contratado'].map((n) => col(o, n));
    return o.rows.map((r) => ({ id: r[id] as number, camp: r[camp] as number, cli: r[cli] as number, seg: r[seg] as string,
      canal: r[canal] as string, data: r[data] as string, aceita: r[aceita] as boolean, valor: r[valor] as number | null }));
  };
  const taxa = (xs: { aceita: boolean }[]) => xs.filter((x) => x.aceita).length / xs.length;

  it.each(SEEDS)('as 5 tabelas antigas não mudam (semente %i)', (seed) => {
    const db = gerada(seed);
    expect(db.slice(0, 5).map((x) => x.name)).toEqual(['agencias', 'clientes', 'contas', 'cartoes', 'transacoes']);
    const [n, hash] = ANTES[seed];
    const antigas = db.slice(0, 5).map((x) => (x.name === 'transacoes' ? { ...x, rows: x.rows.slice(0, n) } : x));
    expect(createHash('sha256').update(auroraToSql(antigas)).digest('hex')).toBe(hash);
    // o que vem depois são só saques novos, com ids em sequência depois do último
    const novas = db[4].rows.slice(n);
    expect(novas.length).toBeGreaterThan(0);
    novas.forEach((r, i) => { expect(r[0]).toBe(n + i + 1); expect(r[4]).toBe('saque'); });
  });

  it('campanhas e ofertas têm o esquema do spec', () => {
    const db = gerada(1);
    expect(db.slice(0, 10).map((x) => x.name)).toEqual(['agencias', 'clientes', 'contas', 'cartoes', 'transacoes', 'campanhas', 'ofertas',
      'estabelecimentos', 'cartoes_transacoes', 'liquidacoes']);
    expect(t('campanhas').columns).toEqual([{ name: 'id', type: 'INTEGER' }, { name: 'nome', type: 'VARCHAR' },
      { name: 'produto', type: 'VARCHAR' }, { name: 'data_inicio', type: 'DATE' }, { name: 'data_fim', type: 'DATE' },
      { name: 'custo', type: 'DECIMAL(12,2)' }]);
    expect(t('ofertas').columns).toEqual([{ name: 'id', type: 'INTEGER' }, { name: 'campanha_id', type: 'INTEGER' },
      { name: 'cliente_id', type: 'INTEGER' }, { name: 'segmento', type: 'VARCHAR' }, { name: 'canal', type: 'VARCHAR' },
      { name: 'data_oferta', type: 'DATE' }, { name: 'aceita', type: 'BOOLEAN' }, { name: 'valor_contratado', type: 'DECIMAL(12,2)' }]);
    expect(CAMPANHA_SIMPSON).toBe(5);
    expect(CAMPANHA_PEQUENA).toBe(6);
  });

  it.each(SEEDS)('8 campanhas e ofertas dentro do período de cada uma (semente %i)', (seed) => {
    const c = t('campanhas', seed);
    expect(c.rows.map((r) => r[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(c.rows.map((r) => r[1])).toEqual(NOMES_CAMPANHAS);
    for (const r of c.rows) expect(['cartao', 'emprestimo', 'seguro', 'investimento', 'consorcio', 'conta']).toContain(r[2]);
    const periodo = new Map(c.rows.map((r) => [r[0], [r[3] as string, r[4] as string]]));
    const os = ofertas(seed);
    expect(os.length).toBeGreaterThanOrEqual(1150);
    expect(os.length).toBeLessThanOrEqual(1300);
    os.forEach((o, i) => {
      expect(o.id).toBe(i + 1);
      const [ini, fim] = periodo.get(o.camp)!;
      expect(o.data >= ini && o.data <= fim).toBe(true);
      expect(['varejo', 'alta_renda', 'private']).toContain(o.seg);
      expect(['app', 'email', 'sms', 'agencia']).toContain(o.canal);
      expect(o.cli).toBeGreaterThanOrEqual(1);
      expect(o.cli).toBeLessThanOrEqual(294);
    });
  });

  it.each(SEEDS)('uma oferta por cliente e campanha, salvo os duplicados (semente %i)', (seed) => {
    const os = ofertas(seed);
    const pares = new Set(os.map((o) => `${o.camp}|${o.cli}`));
    expect(os.length - pares.size).toBe(DUPLICADOS[seed]);
    const porPar = new Map<string, number>();
    for (const o of os) porPar.set(`${o.camp}|${o.cli}`, (porPar.get(`${o.camp}|${o.cli}`) ?? 0) + 1);
    expect(Math.max(...porPar.values())).toBe(2); // cada duplicado é uma cópia de uma oferta diferente
  });

  it.each(SEEDS)('duplicados ficam fora das campanhas 5 e 6 (semente %i)', (seed) => {
    const os = ofertas(seed);
    const vistos = new Set<string>();
    for (const o of os) {
      const k = `${o.camp}|${o.cli}`;
      if (vistos.has(k)) expect([CAMPANHA_SIMPSON, CAMPANHA_PEQUENA]).not.toContain(o.camp);
      vistos.add(k);
    }
  });

  it.each(SEEDS)('Simpson na campanha 5: agência vence em cada segmento e perde no total (semente %i)', (seed) => {
    const c5 = ofertas(seed).filter((o) => o.camp === CAMPANHA_SIMPSON);
    const canal = (xs: typeof c5, c: string) => xs.filter((o) => o.canal === c);
    expect(new Set(c5.map((o) => o.canal))).toEqual(new Set(['app', 'agencia']));
    expect(taxa(canal(c5, 'agencia'))).toBeLessThan(taxa(canal(c5, 'app')));
    const segs = [...new Set(c5.map((o) => o.seg))];
    expect(segs.length).toBeGreaterThanOrEqual(2);
    for (const s of segs) {
      const xs = c5.filter((o) => o.seg === s);
      expect(taxa(canal(xs, 'agencia'))).toBeGreaterThan(taxa(canal(xs, 'app')));
    }
  });

  it('campanha 6 tem menos de 20 ofertas e taxa acima de 40%', () => {
    for (const seed of SEEDS) {
      const c6 = ofertas(seed).filter((o) => o.camp === CAMPANHA_PEQUENA);
      expect(c6.length).toBeGreaterThanOrEqual(10);
      expect(c6.length).toBeLessThan(20);
      expect(taxa(c6)).toBeGreaterThan(0.4);
      // as outras campanhas são grandes e convertem pouco: média das taxas ≠ taxa geral
      for (const id of [1, 2, 3, 4, 7, 8]) {
        const xs = ofertas(seed).filter((o) => o.camp === id);
        expect(xs.length).toBeGreaterThanOrEqual(100);
        expect(taxa(xs)).toBeLessThan(0.2);
      }
    }
  });

  it.each(SEEDS)('há aceitas sem valor_contratado e nenhuma recusada com valor (semente %i)', (seed) => {
    const os = ofertas(seed);
    expect(os.filter((o) => o.aceita && o.valor === null).length).toBeGreaterThan(0);
    expect(os.filter((o) => !o.aceita && o.valor !== null)).toHaveLength(0);
  });

  it.each(SEEDS)('saques legítimos: COUNT(*) > 1 acha mais pares conta/dia que COUNT(DISTINCT cidade) > 1 (semente %i)', (seed) => {
    const tr = t('transacoes', seed);
    const grupos = new Map<string, unknown[]>();
    for (const r of tr.rows) {
      if (r[4] !== 'saque') continue;
      const k = `${r[1]}|${r[2]}`;
      grupos.set(k, [...(grupos.get(k) ?? []), r[5]]);
    }
    const contagem = [...grupos.values()].filter((g) => g.length > 1).length;
    const distintas = [...grupos.values()].filter((g) => new Set(g).size > 1).length;
    expect(distintas).toBe(6);
    expect(contagem - distintas).toBeGreaterThanOrEqual(5);
    expect(contagem - distintas).toBeLessThanOrEqual(9);
    // nenhum grupo com mais de 2 saques
    expect(Math.max(...[...grupos.values()].map((g) => g.length))).toBe(2);
  });
});

describe('ampliação do Distrito 3', () => {
  // Hash do SQL das 7 tabelas de antes do D3 (base 2db1614): o D3 só acrescenta tabelas.
  const ANTES_D3: Record<number, string> = {
    1: 'a40f0b192efa8c665903dc4047384fd7cd7950a7b0c68b3902fb6442d6ff9e41',
    2: 'fad8b59b1b70c639979a2198c7583c37699b4ebd09df0fb9bac0a1411b3fdb4d',
  };
  const SEEDS = [1, 2];
  // Quantidades definitivas por semente (spec §3).
  const Q: Record<number, {
    compras: number; liquidacoes: number; semCompra: number[]; nulos: number; orfas: number[]; dups: [number, number][];
    a1: number[]; a2: number[]; a3: number[]; c: number; b: number;
  }> = {
    1: { compras: 1100, liquidacoes: 1617, semCompra: [1, 13, 16, 17, 20, 33], nulos: 7, orfas: [1093, 1094, 1095],
      dups: [[392, 1099], [457, 1096], [513, 1097], [713, 1098], [759, 1100]],
      a1: [41, 862, 863], a2: [389], a3: [568, 594], c: 4, b: 4 },
    2: { compras: 1127, liquidacoes: 1792, semCompra: [5, 7, 15, 18, 28, 31, 33], nulos: 7, orfas: [1118, 1119, 1120],
      dups: [[99, 1125], [337, 1121], [492, 1126], [572, 1127], [637, 1124], [959, 1122], [1094, 1123]],
      a1: [230, 339], a2: [347, 1013], a3: [526], c: 3, b: 3 },
  };
  type Compra = { id: number; cartao: number; estab: number | null; data: string; valor: number; parcelas: number; status: string };
  type Liq = { id: number; tid: number; parcela: number; data: string; valor: number; status: string };
  const cent = (v: unknown) => Math.round(Number(v) * 100);
  const compras = (seed: number): Compra[] => t('cartoes_transacoes', seed).rows.map((r) => ({ id: r[0] as number,
    cartao: r[1] as number, estab: r[2] as number | null, data: r[3] as string, valor: cent(r[4]), parcelas: r[5] as number,
    status: r[6] as string }));
  const liqs = (seed: number): Liq[] => t('liquidacoes', seed).rows.map((r) => ({ id: r[0] as number, tid: r[1] as number,
    parcela: r[2] as number, data: r[3] as string, valor: cent(r[4]), status: r[5] as string }));
  const addDias = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

  it.each(SEEDS)('as 7 tabelas de antes do D3 não mudam (semente %i)', (seed) => {
    const db = gerada(seed);
    expect(db.slice(0, 7).map((x) => x.name)).toEqual(['agencias', 'clientes', 'contas', 'cartoes', 'transacoes', 'campanhas', 'ofertas']);
    expect(createHash('sha256').update(auroraToSql(db.slice(0, 7))).digest('hex')).toBe(ANTES_D3[seed]);
  });

  it('estabelecimentos, cartoes_transacoes e liquidacoes têm o esquema do spec', () => {
    expect(gerada(1).slice(7, 10).map((x) => x.name)).toEqual(['estabelecimentos', 'cartoes_transacoes', 'liquidacoes']);
    expect(t('estabelecimentos').columns).toEqual([{ name: 'id', type: 'INTEGER' }, { name: 'nome', type: 'VARCHAR' },
      { name: 'categoria', type: 'VARCHAR' }, { name: 'cidade', type: 'VARCHAR' }]);
    expect(t('cartoes_transacoes').columns).toEqual([{ name: 'id', type: 'INTEGER' }, { name: 'cartao_id', type: 'INTEGER' },
      { name: 'estabelecimento_id', type: 'INTEGER' }, { name: 'data_compra', type: 'DATE' }, { name: 'valor', type: 'DECIMAL(12,2)' },
      { name: 'parcelas', type: 'INTEGER' }, { name: 'status', type: 'VARCHAR' }]);
    expect(t('liquidacoes').columns).toEqual([{ name: 'id', type: 'INTEGER' }, { name: 'transacao_id', type: 'INTEGER' },
      { name: 'parcela', type: 'INTEGER' }, { name: 'data_liquidacao', type: 'DATE' }, { name: 'valor', type: 'DECIMAL(12,2)' },
      { name: 'status', type: 'VARCHAR' }]);
    expect(ESTAB_HOMONIMOS).toEqual([11, 14]);
    // ids em sequência a partir de 1
    for (const nome of ['estabelecimentos', 'cartoes_transacoes', 'liquidacoes']) t(nome).rows.forEach((r, i) => expect(r[0]).toBe(i + 1));
  });

  it.each([[6, 1], [7, 2]])('34 estabelecimentos, dois Posto Estrela em cidades diferentes e %i sem compra (semente %i)', (n, seed) => {
    const e = t('estabelecimentos', seed);
    expect(e.rows).toHaveLength(34);
    const cats = new Map<string, number>();
    for (const r of e.rows) cats.set(r[2] as string, (cats.get(r[2] as string) ?? 0) + 1);
    expect([...cats.keys()].sort()).toEqual(['eletronicos', 'farmacia', 'online', 'posto', 'restaurante', 'supermercado', 'vestuario', 'viagem']);
    for (const k of cats.values()) { expect(k).toBeGreaterThanOrEqual(4); expect(k).toBeLessThanOrEqual(5); }
    const cidades = new Set(t('clientes', seed).rows.map((r) => r[3]));
    for (const r of e.rows) expect(cidades.has(r[3])).toBe(true);
    const estrela = e.rows.filter((r) => r[1] === 'Posto Estrela');
    expect(estrela.map((r) => r[0])).toEqual(ESTAB_HOMONIMOS);
    expect(estrela[0][3]).not.toBe(estrela[1][3]);
    expect(new Set(e.rows.map((r) => r[1])).size).toBe(33); // o único nome repetido é o Posto Estrela
    const usados = new Set(compras(seed).map((c) => c.estab));
    const sem = e.rows.map((r) => r[0] as number).filter((id) => !usados.has(id));
    expect(sem).toHaveLength(n);
    expect(sem).toEqual(Q[seed].semCompra);
    for (const id of ESTAB_HOMONIMOS) expect(sem).not.toContain(id);
  });

  it.each([[7, 3, 5, 1], [7, 3, 7, 2]])('compras: %i com estabelecimento NULL, %i de cartões órfãos e %i cobranças em duplicidade (semente %i)',
    (nNulos, nOrfas, nDups, seed) => {
      const cs = compras(seed);
      expect(cs).toHaveLength(Q[seed].compras);
      const nulos = cs.filter((c) => c.estab === null);
      expect(nulos).toHaveLength(nNulos);
      expect(nNulos).toBe(Q[seed].nulos);
      for (const c of nulos) expect(c.status).toBe('aprovada');
      const cartoes = t('cartoes', seed);
      const ids = new Set(cartoes.rows.map((r) => r[0]));
      const orfas = cs.filter((c) => !ids.has(c.cartao));
      expect(orfas.map((c) => c.id)).toEqual(Q[seed].orfas);
      expect(orfas).toHaveLength(nOrfas);
      const maxCartao = Math.max(...cartoes.rows.map((r) => r[0] as number));
      for (const c of orfas) { expect(c.status).toBe('aprovada'); expect(c.estab).not.toBeNull(); expect(c.cartao).toBeGreaterThan(maxCartao); }
      // duplicada = mesma linha (tudo menos o id) com id novo, no fim da tabela
      const chave = (c: Compra) => JSON.stringify([c.cartao, c.estab, c.data, c.valor, c.parcelas, c.status]);
      const primeiro = new Map<string, number>();
      const dups: [number, number][] = [];
      for (const c of cs) { const k = chave(c); if (primeiro.has(k)) dups.push([primeiro.get(k)!, c.id]); else primeiro.set(k, c.id); }
      dups.sort((a, b) => a[0] - b[0]);
      expect(dups).toEqual(Q[seed].dups);
      expect(dups).toHaveLength(nDups);
      for (const [o, cp] of dups) {
        expect(cs[o - 1].status).toBe('aprovada');
        expect(cs[o - 1].estab).not.toBeNull();
        expect(cp).toBeGreaterThan(Q[seed].compras - nDups);
      }
      // cartão bloqueado nunca tem compra aprovada
      const bloq = new Set(cartoes.rows.filter((r) => r[4] === 'bloqueado').map((r) => r[0]));
      for (const c of cs) if (bloq.has(c.cartao)) expect(c.status).toBe('negada');
    });

  it.each(SEEDS)('liquidações: parcelas somam o valor da compra, salvo os padrões a1/a2/a3/c (semente %i)', (seed) => {
    const cs = compras(seed), ls = liqs(seed), q = Q[seed];
    expect(ls).toHaveLength(q.liquidacoes);
    const porCompra = new Map<number, Liq[]>();
    for (const l of ls) porCompra.set(l.tid, [...(porCompra.get(l.tid) ?? []), l]);
    const idsCompra = new Set(cs.map((c) => c.id));
    // b: liquidações de compra que não existe (transacao_id distintos, acima do último id)
    const b = ls.filter((l) => !idsCompra.has(l.tid));
    expect(b).toHaveLength(q.b);
    expect(new Set(b.map((l) => l.tid)).size).toBe(q.b);
    for (const l of b) expect(l.tid).toBeGreaterThan(q.compras);
    const a1: number[] = [], a2: number[] = [], a3: number[] = [], c: number[] = [];
    for (const compra of cs) {
      const xs = porCompra.get(compra.id) ?? [];
      if (compra.status === 'negada') { expect(xs).toHaveLength(0); continue; }
      if (xs.length === 0) { a1.push(compra.id); continue; }
      const liquidadas = xs.filter((l) => l.status === 'liquidada');
      const canceladas = xs.filter((l) => l.status === 'cancelada');
      if (liquidadas.length === 0) { a3.push(compra.id); expect(compra.parcelas).toBe(1); expect(xs).toHaveLength(1); continue; }
      if (canceladas.length > 0) {
        // c: parcela 1 cancelada e reliquidada 2 dias depois, com o mesmo valor
        c.push(compra.id);
        expect(canceladas).toHaveLength(1);
        expect(canceladas[0].parcela).toBe(1);
        const re = liquidadas.find((l) => l.parcela === 1)!;
        expect(re.data).toBe(addDias(canceladas[0].data, 2));
        expect(re.valor).toBe(canceladas[0].valor);
      }
      const parcelas = liquidadas.map((l) => l.parcela).sort((x, y) => x - y);
      const soma = liquidadas.reduce((s, l) => s + l.valor, 0);
      if (parcelas.length < compra.parcelas) {
        a2.push(compra.id);
        expect(parcelas).toEqual(Array.from({ length: compra.parcelas - 1 }, (_, i) => i + 1));
        expect(soma).toBeLessThan(compra.valor);
        continue;
      }
      expect(parcelas).toEqual(Array.from({ length: compra.parcelas }, (_, i) => i + 1));
      expect(soma).toBe(compra.valor);
      // parcelas iguais em centavos; a última leva o resto
      const base = Math.floor(compra.valor / compra.parcelas);
      for (const l of liquidadas) if (l.parcela < compra.parcelas) expect(l.valor).toBe(base);
      for (const l of liquidadas) if (l.status === 'liquidada' && !c.includes(compra.id)) expect(l.data).toBe(addDias(compra.data, 1 + 30 * (l.parcela - 1)));
    }
    expect(a1).toEqual(q.a1);
    expect(a2).toEqual(q.a2);
    expect(a3).toEqual(q.a3);
    expect(c).toHaveLength(q.c);
    expect(a1.length + a2.length + a3.length).toBeGreaterThanOrEqual(4);
    expect(a1.length + a2.length + a3.length).toBeLessThanOrEqual(8);
    // os padrões ficam em compras comuns (com estabelecimento, não órfãs, fora das duplicadas)
    const especiais = new Set([...q.orfas, ...q.dups.flat()]);
    for (const id of [...a1, ...a2, ...a3, ...c]) {
      expect(especiais.has(id)).toBe(false);
      expect(cs[id - 1].estab).not.toBeNull();
    }
  });

  it('datas: compras até 2024-12-28 e liquidações até 2024-12-31', () => {
    for (const seed of SEEDS) {
      for (const c of compras(seed)) { expect(c.data >= '2024-01-01').toBe(true); expect(c.data <= '2024-12-28').toBe(true); }
      for (const l of liqs(seed)) { expect(l.data >= '2024-01-02').toBe(true); expect(l.data <= '2024-12-31').toBe(true); }
    }
  });

  describe('chefe (SQL)', () => {
    const CHEFE = `SELECT t.id, t.valor, COALESCE(SUM(l.valor), 0) AS liquidado
      FROM cartoes_transacoes t
      LEFT JOIN liquidacoes l ON l.transacao_id = t.id AND l.status = 'liquidada'
      WHERE t.status = 'aprovada'
      GROUP BY t.id, t.valor
      HAVING COALESCE(SUM(l.valor), 0) <> t.valor
      ORDER BY t.id`;
    const ARMADILHAS: Record<string, [string, number, number]> = {
      where: [`SELECT t.id FROM cartoes_transacoes t LEFT JOIN liquidacoes l ON l.transacao_id = t.id
        WHERE t.status = 'aprovada' AND l.status = 'liquidada' GROUP BY t.id, t.valor
        HAVING COALESCE(SUM(l.valor), 0) <> t.valor ORDER BY t.id`, 1, 2],
      inner: [`SELECT t.id FROM cartoes_transacoes t JOIN liquidacoes l ON l.transacao_id = t.id AND l.status = 'liquidada'
        WHERE t.status = 'aprovada' GROUP BY t.id, t.valor HAVING COALESCE(SUM(l.valor), 0) <> t.valor ORDER BY t.id`, 1, 2],
      semCoalesce: [`SELECT t.id FROM cartoes_transacoes t LEFT JOIN liquidacoes l ON l.transacao_id = t.id AND l.status = 'liquidada'
        WHERE t.status = 'aprovada' GROUP BY t.id, t.valor HAVING SUM(l.valor) <> t.valor ORDER BY t.id`, 1, 2],
      somaInflada: [`SELECT t.id FROM cartoes_transacoes t LEFT JOIN liquidacoes l ON l.transacao_id = t.id AND l.status = 'liquidada'
        WHERE t.status = 'aprovada' GROUP BY t.id HAVING COALESCE(SUM(l.valor), 0) <> SUM(t.valor) ORDER BY t.id`, 235, 267],
      semStatusLiq: [`SELECT t.id FROM cartoes_transacoes t LEFT JOIN liquidacoes l ON l.transacao_id = t.id
        WHERE t.status = 'aprovada' GROUP BY t.id, t.valor HAVING COALESCE(SUM(l.valor), 0) <> t.valor ORDER BY t.id`, 8, 7],
      semAprovada: [`SELECT t.id FROM cartoes_transacoes t LEFT JOIN liquidacoes l ON l.transacao_id = t.id AND l.status = 'liquidada'
        GROUP BY t.id, t.valor HAVING COALESCE(SUM(l.valor), 0) <> t.valor ORDER BY t.id`, 116, 76],
    };
    const OFICIAL: Record<number, string[]> = {
      1: ['41, 221.52, 0.00', '389, 4318.99, 3239.22', '568, 2307.45, 0.00', '594, 162.60, 0.00', '862, 1179.46, 0.00', '863, 276.36, 0.00'],
      2: ['230, 120.53, 0.00', '339, 1311.16, 0.00', '347, 760.76, 380.38', '526, 788.31, 0.00', '1013, 845.91, 704.90'],
    };
    it.each(SEEDS)('chefe: resultado com 4 a 8 compras e armadilhas com resultado diferente (semente %i)', async (seed) => {
      const R = await bancoDaSemente(seed);
      const oficial = (await R.run(CHEFE)).rows;
      expect(oficial.length).toBeGreaterThanOrEqual(4);
      expect(oficial.length).toBeLessThanOrEqual(8);
      expect(oficial.map((r) => r.join(', '))).toEqual(OFICIAL[seed]);
      const ids = oficial.map((r) => r[0]);
      // o resultado do chefe é exatamente a1 + a2 + a3
      expect(ids.map(Number)).toEqual([...Q[seed].a1, ...Q[seed].a2, ...Q[seed].a3].sort((a, b) => a - b));
      for (const [nome, [sql, n1, n2]] of Object.entries(ARMADILHAS)) {
        const r = (await R.run(sql)).rows.map((x) => x[0]);
        expect(r.length, nome).toBe(seed === 1 ? n1 : n2);
        expect(r, nome).not.toEqual(ids);
      }
    }, 120000);
  });
});

describe('missões de dados', () => {
  // Hash do SQL das 10 tabelas do D1–D3 antes das missões (base 49e7082): as missões só acrescentam tabelas.
  const ANTES_MISSOES: Record<number, string> = {
    1: '2ff6ee506c864388098524c490166ce60f286c155df13f47e021a2a2b2985632',
    2: 'e691750589d3d9be7fd4abac9e449f0cac9fd371e0591a105e1f83d8b5e95073',
  };
  const SEEDS = [1, 2, 3, 4, 5];
  const db = gerada;
  const tb = (name: string, seed: number) => db(seed).find((x) => x.name === name)!;
  /** Linhas como objetos pelo nome da coluna. */
  const objs = (name: string, seed: number): Record<string, Cell>[] => {
    const x = tb(name, seed);
    return x.rows.map((r) => Object.fromEntries(x.columns.map((c, i) => [c.name, r[i]])));
  };
  const cent = (v: unknown) => Math.round(Number(v) * 100);
  const SEGMENTOS = ['varejo', 'alta_renda', 'private'];

  it.each([1, 2])('as 10 tabelas do D1–D3 não mudam com as missões (semente %i)', (seed) => {
    expect(createHash('sha256').update(auroraToSql(generateAurora(seed).slice(0, 10))).digest('hex')).toBe(ANTES_MISSOES[seed]);
  });

  it('as 9 tabelas novas vêm depois das 10 antigas, com as colunas da tabela do plano', () => {
    const esperado: [string, string][][] = [
      [['cliente_id', 'INTEGER'], ['segmento', 'VARCHAR'], ['uf', 'VARCHAR'], ['aceita_contato', 'BOOLEAN']],
      [['segmento', 'VARCHAR'], ['uf', 'VARCHAR'], ['clientes', 'INTEGER'], ['aceitam_contato', 'INTEGER']],
      [['codigo_pix', 'VARCHAR'], ['conta_id', 'INTEGER'], ['data_movimento', 'DATE'], ['valor', 'DECIMAL(12,2)'], ['canal', 'VARCHAR']],
      [['data_referencia', 'DATE'], ['qtd_pix', 'INTEGER'], ['valor_total', 'DECIMAL(12,2)']],
      [['id', 'INTEGER'], ['tabela', 'VARCHAR'], ['data_referencia', 'DATE'], ['lote', 'INTEGER'], ['status', 'VARCHAR'],
        ['linhas', 'INTEGER'], ['data_carga', 'DATE']],
      [['id', 'INTEGER'], ['data_recebimento', 'DATE'], ['valor_bruto', 'DECIMAL(12,2)'], ['tarifa', 'DECIMAL(12,2)'], ['canal', 'VARCHAR']],
      [['id', 'INTEGER'], ['compra_id', 'INTEGER'], ['data_contabil', 'DATE'], ['tipo', 'VARCHAR'], ['valor', 'DECIMAL(12,2)']],
      [['compra_id', 'INTEGER'], ['parcela', 'INTEGER'], ['valor', 'DECIMAL(12,2)']],
      [['compra_id', 'INTEGER'], ['data_estorno', 'DATE']],
    ];
    const nomes = ['tratada_clientes_contato', 'analitica_clientes_segmento', 'bruta_pix_carga', 'analitica_pix_diario',
      'controle_cargas', 'bruta_recebimentos', 'bruta_razao_cartoes', 'tratada_parcelas', 'tratada_estornos'];
    for (const seed of [1, 2]) {
      const d = db(seed);
      expect(d.map((x) => x.name)).toEqual(['agencias', 'clientes', 'contas', 'cartoes', 'transacoes', 'campanhas', 'ofertas',
        'estabelecimentos', 'cartoes_transacoes', 'liquidacoes', ...nomes]);
      d.slice(10).forEach((x, i) => {
        expect(x.columns.map((c) => [c.name, c.type]), x.name).toEqual(esperado[i]);
        expect(x.rows.length, x.name).toBeGreaterThan(0);
        for (const r of x.rows) expect(r.length, x.name).toBe(esperado[i].length);
      });
    }
    expect(DATA_CARGA_PIX).toBe('2024-12-16');
  });

  it.each(SEEDS)('tratada_clientes_contato tem um cliente de 1 a 294 com segmento limpo (semente %i)', (seed) => {
    const cli = objs('clientes', seed);
    const tc = objs('tratada_clientes_contato', seed);
    expect(tc.map((r) => r.cliente_id)).toEqual(Array.from({ length: 294 }, (_, i) => i + 1));
    for (const r of tc) {
      const c = cli[(r.cliente_id as number) - 1];
      expect(SEGMENTOS).toContain(r.segmento);
      expect(r.uf).toBe(c.uf);
      expect(typeof r.aceita_contato).toBe('boolean');
    }
    // o segmento sujo do cadastro vira o limpo
    const sujos = cli.filter((c) => (c.id as number) <= 294 && !SEGMENTOS.includes(c.segmento as string));
    expect(sujos.length).toBe(5);
    for (const c of sujos) expect(SEGMENTOS).toContain(tc[(c.id as number) - 1].segmento);
    const aceitam = tc.filter((r) => r.aceita_contato).length / tc.length;
    expect(aceitam).toBeGreaterThan(0.5);
    expect(aceitam).toBeLessThan(0.7);
  });

  it.each(SEEDS)('analitica_clientes_segmento é a contagem por segmento e uf (semente %i)', (seed) => {
    const conta = new Map<string, [number, number]>();
    for (const r of objs('tratada_clientes_contato', seed)) {
      const k = `${r.segmento}|${r.uf}`;
      const [n, a] = conta.get(k) ?? [0, 0];
      conta.set(k, [n + 1, a + (r.aceita_contato ? 1 : 0)]);
    }
    const an = objs('analitica_clientes_segmento', seed);
    expect(an.length).toBe(conta.size);
    for (const r of an) expect([r.clientes, r.aceitam_contato]).toEqual(conta.get(`${r.segmento}|${r.uf}`));
  });

  it.each(SEEDS)('bruta_pix_carga planta cópias idênticas, datas em 2025-12-16 e contas inexistentes em linhas distintas, nas faixas (semente %i)', (seed) => {
    const maxConta = Math.max(...tb('contas', seed).rows.map((r) => r[0] as number));
    const pix = tb('bruta_pix_carga', seed).rows;
    const porLinha = new Map<string, number>();
    for (const r of pix) porLinha.set(JSON.stringify(r), (porLinha.get(JSON.stringify(r)) ?? 0) + 1);
    const repetidas = [...porLinha.values()].filter((n) => n > 1);
    const copias = repetidas.reduce((s, n) => s + n - 1, 0);
    expect(copias).toBeGreaterThanOrEqual(4);
    expect(copias).toBeLessThanOrEqual(7);
    expect(repetidas.filter((n) => n === 3)).toHaveLength(1);
    expect(repetidas.every((n) => n <= 3)).toBe(true);
    // código repetido só nas cópias idênticas
    const codigos = new Map<string, number>();
    for (const r of pix) codigos.set(r[0] as string, (codigos.get(r[0] as string) ?? 0) + 1);
    expect(codigos.size).toBe(porLinha.size);
    const comuns = porLinha.size;
    expect(comuns).toBeGreaterThanOrEqual(380);
    expect(comuns).toBeLessThanOrEqual(460);
    for (const r of pix) {
      expect(r[0]).toMatch(/^PIX-[A-Z0-9]{6}$/);
      expect(['app', 'internet']).toContain(r[4]);
      expect(Number(r[3])).toBeGreaterThan(0);
    }
    const datas = pix.filter((r) => r[2] !== DATA_CARGA_PIX);
    expect(datas.every((r) => r[2] === '2025-12-16')).toBe(true);
    expect(datas.length).toBeGreaterThanOrEqual(3);
    expect(datas.length).toBeLessThanOrEqual(5);
    const orfas = pix.filter((r) => (r[1] as number) > maxConta);
    expect(orfas.length).toBeGreaterThanOrEqual(2);
    expect(orfas.length).toBeLessThanOrEqual(4);
    for (const r of pix) expect(r[1] as number).toBeGreaterThanOrEqual(1);
    // em linhas distintas: nenhuma linha tem dois padrões
    for (const r of datas) {
      expect(r[1] as number).toBeLessThanOrEqual(maxConta);
      expect(porLinha.get(JSON.stringify(r))).toBe(1);
    }
    for (const r of orfas) expect(porLinha.get(JSON.stringify(r))).toBe(1);
  });

  it.each(SEEDS)('analitica_pix_diario: 16 dias, qtd = soma dos lotes concluídos, o último cai de 35% a 45% contra a média dos 15 anteriores (semente %i)', (seed) => {
    const dias = objs('analitica_pix_diario', seed);
    expect(dias.map((d) => d.data_referencia)).toEqual(Array.from({ length: 16 }, (_, i) => `2024-12-${String(i + 1).padStart(2, '0')}`));
    expect(dias[15].data_referencia).toBe(DATA_CARGA_PIX);
    const cargas = objs('controle_cargas', seed).filter((c) => c.tabela === 'analitica_pix_diario' && c.status === 'concluida');
    for (const d of dias) {
      const soma = cargas.filter((c) => c.data_referencia === d.data_referencia).reduce((s, c) => s + (c.linhas as number), 0);
      expect(d.qtd_pix).toBe(soma);
      expect(Number(d.valor_total)).toBeGreaterThan(0);
    }
    const media = dias.slice(0, 15).reduce((s, d) => s + (d.qtd_pix as number), 0) / 15;
    const queda = 1 - (dias[15].qtd_pix as number) / media;
    expect(queda).toBeGreaterThanOrEqual(0.35);
    expect(queda).toBeLessThanOrEqual(0.45);
  });

  it.each(SEEDS)('controle_cargas: 5 lotes por dia, só DATA_CARGA_PIX com 2 nao_executada, e a linha parou_na_validacao com o total da carga (semente %i)', (seed) => {
    const cc = objs('controle_cargas', seed);
    expect(cc.map((c) => c.id)).toEqual(Array.from({ length: cc.length }, (_, i) => i + 1));
    const diario = cc.filter((c) => c.tabela === 'analitica_pix_diario');
    expect(diario).toHaveLength(16 * 5);
    const addDia = (d: string) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
    for (const c of diario) {
      expect(c.lote as number).toBeGreaterThanOrEqual(1);
      expect(c.lote as number).toBeLessThanOrEqual(5);
      expect(c.data_carga).toBe(addDia(c.data_referencia as string));
      if (c.status === 'concluida') {
        expect(c.linhas as number).toBeGreaterThanOrEqual(1900);
        expect(c.linhas as number).toBeLessThanOrEqual(2100);
      } else {
        expect(c.status).toBe('nao_executada');
        expect(c.linhas).toBe(0);
        expect(c.data_referencia).toBe(DATA_CARGA_PIX);
      }
    }
    expect(diario.filter((c) => c.status === 'nao_executada')).toHaveLength(2);
    const outras = cc.filter((c) => c.tabela !== 'analitica_pix_diario');
    expect(outras).toHaveLength(1);
    expect(outras[0]).toMatchObject({ tabela: 'bruta_pix_carga', lote: 1, status: 'parou_na_validacao',
      linhas: tb('bruta_pix_carga', seed).rows.length, data_referencia: DATA_CARGA_PIX });
  });

  it.each(SEEDS)('bruta_recebimentos: tarifa entre zero e o valor bruto, datas de 1 a 15 de dezembro (semente %i)', (seed) => {
    const rec = objs('bruta_recebimentos', seed);
    expect(rec.length).toBeGreaterThanOrEqual(250);
    expect(rec.length).toBeLessThanOrEqual(350);
    expect(rec.map((r) => r.id)).toEqual(Array.from({ length: rec.length }, (_, i) => i + 1));
    for (const r of rec) {
      expect(cent(r.tarifa)).toBeGreaterThan(0);
      expect(cent(r.tarifa)).toBeLessThan(cent(r.valor_bruto));
      expect(r.data_recebimento as string >= '2024-12-01' && r.data_recebimento as string <= '2024-12-15').toBe(true);
      expect(['boleto', 'maquininha', 'pix_cobranca']).toContain(r.canal);
    }
    expect(new Set(rec.map((r) => r.canal)).size).toBe(3);
  });

  it.each(SEEDS)('razão, parcelas e estornos: uma compra por aprovada de dezembro, pelo menos 3 compras com soma das parcelas diferente do valor, 1–2 estornos em 2024-12-31 que chegam em 2025-01-01 (semente %i)', (seed) => {
    const dez = objs('cartoes_transacoes', seed).filter((c) => c.status === 'aprovada' && (c.data_compra as string).startsWith('2024-12'));
    const razao = objs('bruta_razao_cartoes', seed);
    expect(razao.map((r) => r.id)).toEqual(Array.from({ length: razao.length }, (_, i) => i + 1));
    const compras = razao.filter((r) => r.tipo === 'compra');
    expect(compras.map((r) => [r.compra_id, r.data_contabil, cent(r.valor)]))
      .toEqual(dez.map((c) => [c.id, c.data_compra, cent(c.valor)]));
    const estornos = razao.filter((r) => r.tipo === 'estorno');
    expect(estornos.length + compras.length).toBe(razao.length);
    expect(estornos.length).toBeGreaterThanOrEqual(1);
    expect(estornos.length).toBeLessThanOrEqual(2);
    expect(new Set(estornos.map((e) => e.compra_id)).size).toBe(estornos.length);
    const valorDe = new Map(compras.map((c) => [c.compra_id, cent(c.valor)]));
    for (const e of estornos) {
      expect(e.data_contabil).toBe('2024-12-31');
      expect(cent(e.valor)).toBe(-valorDe.get(e.compra_id)!);
    }
    const te = objs('tratada_estornos', seed);
    expect(te.map((e) => [e.compra_id, e.data_estorno])).toEqual(estornos.map((e) => [e.compra_id, '2025-01-01']));
    // parcelas: as mesmas compras, cada parcela = valor ÷ parcelas arredondado, sem jogar o resto na última
    const parc = objs('tratada_parcelas', seed);
    const porCompra = new Map<Cell, number[]>();
    for (const p of parc) porCompra.set(p.compra_id, [...(porCompra.get(p.compra_id) ?? []), cent(p.valor)]);
    expect([...porCompra.keys()]).toEqual(dez.map((c) => c.id));
    let diferentes = 0;
    for (const [id, vs] of porCompra) {
      const v = valorDe.get(id)!;
      expect(new Set(vs).size).toBe(1);
      expect(vs[0]).toBe(Math.round(v / vs.length));
      if (vs.reduce((s, x) => s + x, 0) !== v) diferentes++;
    }
    expect(diferentes).toBeGreaterThanOrEqual(3);
    for (const id of porCompra.keys()) {
      expect(parc.filter((p) => p.compra_id === id).map((p) => p.parcela))
        .toEqual(Array.from({ length: porCompra.get(id)!.length }, (_, i) => i + 1));
    }
  });

  // Números definitivos por semente que as missões podem citar (conferidos no DuckDB).
  const NUM: Record<number, string[][]> = {
    1: [['458', '452', '5', '5', '3'], ['9965.6', '5849', '41.31'], ['77, 2', '78, 3'], ['80', '2', '23'], ['277', '678791.73', '8431.06'], ['294', '176', '27']],
    2: [['418', '412', '5', '3', '3'], ['9971.6', '6054', '39.29'], ['79, 4', '80, 5'], ['99', '1', '33'], ['294', '756005.75', '9620.66'], ['294', '167', '29']],
  };
  it.each([1, 2])('números plantados para as missões, no DuckDB (semente %i)', async (seed) => {
    const R = await bancoDaSemente(seed);
    const um = async (sql: string) => (await R.run(sql)).rows.map((r) => r.map(String));
    const [pix] = await um(`SELECT count(*), count(DISTINCT p.codigo_pix),
        (SELECT count(*) FROM (SELECT codigo_pix FROM bruta_pix_carga GROUP BY codigo_pix HAVING count(*) > 1)),
        count(*) FILTER (WHERE p.data_movimento > DATE '2024-12-16'),
        count(*) FILTER (WHERE c.id IS NULL)
      FROM bruta_pix_carga p LEFT JOIN contas c ON c.id = p.conta_id`);
    expect(pix).toEqual(NUM[seed][0]);
    const [painel] = await um(`SELECT round(avg(qtd_pix) FILTER (WHERE data_referencia < DATE '2024-12-16'), 2),
        max(qtd_pix) FILTER (WHERE data_referencia = DATE '2024-12-16'),
        round(100 * (1 - max(qtd_pix) FILTER (WHERE data_referencia = DATE '2024-12-16')
          / avg(qtd_pix) FILTER (WHERE data_referencia < DATE '2024-12-16')), 2)
      FROM analitica_pix_diario`);
    expect(painel).toEqual(NUM[seed][1]);
    expect((await um("SELECT id, lote FROM controle_cargas WHERE status = 'nao_executada' ORDER BY id")).map((r) => r.join(', ')))
      .toEqual(NUM[seed][2]);
    const [razao] = await um(`SELECT count(*) FILTER (WHERE tipo = 'compra'), count(*) FILTER (WHERE tipo = 'estorno'),
        (SELECT count(*) FROM (SELECT r.compra_id FROM bruta_razao_cartoes r JOIN tratada_parcelas p ON p.compra_id = r.compra_id
          WHERE r.tipo = 'compra' GROUP BY r.compra_id, r.valor HAVING sum(p.valor) <> r.valor))
      FROM bruta_razao_cartoes`);
    expect(razao).toEqual(NUM[seed][3]);
    const [rec] = await um('SELECT count(*), sum(valor_bruto), sum(tarifa) FROM bruta_recebimentos');
    expect(rec).toEqual(NUM[seed][4]);
    const [cont] = await um(`SELECT count(*), count(*) FILTER (WHERE aceita_contato),
      (SELECT count(*) FROM analitica_clientes_segmento) FROM tratada_clientes_contato`);
    expect(cont).toEqual(NUM[seed][5]);
  }, 120000);

  it('plantarMissoes só lê as tabelas antigas (gerar de novo dá o mesmo SQL completo)', () => {
    expect(auroraToSql(generateAurora(3))).toBe(auroraToSql(generateAurora(3)));
  });
});

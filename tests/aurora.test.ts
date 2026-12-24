import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { CAMPANHA_PEQUENA, CAMPANHA_SIMPSON, generateAurora, type Table } from '../src/data/aurora';
import { auroraToSql } from '../src/data/toSql';
import { mulberry32 } from '../src/data/rng';

const t = (name: string, seed = 1): Table => {
  const db = generateAurora(seed);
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
    const db = generateAurora(seed);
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
    const db = generateAurora(1);
    expect(db.map((x) => x.name)).toEqual(['agencias', 'clientes', 'contas', 'cartoes', 'transacoes', 'campanhas', 'ofertas']);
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

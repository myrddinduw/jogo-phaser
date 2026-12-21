import { describe, expect, it } from 'vitest';
import { generateAurora, type Table } from '../src/data/aurora';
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

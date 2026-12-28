import { describe, expect, it } from 'vitest';
import { bancoDaSemente } from './node/duckNode';
import { CADERNOS_GUIADOS } from '../src/caderno/guiados';
import { escolherGrafico } from '../src/caderno/grafico';
import { checkUserSql } from '../src/engine/guard';
import type { CelulaCodigo, CelulaTexto } from '../src/caderno/modelo';

const g = CADERNOS_GUIADOS.find((x) => x.id === 'fechamento-d3')!;
const textos = g.celulas.filter((c): c is CelulaTexto => c.tipo === 'texto');
const sqls = g.celulas.filter((c): c is CelulaCodigo => c.tipo === 'codigo');

/** Cada número dos textos do "Fechamento do D3", com a consulta que o confere na semente 1. */
const NUMEROS: Record<string, string> = {
  990: "SELECT count(*) FROM cartoes_transacoes t WHERE t.status = 'aprovada'",
  983: "SELECT count(*) FROM cartoes_transacoes t JOIN estabelecimentos e ON e.id = t.estabelecimento_id WHERE t.status = 'aprovada'",
  7: "SELECT count(*) FROM cartoes_transacoes t LEFT JOIN estabelecimentos e ON e.id = t.estabelecimento_id WHERE e.id IS NULL AND t.status = 'aprovada'",
  8: 'SELECT count(DISTINCT e.categoria) FROM estabelecimentos e',
  3: "SELECT count(*) FROM cartoes_transacoes t LEFT JOIN cartoes k ON k.id = t.cartao_id WHERE k.id IS NULL AND t.status = 'aprovada'",
  6: 'SELECT count(*) FROM estabelecimentos e LEFT JOIN cartoes_transacoes t ON t.estabelecimento_id = e.id WHERE t.id IS NULL',
  5: `SELECT count(*) FROM cartoes_transacoes a JOIN cartoes_transacoes b ON b.cartao_id = a.cartao_id AND b.estabelecimento_id = a.estabelecimento_id
      AND b.data_compra = a.data_compra AND b.valor = a.valor AND a.id < b.id`,
};

/** Números do texto, sem o que está entre crases (código) e sem "D3". */
const numerosDoTexto = (t: string): string[] => t.replace(/`[^`]*`/g, '').match(/\b\d[\d.]*\b/g) ?? [];

describe('caderno guiado "Fechamento do D3" (semente 1)', () => {
  it('todo número dos textos tem consulta em NUMEROS', () => {
    const achados = textos.flatMap((c) => numerosDoTexto(c.texto));
    expect(achados.length).toBeGreaterThanOrEqual(6);
    for (const n of achados) expect(Object.keys(NUMEROS), `número ${n} sem conferência`).toContain(n);
  });

  it('cada número bate com a base de treino', async () => {
    const A = await bancoDaSemente(1);
    for (const [n, sql] of Object.entries(NUMEROS)) expect((await A.run(sql)).rows[0][0], `${n}: ${sql}`).toBe(n);
  });

  it('as 5 consultas passam na guarda do Terminal e dão as linhas que o texto promete', async () => {
    const A = await bancoDaSemente(1);
    const linhas = [];
    for (const c of sqls) {
      expect(checkUserSql(c.codigo).ok).toBe(true);
      linhas.push((await A.run(c.codigo)).rows.length);
    }
    expect(linhas).toEqual([8, 7, 3, 6, 5]);
  });

  it('a primeira consulta abre com gráfico de barras por categoria; as outras não têm gráfico', async () => {
    const A = await bancoDaSemente(1);
    expect(sqls.map((c) => c.grafico)).toEqual([true, false, false, false, false]);
    const r = await A.run(sqls[0].codigo);
    expect(escolherGrafico(r)).toMatchObject({ tipo: 'barras', rotuloX: 'categoria', rotuloY: 'total_aprovado' });
    expect(escolherGrafico(r)!.pontos[0]).toEqual({ rotulo: 'eletronicos', valor: 444719.24 });
  });

  it('na semente 2 as consultas também rodam (o caderno não depende de números fixos)', async () => {
    const B = await bancoDaSemente(2);
    for (const c of sqls) expect((await B.run(c.codigo)).rows.length).toBeGreaterThan(0);
  });
});

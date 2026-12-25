/**
 * Resultado pronto da consulta oficial de cada case com SQL (src/selecao/dadosAchados.json), mostrado no celular no
 * painel "Os dados que você achou" (lá não há DuckDB). Este teste confere que o arquivo bate com a consulta oficial
 * na base de treino (semente 1). Para gerar de novo depois de mudar um case ou um gerador:
 *   ATUALIZAR_DADOS_ACHADOS=1 npx vitest run tests/dadosAchados.test.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETORES, allSelecaoCases } from '../src/selecao/cases';
import { consultaAchada } from '../src/selecao/casesUi';
import { setorTables } from '../src/data/setores/index';
import { createNodeRunner } from './node/duckNode';

const ARQUIVO = resolve(__dirname, '../src/selecao/dadosAchados.json');

describe('Sala de Cases: dados achados prontos para o celular', () => {
  it('o JSON tem o resultado da consulta oficial de cada case com SQL, na semente 1', async () => {
    const A = await createNodeRunner(1, { extra: SETORES.flatMap((s) => setorTables(s, 1)) });
    const esperado: Record<string, unknown> = {};
    for (const c of allSelecaoCases()) {
      const sql = consultaAchada(c);
      if (sql) esperado[c.id] = await A.run(sql);
    }
    expect(Object.keys(esperado).length).toBeGreaterThan(0);
    if (process.env.ATUALIZAR_DADOS_ACHADOS) writeFileSync(ARQUIVO, JSON.stringify(esperado, null, 1) + '\n');
    expect(JSON.parse(readFileSync(ARQUIVO, 'utf8'))).toEqual(esperado);
  }, 120_000);
});

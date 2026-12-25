/** Ajuste de uso da Trilha de Seleção vindo do teste como jogador. */
import { describe, expect, it } from 'vitest';
import { gerar as gerarPorcentagem, rascCadeia, rascPontoPercentual } from '../src/aptidao/porcentagem';
import { gerar as gerarMatrizes } from '../src/aptidao/matrizes';
import { ehComparacao, rascContagem } from '../src/aptidao/velocidade';
import type { Dificuldade } from '../src/aptidao/types';

const DIFS: Dificuldade[] = [1, 2, 3];
const RUINS = ['(s)', '(is)', ' de a ', ' de o '];
describe('textos dos geradores', () => {
  it('porcentagem e matrizes: 1.000 sementes sem "(s)", "(is)", " de a ", " de o " na explicação', () => {
    for (const gerar of [gerarPorcentagem, gerarMatrizes]) {
      for (let s = 1; s <= 1000; s++) {
        for (const d of DIFS) {
          const ex = gerar(s, d).explicacao;
          for (const r of RUINS) expect(ex, `${gerar(s, d).id}: ${ex}`).not.toContain(r);
        }
      }
    }
  });

  it('cadeia: omite "Somar as porcentagens daria…" quando a soma dá a própria resposta', () => {
    expect(rascCadeia([10, 0]).explicacao).not.toContain('Somar');
    expect(rascCadeia([10, 10]).explicacao).toContain('Somar as porcentagens daria 20%');
  });

  it('ponto percentual com a flexão certa', () => {
    expect(rascPontoPercentual(2, 3.5).explicacao).toContain('subiu 1,5 ponto percentual (p.p.)');
    expect(rascPontoPercentual(2, 3).explicacao).toContain('subiu 1 ponto percentual (p.p.)');
    expect(rascPontoPercentual(2, 5).explicacao).toContain('subiu 3 pontos percentuais (p.p.)');
  });

  it('matrizes: quadrado latino diz "cada forma", "cada quantidade"', () => {
    const todas = Array.from({ length: 300 }, (_, s) => DIFS.map((d) => gerarMatrizes(s + 1, d).explicacao)).flat().join('\n');
    expect(todas).toContain('aparece uma vez cada forma (');
    expect(todas).toContain('aparece uma vez cada quantidade (');
  });
});

describe('velocidade: tabela de comparação', () => {
  it('reconhece a tabela Sistema × Planilha (que empilha no celular) e só ela', () => {
    expect(ehComparacao(rascContagem(['A-1', 'B-2'], ['A-1', 'B-3']).tabela!)).toBe(true);
    expect(ehComparacao({ colunas: ['Mês', 'Vendas'], linhas: [['jan', 1]] })).toBe(false);
  });
});

import { readFileSync } from 'node:fs';
describe('simulado: número de categorias no texto', () => {
  it('vem de CATEGORIAS.length, não de um número escrito à mão', () => {
    const src = readFileSync('src/ui/selecao/testes/SimuladoScreen.tsx', 'utf8');
    expect(src).not.toMatch(/das \d+ categorias/);
    expect(src).toMatch(/\{CATEGORIAS\.length\} categorias/);
  });
});

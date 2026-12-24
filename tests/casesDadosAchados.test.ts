/** Ajuste de uso da Trilha de Seleção vindo do teste como jogador. */
import { describe, expect, it } from 'vitest';
import { CRITERIOS_RECOMENDACAO, allSelecaoCases as selecaoCases } from '../src/selecao/cases';
import { consultaAchada, criterioAutomatico, marcasComAutomaticos, mostraDadosAchados } from '../src/selecao/casesUi';

describe('Sala de Cases: os dados que você achou', () => {
  const comSql = selecaoCases().find((c) => c.etapas[3].tipo === 'sql')!;
  const bi = selecaoCases().find((c) => c.setor === 'bi')!;

  it('aparecem nas etapas de indicadores e recomendação dos cases com SQL', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => mostraDadosAchados(comSql, i))).toEqual([false, false, false, false, true, true]);
    expect([4, 5].map((i) => mostraDadosAchados(bi, i))).toEqual([false, false]);
  });

  it('a consulta é a oficial da etapa SQL', () => {
    const e = comSql.etapas[3];
    expect(consultaAchada(comSql)).toBe(e.tipo === 'sql' ? e.consultaOficial : null);
    expect(consultaAchada(bi)).toBeNull();
  });
});

describe('Recomendação: "Tem pelo menos um número?" conferido sozinho', () => {
  const crit = CRITERIOS_RECOMENDACAO;
  it('só esse critério é automático', () => {
    expect(crit.map(criterioAutomatico)).toEqual([false, true, false, false]);
  });
  it('marca pelo texto (há dígito?) e mantém as marcas à mão dos outros', () => {
    expect(marcasComAutomaticos(crit, [true, false, false, true], 'Cortar 24% dos contratos.')).toEqual([true, true, false, true]);
    expect(marcasComAutomaticos(crit, [false, true, true, false], 'Rever o crédito.')).toEqual([false, false, true, false]);
  });
});

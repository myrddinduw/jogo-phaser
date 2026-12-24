import { describe, expect, it } from 'vitest';
import {
  FAIXAS_LINHAS, comparacaoPrevisao, deveMostrarPrevisao, faixaDeLinhas, marcarPularPrevisao, pularPrevisaoNaSessao,
} from '../src/ui/previsao';

describe('faixaDeLinhas', () => {
  it('cobre 0 / 1 / 2–10 / 11–100 / mais de 100 nas bordas', () => {
    expect(FAIXAS_LINHAS).toEqual(['0', '1', '2–10', '11–100', 'mais de 100']);
    expect(faixaDeLinhas(0)).toBe('0');
    expect(faixaDeLinhas(1)).toBe('1');
    expect(faixaDeLinhas(2)).toBe('2–10');
    expect(faixaDeLinhas(10)).toBe('2–10');
    expect(faixaDeLinhas(11)).toBe('11–100');
    expect(faixaDeLinhas(100)).toBe('11–100');
    expect(faixaDeLinhas(101)).toBe('mais de 100');
    expect(faixaDeLinhas(6123)).toBe('mais de 100');
  });
});

describe('comparacaoPrevisao (frase em "você")', () => {
  it('previsão fora da faixa pergunta pela diferença', () => {
    expect(comparacaoPrevisao({ faixa: '2–10' }, 37)).toBe('Você esperava 2–10; vieram 37. Por que a diferença?');
  });
  it('previsão na faixa confirma', () => {
    expect(comparacaoPrevisao({ faixa: '11–100' }, 25)).toBe('Você esperava 11–100; vieram 25. Bateu com a sua previsão.');
  });
  it('singular, zero e milhar', () => {
    expect(comparacaoPrevisao({ faixa: '1' }, 1)).toBe('Você esperava 1; veio 1. Bateu com a sua previsão.');
    expect(comparacaoPrevisao({ faixa: '1' }, 0)).toBe('Você esperava 1; não veio nenhuma linha. Por que a diferença?');
    expect(comparacaoPrevisao({ faixa: '11–100' }, 6123)).toBe('Você esperava 11–100; vieram 6.123. Por que a diferença?');
  });
  it('com certeza e errando, a frase lembra a certeza (hipercorreção)', () => {
    expect(comparacaoPrevisao({ faixa: '0', confianca: 2 }, 3))
      .toBe('Você esperava 0 e tinha certeza; vieram 3. Por que a diferença?');
    expect(comparacaoPrevisao({ faixa: '0', confianca: 2 }, 0)).toBe('Você esperava 0; não veio nenhuma linha. Bateu com a sua previsão.');
  });
});

describe('deveMostrarPrevisao', () => {
  const ok = { tipo: 'investigacao', ativa: true, pulou: false, jaRodou: false, jaPreveu: false };
  it('antes da primeira execução de investigação e dados sujos', () => {
    expect(deveMostrarPrevisao(ok)).toBe(true);
    expect(deveMostrarPrevisao({ ...ok, tipo: 'dados-sujos' })).toBe(true);
  });
  it('não em achar-erro e outros tipos', () => {
    expect(deveMostrarPrevisao({ ...ok, tipo: 'achar-erro' })).toBe(false);
    expect(deveMostrarPrevisao({ ...ok, tipo: 'prever-saida' })).toBe(false);
  });
  it('não depois de rodar, de prever, de pular na sessão, nem quando desligada', () => {
    expect(deveMostrarPrevisao({ ...ok, jaRodou: true })).toBe(false);
    expect(deveMostrarPrevisao({ ...ok, jaPreveu: true })).toBe(false);
    expect(deveMostrarPrevisao({ ...ok, pulou: true })).toBe(false);
    expect(deveMostrarPrevisao({ ...ok, ativa: false })).toBe(false);
  });
});

describe('pular a previsão fica lembrado na sessão', () => {
  it('marcar faz pularPrevisaoNaSessao devolver true (mesmo sem sessionStorage)', () => {
    expect(pularPrevisaoNaSessao()).toBe(false);
    marcarPularPrevisao();
    expect(pularPrevisaoNaSessao()).toBe(true);
  });
});

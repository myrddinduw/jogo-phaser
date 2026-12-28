import { describe, expect, it } from 'vitest';
import { tituloDaAba, tituloDaTela } from '../src/app/tituloTela';
import type { Route } from '../src/app/router';

describe('título de cada tela', () => {
  it('caso mostra o id', () => {
    expect(tituloDaTela({ name: 'caso', id: 'd1-03' })).toBe('Caso d1-03');
    expect(tituloDaAba({ name: 'caso', id: 'd1-03' })).toBe('Caso d1-03 · Detetive de Dados');
  });
  it('telas simples', () => {
    expect(tituloDaTela({ name: 'inicio' })).toBe('Início');
    expect(tituloDaTela({ name: 'perfil' })).toBe('Perfil');
    expect(tituloDaTela({ name: 'revisao' })).toBe('Revisão');
    expect(tituloDaTela({ name: 'selecao' })).toBe('Centro de Seleção');
    expect(tituloDaTela({ name: 'selecao-entrevista' })).toBe('Sala de Entrevista');
    expect(tituloDaTela({ name: 'selecao-cases' })).toBe('Sala de Cases');
    expect(tituloDaTela({ name: 'selecao-testes' })).toBe('Sala de Testes');
  });
  it('telas com parâmetro', () => {
    expect(tituloDaTela({ name: 'nivelamento' })).toBe('Nivelamento do Distrito 1');
    expect(tituloDaTela({ name: 'nivelamento', distrito: 2 })).toBe('Nivelamento do Distrito 2');
    expect(tituloDaTela({ name: 'selecao-case', id: 'telecom-churn' })).toBe('Case telecom-churn');
    expect(tituloDaTela({ name: 'selecao-simulado', tipo: 20 })).toBe('Simulado de 20 min');
    expect(tituloDaTela({ name: 'selecao-entrevista-tecnica' })).toBe('Simulado de entrevista técnica');
    expect(tituloDaTela({ name: 'selecao-treino', categoria: 'tabelas' })).toBe('Treino: Tabelas e gráficos');
  });
  it('rota desconhecida (acrescentada depois) cai no nome do jogo', () => {
    expect(tituloDaAba({ name: 'nova-tela' } as unknown as Route)).toBe('Detetive de Dados');
  });
});

describe('título da Central de Modelos', () => {
  it('tela e aba', () => {
    expect(tituloDaTela({ name: 'modelos' })).toBe('Central de Modelos');
    expect(tituloDaAba({ name: 'modelos' })).toBe('Central de Modelos · Detetive de Dados');
  });
});

describe('título das telas de missão', () => {
  it('lista e missão', () => {
    expect(tituloDaTela({ name: 'missoes' })).toBe('Missões de dados');
    expect(tituloDaTela({ name: 'missao', id: 'm-02' })).toBe('Missão m-02');
    expect(tituloDaAba({ name: 'missao', id: 'm-02' })).toBe('Missão m-02 · Detetive de Dados');
  });
});

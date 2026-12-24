/**
 * Prever antes de rodar (o "P" do PRIMM) nas investigações: antes da primeira execução, quem joga diz quantas linhas
 * espera e com que confiança; depois de rodar, uma frase compara com o resultado real (checagem de sanidade).
 * Regras puras, testadas em tests/previsao.test.ts.
 */
import type { Confianca } from '../progress/model';

export const FAIXAS_LINHAS = ['0', '1', '2–10', '11–100', 'mais de 100'] as const;
export type FaixaLinhas = (typeof FAIXAS_LINHAS)[number];

/** Tipos de caso em que a previsão aparece (os que pedem uma consulta escrita do zero). */
export const TIPOS_COM_PREVISAO = ['investigacao', 'dados-sujos'];

export interface Previsao { faixa: FaixaLinhas | string; confianca?: Confianca }

export function faixaDeLinhas(n: number): FaixaLinhas {
  if (n <= 0) return '0';
  if (n === 1) return '1';
  if (n <= 10) return '2–10';
  if (n <= 100) return '11–100';
  return 'mais de 100';
}

const milhar = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const vieram = (n: number) => (n === 0 ? 'não veio nenhuma linha' : n === 1 ? 'veio 1' : `vieram ${milhar(n)}`);

/** "Você esperava 2–10; vieram 37. Por que a diferença?" */
export function comparacaoPrevisao(p: Previsao, linhas: number): string {
  const bateu = faixaDeLinhas(linhas) === p.faixa;
  const certeza = !bateu && p.confianca === 2 ? ' e tinha certeza' : '';
  return `Você esperava ${p.faixa}${certeza}; ${vieram(linhas)}. ${bateu ? 'Bateu com a sua previsão.' : 'Por que a diferença?'}`;
}

export function deveMostrarPrevisao(s: { tipo: string; ativa: boolean; pulou: boolean; jaRodou: boolean; jaPreveu: boolean }): boolean {
  return s.ativa && TIPOS_COM_PREVISAO.includes(s.tipo) && !s.pulou && !s.jaRodou && !s.jaPreveu;
}

// "Pular" vale para o resto da sessão do navegador (sessionStorage), com cópia em memória se não houver armazenamento.
const KEY = 'detetive:pular-previsao';
let pulouEmMemoria = false;

export function pularPrevisaoNaSessao(): boolean {
  if (pulouEmMemoria) return true;
  try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function marcarPularPrevisao(): void {
  pulouEmMemoria = true;
  try { sessionStorage.setItem(KEY, '1'); } catch { /* sem armazenamento: fica só na memória */ }
}

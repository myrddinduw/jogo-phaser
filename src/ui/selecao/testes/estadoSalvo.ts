import { lerEstado, type EstadoSimulado } from '../../../aptidao/simulado';

/** O simulado em andamento (ou o último entregue) fica no sessionStorage: sobrevive a recarregar e a girar o celular. */
export const CHAVE_SIMULADO = 'detetive.simulado.v1';

function sessao(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}

export function carregarSimulado(): EstadoSimulado | null {
  try { return lerEstado(sessao()?.getItem(CHAVE_SIMULADO) ?? null); } catch { return null; }
}

export function salvarSimulado(e: EstadoSimulado): void {
  try { sessao()?.setItem(CHAVE_SIMULADO, JSON.stringify(e)); } catch { /* sem armazenamento: segue só na memória */ }
}

export function apagarSimulado(): void {
  try { sessao()?.removeItem(CHAVE_SIMULADO); } catch { /* ignora */ }
}

import { lerEstadoTecnico, type EstadoTecnico } from '../../../selecao/simuladoTecnico';

/** O simulado de entrevista técnica em andamento (ou o último entregue) fica no sessionStorage, como o de raciocínio. */
export const CHAVE_SIMULADO_TECNICO = 'detetive.simuladoTecnico.v1';

function sessao(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}

export function carregarSimuladoTecnico(): EstadoTecnico | null {
  try { return lerEstadoTecnico(sessao()?.getItem(CHAVE_SIMULADO_TECNICO) ?? null); } catch { return null; }
}

export function salvarSimuladoTecnico(e: EstadoTecnico): void {
  try { sessao()?.setItem(CHAVE_SIMULADO_TECNICO, JSON.stringify(e)); } catch { /* sem armazenamento: segue só na memória */ }
}

export function apagarSimuladoTecnico(): void {
  try { sessao()?.removeItem(CHAVE_SIMULADO_TECNICO); } catch { /* ignora */ }
}

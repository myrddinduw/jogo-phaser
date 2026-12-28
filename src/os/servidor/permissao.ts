/**
 * Permissão de leitura no Servidor de dados: tabela confidencial do catálogo cujo pedido de acesso (a missão dela)
 * ainda não foi resolvido não pode ser lida. A conferência é feita antes de executar, pelas tabelas citadas na
 * consulta. O Terminal comum não passa por aqui.
 */
import { tabelasCitadas } from '../../engine/tabelasCitadas';
import type { Progress } from '../../progress/model';
import { CATALOGO, acessoDaTabela } from '../portal/catalogo';
import { camadaDaTabela } from '../../data/camadas';

/** Tabelas do catálogo que quem joga ainda não pode ler (confidencial com pedido sem resposta). */
export function tabelasSemPermissao(p: Progress): string[] {
  return Object.entries(CATALOGO).filter(([tabela, e]) => {
    const camada = camadaDaTabela(tabela);
    return camada !== null && acessoDaTabela({ tabela, camada, ...e }, p) === 'solicitar';
  }).map(([tabela]) => tabela);
}

export const mensagemSemPermissao = (tabela: string) =>
  `Sem permissão de leitura em ${tabela}. O acesso depende do pedido no Portal de Dados.`;

/** Mensagem de erro se a consulta cita uma tabela sem permissão; null se pode executar. */
export function erroDePermissao(sql: string, p: Progress): string | null {
  const bloqueadas = tabelasSemPermissao(p);
  if (bloqueadas.length === 0) return null;
  const [primeira] = tabelasCitadas(sql, bloqueadas);
  return primeira ? mensagemSemPermissao(primeira) : null;
}

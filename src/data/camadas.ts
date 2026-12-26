/**
 * Camadas de dados do Banco Aurora (Portal de Dados). As tabelas das missões começam por um destes prefixos; as do
 * banco de treinamento (D1–D3) não têm prefixo. Nada de esquema com ponto: a camada vem só do nome.
 */
export type IdCamada = 'bruta' | 'tratada' | 'analitica' | 'controle';
export interface Camada { id: IdCamada; prefixo: string; nome: string; medalhao: 'bronze' | 'prata' | 'ouro' | null; resumo: string }

export const CAMADAS: readonly Camada[] = [
  { id: 'bruta', prefixo: 'bruta_', nome: 'Bruta', medalhao: 'bronze', resumo: 'Como chegou da fonte, sem tratamento.' },
  { id: 'tratada', prefixo: 'tratada_', nome: 'Tratada', medalhao: 'prata', resumo: 'Validada e padronizada.' },
  { id: 'analitica', prefixo: 'analitica_', nome: 'Analítica', medalhao: 'ouro', resumo: 'Agregada para painel e relatório.' },
  { id: 'controle', prefixo: 'controle_', nome: 'Controle', medalhao: null,
    resumo: 'Registro das cargas: o que rodou, quando e quantas linhas.' },
];

/** Camada da tabela pelo prefixo; null = tabela do banco de treinamento (sem prefixo). */
export function camadaDaTabela(nome: string): IdCamada | null {
  const c = CAMADAS.find((x) => nome.startsWith(x.prefixo) && nome.length > x.prefixo.length);
  return c ? c.id : null;
}

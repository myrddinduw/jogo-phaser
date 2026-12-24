/**
 * Categorias da Sala de Testes e os nomes na tela. Módulo folha (sem geradores): o pacote principal (Home, Sessão de
 * hoje) usa estes nomes sem carregar os geradores, que ficam nas telas carregadas sob demanda.
 */
import type { CategoriaAptidao } from './types';

export const CATEGORIAS: CategoriaAptidao[] = ['sequencias', 'matrizes', 'porcentagem', 'tabelas', 'logica', 'deducao', 'velocidade', 'metricas'];

export const ROTULOS: Record<CategoriaAptidao, string> = {
  sequencias: 'Sequências',
  matrizes: 'Matrizes',
  porcentagem: 'Porcentagem',
  tabelas: 'Tabelas e gráficos',
  logica: 'Lógica',
  deducao: 'Dedução',
  velocidade: 'Velocidade',
  metricas: 'Métricas de modelo',
};

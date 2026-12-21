/** Registro da Sala de Testes: categorias, rótulos e geradores. */
import { gerar as deducao } from './deducao';
import { gerar as logica } from './logica';
import { gerar as porcentagem } from './porcentagem';
import { gerar as sequencias } from './sequencias';
import { gerar as tabelas } from './tabelas';
import type { CategoriaAptidao, Dificuldade, Gerador, Questao } from './types';
import { gerar as velocidade } from './velocidade';
import { gerar as matrizes } from './matrizes';

export type { CategoriaAptidao, Dificuldade, Gerador, Questao } from './types';

/** As matrizes entram na junção com a etapa que cria `matrizes.ts`. */
export const GERADORES: Record<CategoriaAptidao, Gerador> = {
  sequencias, matrizes, porcentagem, tabelas, logica, deducao, velocidade,
};

export const CATEGORIAS: CategoriaAptidao[] = ['sequencias', 'matrizes', 'porcentagem', 'tabelas', 'logica', 'deducao', 'velocidade'];

export const ROTULOS: Record<CategoriaAptidao, string> = {
  sequencias: 'Sequências',
  matrizes: 'Matrizes',
  porcentagem: 'Porcentagem',
  tabelas: 'Tabelas e gráficos',
  logica: 'Lógica',
  deducao: 'Dedução',
  velocidade: 'Velocidade',
};

export function gerarQuestao(categoria: CategoriaAptidao, seed: number, dificuldade: Dificuldade): Questao {
  const g = GERADORES[categoria];
  if (!g) throw new Error(`Sala de Testes: nenhum gerador registrado para a categoria "${categoria}".`);
  return g(seed, dificuldade);
}

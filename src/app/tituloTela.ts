import { ROTULOS } from '../aptidao/categorias';
import type { Route } from './router';

export const NOME_DO_JOGO = 'Detetive de Dados';

/** Título da tela (vai no <h1> e na aba). '' para rota que ainda não tem título aqui. */
export function tituloDaTela(r: Route): string {
  switch (r.name) {
    case 'inicio': return 'Início';
    case 'caso': return `Caso ${r.id}`;
    case 'missoes': return 'Missões de dados';
    case 'missao': return `Missão ${r.id}`;
    case 'expressa': return 'Trilha expressa de entrevista';
    case 'modelos': return 'Central de Modelos';
    case 'observatorio': return 'Observatório';
    case 'caderno': return 'Caderno';
    case 'paineis': return 'Painéis';
    case 'revisao': return 'Revisão';
    case 'revisao-codigo': return 'Revisão de código';
    case 'nivelamento': return `Nivelamento do Distrito ${r.distrito ?? 1}`;
    case 'perfil': return 'Perfil';
    case 'selecao': return 'Centro de Seleção';
    case 'selecao-entrevista': return 'Sala de Entrevista';
    case 'selecao-cases': return 'Sala de Cases';
    case 'selecao-case': return `Case ${r.id}`;
    case 'selecao-testes': return 'Sala de Testes';
    case 'selecao-simulado': return `Simulado de ${r.tipo} min`;
    case 'selecao-entrevista-tecnica': return 'Simulado de entrevista técnica';
    case 'selecao-treino': return `Treino: ${ROTULOS[r.categoria] ?? r.categoria}`;
    default: return '';
  }
}

/** document.title: "Caso d1-03 · Detetive de Dados". */
export function tituloDaAba(r: Route): string {
  const t = tituloDaTela(r);
  return t ? `${t} · ${NOME_DO_JOGO}` : NOME_DO_JOGO;
}

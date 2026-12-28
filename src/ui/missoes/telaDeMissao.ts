/**
 * Decisões das telas de missão (site, celular e, no AuroraOS, o Pipeline): o que mostrar num link direto, a seção da
 * Home, a linha da Sessão de hoje, o cabeçalho e a saída da missão, a solução oficial e as tabelas do painel dos casos.
 * Funções puras, testadas em tests/telaDeMissao.test.ts.
 */
import { ROTULO_AMBIENTE, type Case } from '../../content/schema';
import { camadaDaTabela } from '../../data/camadas';
import type { TableSchema } from '../../data/schema';
import { comoAbrirMissoes, missoesAbertas } from '../../progress/carreira';
import { isDistrictUnlocked, type Progress } from '../../progress/model';
import { proximaMissao, type ResumoMissao } from '../../progress/missoes';
import { rotaDoCaso, routeToHash } from '../../app/router';
import { etapasDoCaso } from '../etapas';
import { nextPlayableCase } from '../logic';

export type EstadoTelaDeMissao =
  | { tipo: 'missao'; missao: Case }
  | { tipo: 'trancada'; texto: string; fracao: number }
  | { tipo: 'desconhecida' };

/**
 * `#/missao/<id>`: id que não é missão → desconhecida (antes de olhar o desbloqueio, para "m-99" nunca parecer uma
 * missão trancada); missões fechadas → o que falta para abrir o Portal de Dados; senão a missão.
 */
export function estadoDaTelaDeMissao(id: string, p: Progress, cases: Case[], missoes: Case[]): EstadoTelaDeMissao {
  const missao = missoes.find((m) => m.id === id && !!m.missao);
  if (!missao) return { tipo: 'desconhecida' };
  const como = comoAbrirMissoes(p, cases);
  if (!como.aberto) return { tipo: 'trancada', texto: como.texto, fracao: como.fracao };
  return { tipo: 'missao', missao };
}

/** Seção "Missões de dados" da Home: aberta; trancada (com o que falta) quando o D3 já abriu; antes disso, nada. */
export function secaoDeMissoes(p: Progress, cases: Case[]):
  { tipo: 'aberta' } | { tipo: 'trancada'; texto: string; fracao: number } | { tipo: 'nada' } {
  if (missoesAbertas(p, cases)) return { tipo: 'aberta' };
  if (!isDistrictUnlocked(3, p, cases)) return { tipo: 'nada' };
  const como = comoAbrirMissoes(p, cases);
  return { tipo: 'trancada', texto: como.texto, fracao: como.fracao };
}

/** Linha "Chamado aberto" da Sessão de hoje: a próxima missão jogável no aparelho, só com as missões abertas. */
export function chamadoDaSessao(p: Progress, cases: Case[], missoes: Case[], light: boolean): ResumoMissao | null {
  if (!missoesAbertas(p, cases)) return null;
  return proximaMissao(p, missoes, light);
}

/** "Missão 1 · CH-1201 · Marketing · Campanhas · PRODUÇÃO · LEITURA". */
export function cabecalhoDaMissao(c: Case): string {
  if (!c.missao) return `Caso ${c.ordem}`;
  return `Missão ${c.ordem} · ${c.missao.chamado} · ${c.missao.remetente} · ${ROTULO_AMBIENTE[c.missao.ambiente]}`;
}

/** Depois de resolver: a próxima missão que dá para jogar no aparelho ou, na última, a lista de missões. */
export function linkDepoisDaMissao(c: Case, missoes: Case[], light: boolean): { href: string; rotulo: string } {
  const prox = nextPlayableCase(c, missoes, light);
  return prox ? { href: routeToHash(rotaDoCaso(prox)), rotulo: 'Próxima missão →' } : { href: routeToHash({ name: 'missoes' }), rotulo: 'Voltar às missões' };
}

export interface SolucaoDaEtapa { n: number; titulo?: string; consulta?: string; decisao?: string }

/** Solução oficial etapa por etapa: a consulta das etapas SQL e a opção certa das etapas de escolha. */
export function solucaoDasEtapas(c: Case): SolucaoDaEtapa[] {
  return etapasDoCaso(c).map((e, j) => {
    const base: SolucaoDaEtapa = { n: j + 1 };
    if (e.titulo) base.titulo = e.titulo;
    return e.tipo === 'escolha' ? { ...base, decisao: e.opcoes[e.resposta] } : { ...base, consulta: e.consultaOficial };
  });
}

/**
 * Tabelas do painel dos casos: as do banco de treinamento sempre; as das missões (com prefixo de camada) só para quem
 * já abriu as missões. A ordem da lista não muda.
 */
export function tabelasVisiveis(lista: TableSchema[], abertas: boolean): TableSchema[] {
  return abertas ? lista : lista.filter((t) => camadaDaTabela(t.name) === null);
}

/**
 * Aviso depois do primeiro erro numa etapa de escolha de missão: antes da última, errar de novo revela a resposta e a
 * missão segue; na última, a revelação encerra a missão (desfechoDaEntrega).
 */
export function textoUltimaTentativaDaEtapa(etapa: number, total: number): string {
  const depois = etapa >= total - 1 ? 'a missão termina.' : 'você segue para a próxima etapa.';
  return `Você tem mais uma tentativa. Se errar de novo, eu mostro a resposta e ${depois}`;
}

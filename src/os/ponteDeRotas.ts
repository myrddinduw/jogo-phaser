import type { Route } from '../app/router';
import { parseRoute } from '../app/router';
import { ehIdDeMissao } from '../progress/model';
import type { ParamsJanela, TipoJanela } from './janelas/tipos';

/** Hash que abre o AuroraOS no navegador (rota de teste; no app instalado ele abre sempre). */
export const HASH_DO_OS = '#/os';

/**
 * Os links `#/…` das telas reaproveitadas viram pedidos de janela, para nunca trocar o AuroraOS pelo site.
 * `#/` (início) não abre nada: a mesa já é o início. `#/caso/m-NN` (id de missão) vai para o Pipeline, onde a missão é
 * jogada: o Correio não tem missão e mostraria só "Escolha um e-mail para ler.".
 */
export function pedidoDaRota(r: Route): { janela: TipoJanela; params: ParamsJanela } | null {
  switch (r.name) {
    case 'caso': return ehIdDeMissao(r.id) ? { janela: 'pipeline', params: { missao: r.id } } : { janela: 'correio', params: { caso: r.id } };
    case 'revisao': return { janela: 'agenda', params: r.item ? { item: r.item } : {} };
    // Revisão de código de colega: a pasta própria do Correio (#/caso/r-NN também cai no Correio, como os casos).
    case 'revisao-codigo': return { janela: 'correio', params: { pasta: 'revisao-codigo' } };
    case 'nivelamento': return { janela: 'nivelamento', params: { distrito: r.distrito ?? 1 } };
    case 'perfil': return { janela: 'perfil', params: {} };
    case 'missao': return { janela: 'pipeline', params: { missao: r.id } };
    case 'missoes': return { janela: 'portal', params: {} };
    case 'modelos': return { janela: 'modelos', params: {} };
    case 'observatorio': return { janela: 'observatorio', params: {} };
    case 'caderno': return { janela: 'caderno', params: {} };
    case 'paineis': return { janela: 'paineis', params: {} };
    case 'inicio': return null;
    default: return r.name.startsWith('selecao') ? { janela: 'rh', params: { rota: r } } : null;
  }
}

/** Link para o início do site (`#/`, `#` ou vazio): "Voltar ao início", "← Sessão de hoje", "Voltar". */
export function ehLinkDoInicio(href: string): boolean {
  return href === '' || href === '#' || href === '#/';
}

export type AcaoDaPonte = { tipo: 'janela'; janela: TipoJanela; params: ParamsJanela } | { tipo: 'sessao' } | { tipo: 'site' };

/**
 * O que a ponte faz com o hash atual. `comeco`: o AuroraOS acabou de montar (a mesa já mostra a Sessão de hoje).
 * `#/` depois disso (Voltar do navegador, link sem clique numa janela) mostra a Sessão de hoje, o início do site;
 * `#/site` recarrega no site; `#/os` e rotas desconhecidas não fazem nada.
 * `evento`: `popstate` com `#/os` é o Voltar entre duas entradas `#/os` (a ponte troca cada link por `#/os` com
 * replaceState), que não dispara `hashchange`: mostra a Sessão de hoje. `popstate` com outro hash não age, porque o
 * `hashchange` daquele hash já atende.
 */
export function acaoDaPonte(hash: string, comeco: boolean, evento: 'hashchange' | 'popstate' = 'hashchange'): AcaoDaPonte | null {
  if (evento === 'popstate') return hash === HASH_DO_OS ? { tipo: 'sessao' } : null;
  if (hash === '#/site') return { tipo: 'site' };
  if (ehLinkDoInicio(hash)) return comeco ? null : { tipo: 'sessao' };
  const pedido = pedidoDaRota(parseRoute(hash));
  return pedido ? { tipo: 'janela', ...pedido } : null;
}

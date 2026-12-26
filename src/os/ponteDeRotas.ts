import type { Route } from '../app/router';
import type { ParamsJanela, TipoJanela } from './janelas/tipos';

/** Hash que abre o AuroraOS no navegador (rota de teste; no app instalado ele abre sempre). */
export const HASH_DO_OS = '#/os';

/**
 * Os links `#/…` das telas reaproveitadas viram pedidos de janela, para nunca trocar o AuroraOS pelo site.
 * `#/` (início) não abre nada: a mesa já é o início.
 */
export function pedidoDaRota(r: Route): { janela: TipoJanela; params: ParamsJanela } | null {
  switch (r.name) {
    case 'caso': return { janela: 'correio', params: { caso: r.id } };
    case 'revisao': return { janela: 'agenda', params: r.item ? { item: r.item } : {} };
    case 'nivelamento': return { janela: 'nivelamento', params: { distrito: r.distrito ?? 1 } };
    case 'perfil': return { janela: 'perfil', params: {} };
    case 'inicio': return null;
    default: return r.name.startsWith('selecao') ? { janela: 'rh', params: { rota: r } } : null;
  }
}

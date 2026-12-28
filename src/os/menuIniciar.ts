import { APPS } from './apps';
import type { TipoJanela } from './janelas/tipos';

/** Um item do menu Iniciar: um app da mesa ou uma das ações fixas do fim do menu. */
export type ItemMenu =
  | { tipo: 'app'; app: TipoJanela; rotulo: string }
  | { tipo: 'sessao' | 'mesa' | 'sair'; rotulo: string };

/** Itens do menu Iniciar: os apps da mesa (na ordem de `appsDaMesa`) e, depois do separador, as ações da casca. */
export function itensDoMenuIniciar(tipos: readonly TipoJanela[]): ItemMenu[] {
  return [
    ...tipos.map((app): ItemMenu => ({ tipo: 'app', app, rotulo: APPS[app].titulo })),
    { tipo: 'sessao', rotulo: 'Sessão de hoje' },
    { tipo: 'mesa', rotulo: 'Mostrar a área de trabalho' },
    { tipo: 'sair', rotulo: 'Encerrar o expediente' },
  ];
}

/** Teclado no menu aberto: setas dão a volta, Home e End vão às pontas. Outra tecla (ou menu vazio): null. */
export function proximoItemDoMenu(atual: number, total: number, tecla: string): number | null {
  if (total <= 0) return null;
  switch (tecla) {
    case 'ArrowDown': return atual < 0 ? 0 : (atual + 1) % total;
    case 'ArrowUp': return atual < 0 ? total - 1 : (atual - 1 + total) % total;
    case 'Home': return 0;
    case 'End': return total - 1;
    default: return null;
  }
}

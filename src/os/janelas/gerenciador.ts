import { APPS } from '../apps';
import type { AcaoJanela, EstadoJanelas, Janela, TipoJanela } from './tipos';

export const ESTADO_INICIAL: EstadoJanelas = { janelas: [], focada: null };

/** Monta o estado: o foco é sempre a janela mais alta que não está minimizada (null se não houver). */
function comFoco(janelas: Janela[]): EstadoJanelas {
  for (let i = janelas.length - 1; i >= 0; i--) if (!janelas[i].minimizada) return { janelas, focada: janelas[i].tipo };
  return { janelas, focada: null };
}

/** Leva a janela ao topo e a restaura, com as mudanças dadas. Janela fechada: mesmo estado. */
function aoTopo(e: EstadoJanelas, tipo: TipoJanela, mudar: (j: Janela) => Janela = (j) => j): EstadoJanelas {
  const j = e.janelas.find((x) => x.tipo === tipo);
  if (!j) return e;
  return comFoco([...e.janelas.filter((x) => x.tipo !== tipo), { ...mudar(j), minimizada: false }]);
}

/** Reducer puro das janelas do AuroraOS (useReducer na casca). Ação que não muda nada devolve o mesmo objeto. */
export function reduzirJanelas(e: EstadoJanelas, a: AcaoJanela): EstadoJanelas {
  switch (a.tipo) {
    case 'abrir': {
      if (!e.janelas.some((j) => j.tipo === a.janela)) {
        return comFoco([...e.janelas, { tipo: a.janela, encaixe: APPS[a.janela].encaixe, minimizada: false, params: a.params ?? {} }]);
      }
      return aoTopo(e, a.janela, (j) => (a.params ? { ...j, params: a.params } : j));
    }
    case 'focar':
      return aoTopo(e, a.janela);
    case 'fechar':
      return e.janelas.some((j) => j.tipo === a.janela) ? comFoco(e.janelas.filter((j) => j.tipo !== a.janela)) : e;
    case 'minimizar': {
      const j = e.janelas.find((x) => x.tipo === a.janela);
      if (!j || j.minimizada) return e;
      return comFoco(e.janelas.map((x) => (x === j ? { ...x, minimizada: true } : x)));
    }
    case 'encaixar':
      return aoTopo(e, a.janela, (j) => ({ ...j, encaixe: a.encaixe }));
    case 'fecharFocada':
      return e.focada ? reduzirJanelas(e, { tipo: 'fechar', janela: e.focada }) : e;
    case 'encaixarFocada':
      return e.focada ? reduzirJanelas(e, { tipo: 'encaixar', janela: e.focada, encaixe: a.encaixe }) : e;
    case 'alternar': {
      // A focada vai para o fundo da pilha e a do topo vem para a frente (restaurada se estava minimizada).
      if (e.janelas.length < 2) {
        const so = e.janelas[0];
        return so && so.minimizada ? aoTopo(e, so.tipo) : e;
      }
      const focada = e.janelas.find((j) => j.tipo === e.focada);
      const resto = e.janelas.filter((j) => j !== focada);
      const pilha = focada ? [focada, ...resto] : e.janelas;
      const topo = pilha[pilha.length - 1];
      return comFoco([...pilha.slice(0, -1), { ...topo, minimizada: false }]);
    }
  }
}

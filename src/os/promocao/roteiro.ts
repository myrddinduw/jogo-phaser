import type { IdPromocao } from '../../progress/carreira';
import { cartaoTecnico, perguntasComportamentais } from '../../selecao/entrevista';

/**
 * Roteiro da conversa de promoção (cerimônia, sem reprovação): perguntas de cartões técnicos e uma comportamental,
 * todas do conteúdo da Sala de Entrevista, e o anúncio do que vem depois. A primeira é a efetivação (sai do estágio);
 * a segunda, a promoção a Pleno. `fim` é o título da tela depois de concluir.
 */
export interface Roteiro { id: IdPromocao; titulo: string; novoCargo: string; cartoesTecnicos: string[]; comportamental: string; anuncio: string; fim: string }

export const ROTEIROS: Record<IdPromocao, Roteiro> = {
  'promocao-1': {
    id: 'promocao-1', titulo: 'Conversa de efetivação: Analista de Dados Júnior', novoCargo: 'Analista de Dados Júnior',
    fim: 'Efetivação concluída: agora seu cargo é Analista de Dados Júnior 🎉',
    cartoesTecnicos: ['sql-tipos-join', 'sql-left-join-where', 'sql-where-having', 'sql-count'],
    comportamental: 'por-que-dados',
    anuncio: 'O Portal de Dados abriu: lá você pede acesso a dados e atende os chamados das áreas.',
  },
  'promocao-2': {
    id: 'promocao-2', titulo: 'Conversa de promoção: Analista de Dados Pleno', novoCargo: 'Analista de Dados Pleno',
    fim: 'Parabéns: agora seu cargo é Analista de Dados Pleno 🎉',
    cartoesTecnicos: ['est-media-mediana', 'py-groupby', 'py-merge'],
    comportamental: 'aprender-rapido',
    anuncio: 'Novas responsabilidades em breve.',
  },
};

export interface PerguntaDoRoteiro { tipo: 'tecnica' | 'comportamental'; id: string; texto: string }

/** As perguntas da conversa, na ordem: as técnicas (texto em português do cartão) e, por último, a comportamental. */
export function perguntasDoRoteiro(r: Roteiro): PerguntaDoRoteiro[] {
  const tecnicas = r.cartoesTecnicos.flatMap((id): PerguntaDoRoteiro[] => {
    const c = cartaoTecnico(id);
    return c ? [{ tipo: 'tecnica', id, texto: c.pergunta.pt }] : [];
  });
  const q = perguntasComportamentais().find((x) => x.id === r.comportamental);
  return q ? [...tecnicas, { tipo: 'comportamental', id: q.id, texto: q.pt }] : tecnicas;
}

/**
 * Catálogo do Portal de Dados: dono, classificação, atualização, linhagem e colunas sensíveis de cada tabela com
 * camada (prefixo bruta_/tratada_/analitica_/controle_). Textos sem algarismo (nada que mude com a semente) e sem
 * citar norma. Tabela confidencial com o pedido sem resposta não pode ser lida no Servidor de dados (erro de
 * permissão, `src/os/servidor/permissao.ts`); "Ver pedido de acesso pendente" leva à missão do pedido (m-01, em que
 * quem joga responde ao pedido de Marketing) e vira leitura quando ela é resolvida. O Terminal comum segue sem
 * conferência de acesso.
 */
import { CAMADAS, camadaDaTabela, type IdCamada } from '../../data/camadas';
import { auroraSchema } from '../../data/schema';
import type { Progress } from '../../progress/model';

export type Classificacao = 'publica' | 'interna' | 'confidencial';
export interface EntradaCatalogo {
  tabela: string; camada: IdCamada; dono: string; classificacao: Classificacao;
  /** Frequência da carga, em texto ("diária, de madrugada"). */
  atualizacao: string;
  /** Tabelas do Aurora de onde os dados vêm; vazio só na camada bruta (chega direto do sistema de origem). */
  origem: string[];
  sensiveis: string[];
  /** Missão que trata o pedido de acesso (só nas confidenciais). */
  missao?: string;
}

/** Botão da tabela confidencial com pedido de acesso esperando resposta (leva ao Pipeline da missão do pedido). */
export const ROTULO_PEDIDO_PENDENTE = 'Ver pedido de acesso pendente';
/** Texto do painel da tabela com pedido pendente. */
export const TEXTO_PEDIDO_PENDENTE = 'Marketing pediu acesso a esta tabela para uma campanha. O pedido espera a sua resposta no Pipeline.';

export const ROTULO_CLASSIFICACAO: Record<Classificacao, string> = { publica: 'Pública', interna: 'Interna', confidencial: 'Confidencial' };

export const CATALOGO: Record<string, Omit<EntradaCatalogo, 'tabela' | 'camada'>> = {
  tratada_clientes_contato: {
    dono: 'Cadastro', classificacao: 'confidencial', atualizacao: 'diária, de madrugada',
    origem: ['clientes'], sensiveis: ['cliente_id'], missao: 'm-01',
  },
  analitica_clientes_segmento: {
    dono: 'Marketing', classificacao: 'publica', atualizacao: 'diária, depois da camada tratada',
    origem: ['tratada_clientes_contato'], sensiveis: [],
  },
  bruta_pix_carga: {
    dono: 'Produtos · Pix', classificacao: 'interna', atualizacao: 'em lotes, de madrugada',
    origem: ['transacoes'], sensiveis: [],
  },
  analitica_pix_diario: {
    dono: 'Produtos · Pix', classificacao: 'publica', atualizacao: 'diária, quando os lotes terminam',
    origem: ['bruta_pix_carga', 'controle_cargas'], sensiveis: [],
  },
  controle_cargas: {
    dono: 'Engenharia de Dados', classificacao: 'interna', atualizacao: 'a cada carga',
    origem: ['bruta_pix_carga'], sensiveis: [],
  },
  bruta_recebimentos: {
    dono: 'Tesouraria', classificacao: 'interna', atualizacao: 'diária, de madrugada',
    origem: [], sensiveis: [],
  },
  bruta_razao_cartoes: {
    dono: 'Contabilidade', classificacao: 'interna', atualizacao: 'diária, no fechamento contábil',
    origem: ['cartoes_transacoes'], sensiveis: [],
  },
  tratada_parcelas: {
    dono: 'Cartões', classificacao: 'interna', atualizacao: 'diária, depois do razão',
    origem: ['bruta_razao_cartoes', 'cartoes_transacoes'], sensiveis: [],
  },
  tratada_estornos: {
    dono: 'Cartões', classificacao: 'interna', atualizacao: 'diária, um dia depois do lançamento',
    origem: ['bruta_razao_cartoes'], sensiveis: [],
  },
};

/** As entradas do catálogo agrupadas pela camada, na ordem de CAMADAS; dentro da camada, na ordem do gerador. */
export function catalogoPorCamada(): Record<IdCamada, EntradaCatalogo[]> {
  const out = Object.fromEntries(CAMADAS.map((c) => [c.id, [] as EntradaCatalogo[]])) as Record<IdCamada, EntradaCatalogo[]>;
  for (const t of auroraSchema()) {
    const camada = camadaDaTabela(t.name);
    const e = CATALOGO[t.name];
    if (camada && e) out[camada].push({ tabela: t.name, camada, ...e });
  }
  return out;
}

/** Confidencial com missão de pedido ainda não resolvida → solicitar; o resto é leitura. */
export function acessoDaTabela(e: EntradaCatalogo, p: Progress): 'leitura' | 'solicitar' {
  if (e.classificacao === 'confidencial' && e.missao && !p.records[e.missao]?.solved) return 'solicitar';
  return 'leitura';
}

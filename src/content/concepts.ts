import { parse } from 'yaml';
import { parseMiniTabela, parseTabela2, prose, type MiniTabela } from './schema';

/**
 * Cartão de conceito (PRIMM: ver, prever, depois fazer). Aparece antes do primeiro caso que usa o conceito
 * e fica acessível pelo botão "Conceito". Formato YAML (content/conceitos/d<N>.yaml):
 *
 *   distrito: 1
 *   cartoes:
 *     - id: null-logica
 *       titulo: ...
 *       resumo: até 4 frases
 *       exemplo_resolvido: { consulta, tabela_mini: { nome: x_mini, colunas: ["id INTEGER"], linhas: [[1]] }, resultado, comentario }
 *         (cartões de JOIN: também tabela_mini_2, outra tabela em _mini com nome diferente, mostrada abaixo da primeira)
 *       exemplo_lacuna: { consulta_com_lacuna: "... ___ ...", opcoes: [...], resposta: 0 }
 *       armadilha: frase curta
 *       distrito: 5   (opcional: o andar do cartão, quando difere do arquivo; ex.: content/conceitos/expressa.yaml)
 *
 * `resultado` usa o mesmo texto das opções de prever-saida (serializeRows). A lacuna é marcada com ___ (uma só)
 * e roda sobre as mesmas mini-tabelas do exemplo resolvido, produzindo o mesmo resultado com a opção certa.
 */
export interface ConceptCard {
  id: string; distrito: number; titulo: string; resumo: string;
  exemploResolvido: { consulta: string; tabelaMini: MiniTabela; tabelaMini2?: MiniTabela; resultado: string; comentario: string };
  exemploLacuna: { consultaComLacuna: string; opcoes: string[]; resposta: number };
  armadilha: string;
}

export const LACUNA = '___';

type Raw = Record<string, unknown>;

/** Conta frases: ponto final, ! ou ? seguidos de espaço ou do fim do texto ("R$ 10.000" não conta). */
export const countSentences = (t: string): number => t.trim().split(/[.!?](?:\s+|$)/).filter((s) => s.trim()).length;

export function parseConcepts(text: string, file: string): ConceptCard[] {
  return validarConcepts(parse(text), file);
}

/** Cartões já lidos do YAML (content/conceitos/*.yaml importado com `?dados`, ver pluginYaml.ts). */
export function validarConcepts(dados: unknown, file: string): ConceptCard[] {
  const raw = dados as Raw;
  const fail = (msg: string): never => { throw new Error(`${file}: ${msg}`); };
  if (!raw || typeof raw.distrito !== 'number') fail('campo obrigatório "distrito"');
  if (!Array.isArray(raw.cartoes) || raw.cartoes.length === 0) fail('"cartoes" deve ser lista com pelo menos um cartão');
  return (raw.cartoes as unknown[]).map((item, i) => {
    const r = (item ?? {}) as Raw;
    const id = typeof r.id === 'string' ? r.id : fail(`cartão ${i + 1} sem "id"`);
    const cfail = (msg: string): never => fail(`${id}: ${msg}`);
    const str = (o: Raw, k: string): string => {
      const v = o[k];
      if (typeof v !== 'string' && typeof v !== 'number') return cfail(`campo obrigatório "${k}"`);
      return String(v).trim();
    };
    if (r.distrito !== undefined && (typeof r.distrito !== 'number' || !Number.isInteger(r.distrito) || r.distrito < 1)) cfail('"distrito" do cartão deve ser um número inteiro a partir de 1');
    const resumo = prose(str(r, 'resumo'));
    if (countSentences(resumo) > 4) cfail(`o resumo tem ${countSentences(resumo)} frases (máximo 4)`);
    const er = (r.exemplo_resolvido ?? cfail('campo obrigatório "exemplo_resolvido"')) as Raw;
    const el = (r.exemplo_lacuna ?? cfail('campo obrigatório "exemplo_lacuna"')) as Raw;
    const tabelaMini = parseMiniTabela(er.tabela_mini, (m) => cfail(`tabela_mini: ${m}`), true);
    const tabelaMini2 = er.tabela_mini_2
      ? parseTabela2(er.tabela_mini_2, tabelaMini, cfail, ['tabela_mini_2', 'tabela_mini'])
      : undefined;
    const consultaComLacuna = str(el, 'consulta_com_lacuna');
    if (consultaComLacuna.split(LACUNA).length !== 2) cfail(`consulta_com_lacuna deve ter exatamente uma lacuna ${LACUNA}`);
    if (!Array.isArray(el.opcoes) || el.opcoes.length < 2) cfail('exemplo_lacuna precisa de pelo menos 2 opcoes');
    const opcoes = (el.opcoes as unknown[]).map(String);
    const resposta = el.resposta;
    if (typeof resposta !== 'number' || !Number.isInteger(resposta) || resposta < 0 || resposta >= opcoes.length) {
      cfail(`resposta ${String(resposta)} do exemplo_lacuna não aponta para uma opção`);
    }
    return {
      id, distrito: (r.distrito ?? raw.distrito) as number, titulo: str(r, 'titulo'), resumo,
      exemploResolvido: { consulta: str(er, 'consulta'), tabelaMini, ...(tabelaMini2 && { tabelaMini2 }), resultado: str(er, 'resultado'), comentario: prose(str(er, 'comentario')) },
      exemploLacuna: { consultaComLacuna, opcoes, resposta: resposta as number },
      armadilha: prose(str(r, 'armadilha')),
    };
  });
}

/** Consulta do exemplo de lacuna com a opção escolhida no lugar de ___. */
export const fillGap = (c: ConceptCard, opcao: number): string =>
  c.exemploLacuna.consultaComLacuna.replace(LACUNA, c.exemploLacuna.opcoes[opcao]);

import type { Case } from '../content/schema';
import { conceptCard, placementOf } from '../content/index';
import { DISTRICTS } from '../map/districts';
import { isDistrictUnlocked, masteredConcepts, type Progress } from './model';

/**
 * O que falta para abrir um distrito (função pura sobre isDistrictUnlocked e masteredConcepts): dominar todos os
 * conceitos dos casos do distrito anterior e resolver o caso-chefe dele. Usada no início (lista e cabeçalho do
 * distrito) e pronta para o mapa (clique no prédio trancado).
 */
export interface ComoAbrir {
  distrito: number; anterior: number;
  dominados: number; total: number;
  /** Ids dos conceitos do distrito anterior ainda não dominados, na ordem dos casos. */
  faltam: string[];
  chefe: { id: string; titulo: string } | null; chefeResolvido: boolean;
  aberto: boolean;
  /** De 0 a 1: conceitos dominados + chefe, sobre o total + 1 (para a barra). */
  fracao: number;
}

/** Frase curta do que é "dominar" pela regra nova (estrelas e domínio premiam lembrar, não tentativa e erro). */
export const O_QUE_E_DOMINAR = 'Dominar um conceito: resolver 3 casos dele sem dica, sem marcar "Chute" e sem passar dos erros '
  + 'tolerados (nenhum na escolha; até 2 entregas erradas no SQL), ou acertar tudo dele no nivelamento. Caso resolvido '
  + 'com ajuda volta a contar quando você acerta a revisão dele sem "Chute".';

export function comoAbrirDistrito(n: number, p: Progress, cases: Case[]): ComoAbrir | null {
  if (n <= 1) return null;
  const prev = cases.filter((c) => c.distrito === n - 1);
  if (prev.length === 0) return null;
  const conceitos = [...new Set(prev.flatMap((c) => c.conceitos))];
  const dominadosSet = masteredConcepts(p, cases);
  const faltam = conceitos.filter((k) => !dominadosSet.has(k));
  const dominados = conceitos.length - faltam.length;
  const boss = prev.find((c) => c.chefe);
  const chefeResolvido = !!boss && !!p.records[boss.id]?.solved;
  return {
    distrito: n, anterior: n - 1, dominados, total: conceitos.length, faltam,
    chefe: boss ? { id: boss.id, titulo: boss.titulo } : null, chefeResolvido,
    aberto: isDistrictUnlocked(n, p, cases),
    fracao: (dominados + (chefeResolvido ? 1 : 0)) / (conceitos.length + 1),
  };
}

const nome = (n: number) => DISTRICTS.find((d) => d.numero === n)?.nome ?? `Distrito ${n}`;
/** "a Tesouraria", "o Arquivo Morto": o artigo vem do nome do distrito. */
const FEMININOS = new Set(['Agência Central', 'Tesouraria', 'Câmara de Compensação', 'Torre de Risco', 'Sala de Máquinas', 'Mesa de Análise', 'Galeria', 'Central de Modelos']);
const com = (art: 'a' | 'de', n: number) => {
  const nm = nome(n);
  const fem = FEMININOS.has(nm);
  return art === 'a' ? `${fem ? 'a' : 'o'} ${nm}` : `${fem ? 'da' : 'do'} ${nm}`;
};

/**
 * `alvo`: o que abre, quando não é o próprio distrito (o Portal de Dados abre com o D4). Sem `alvo`, o nome do
 * distrito, com o artigo de FEMININOS.
 */
export function textoComoAbrir(info: ComoAbrir, alvo?: { nome: string; feminino: boolean }): string {
  const nm = alvo?.nome ?? nome(info.distrito);
  const fem = alvo ? alvo.feminino : FEMININOS.has(nm);
  if (info.aberto) return `${fem ? 'A' : 'O'} ${nm} está ${fem ? 'aberta' : 'aberto'}.`;
  const oAlvo = `${fem ? 'a' : 'o'} ${nm}`;
  const chefe = info.chefe ? `🎯 ${info.chefe.titulo}` : 'o caso-chefe';
  const conceitosOk = info.dominados >= info.total;
  const conceitos = `domine os ${info.total} conceitos ${com('de', info.anterior)} (${info.dominados}/${info.total})`;
  if (conceitosOk) return `Para abrir ${oAlvo}: resolva ${chefe} (conceitos ${com('de', info.anterior)}: ${info.total}/${info.total} ✓)`;
  const pedido = info.chefeResolvido ? `${conceitos} · ${chefe} ✓` : `${conceitos} e resolva ${chefe}`;
  return `Para abrir ${oAlvo}: ${pedido}. ${textoDoQueFalta(info)}`;
}

/** Até MAX_FALTAM_NOMEADOS títulos de conceito; o resto vira "e mais N". */
const MAX_FALTAM_NOMEADOS = 3;

/**
 * Quais conceitos faltam (pelo título do cartão) e, se o distrito anterior tem nivelamento, o caminho por ele.
 * Caso já resolvido não muda o registro: o que destrava é a revisão certa dele ou o nivelamento.
 */
function textoDoQueFalta(info: ComoAbrir): string {
  const titulos = info.faltam.map((k) => conceptCard(k)?.titulo ?? k);
  const nomeados = titulos.slice(0, MAX_FALTAM_NOMEADOS);
  const resto = titulos.length - nomeados.length;
  // "; " separa: os títulos têm vírgulas ("Resumir com COUNT, SUM, AVG, MIN e MAX").
  const lista = resto > 0 ? `${nomeados.join('; ')} e mais ${resto}` : nomeados.join('; ');
  const falta = `${titulos.length === 1 ? 'Falta' : 'Faltam'}: ${lista}.`;
  const nivelamento = placementOf(info.anterior)
    ? ` Acerte a revisão dos casos feitos com ajuda ou faça o Nivelamento ${com('de', info.anterior)}.`
    : ' Acerte a revisão dos casos feitos com ajuda.';
  return falta + nivelamento;
}

/**
 * Avisos do mapa: para cada distrito com casos que ainda está trancado, o texto do que falta (textoComoAbrir).
 * O prédio trancado com aviso responde ao toque mostrando esse texto. Distritos sem casos não entram.
 */
export function avisosDoMapa(p: Progress, cases: Case[]): Map<number, string> {
  const out = new Map<number, string>();
  const comCasos = [...new Set(cases.map((c) => c.distrito))].sort((a, b) => a - b);
  for (const n of comCasos) {
    const info = comoAbrirDistrito(n, p, cases);
    if (info && !info.aberto) out.set(n, textoComoAbrir(info));
  }
  return out;
}

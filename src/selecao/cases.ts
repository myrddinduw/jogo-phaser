import { parse } from 'yaml';
import { prose, type PorQue } from '../content/schema';
import type { CompareRules } from '../engine/types';

/**
 * Sala de Cases (Projeto 2): um estudo de caso em 6 etapas, um YAML por case em content/cases/.
 * Formato no YAML (snake_case; aqui vira camelCase):
 *   id, setor, titulo, empresa (fictícia), contexto (2 a 4 frases), base ('aurora' ou o próprio setor),
 *   etapas: lista na ordem pedido → estrutura → estimativa → sql (ou grafico, só no setor bi) → indicadores → recomendacao.
 * Cada etapa tem `tipo` e `pergunta`; os outros campos dependem do tipo (ver as interfaces abaixo).
 */

export const SETORES = ['telecom', 'banco', 'seguros', 'locacao', 'varejo', 'cimento', 'energia', 'bi'] as const;
export type Setor = (typeof SETORES)[number];
export type BaseCase = 'aurora' | Setor;

/** Lista fixa da autoavaliação da recomendação. */
export const CRITERIOS_RECOMENDACAO = [
  'Respondeu à pergunta de negócio?',
  'Tem pelo menos um número?',
  'Tem um próximo passo?',
  'Cita um risco ou limitação?',
] as const;

/** Múltipla escolha com uma resposta; `porQue` explica cada opção errada (obrigatório para todas). */
export interface Escolha { pergunta: string; opcoes: string[]; resposta: number; porQue: PorQue }
export interface EtapaPedido extends Escolha { tipo: 'pedido' }
export interface EtapaEstrutura extends Escolha { tipo: 'estrutura' }
/** Estimativa estilo Fermi: vale qualquer número dentro de `faixa` (bordas inclusive). */
export interface EtapaEstimativa {
  tipo: 'estimativa'; pergunta: string; unidade: string; faixa: [number, number]; referencia: number; raciocinio: string;
}
/** Consulta no Aurora ou na base do setor; mesma correção dos casos do Projeto 1. */
export interface EtapaSql {
  tipo: 'sql'; pergunta: string; consultaOficial: string; correcao: CompareRules & { antiDecoreba: boolean };
  dicas: string[]; explicacao?: string;
}
/** Só no setor bi: escolher o gráfico certo para cada pergunta do painel (sem SQL). */
export interface EtapaGrafico {
  tipo: 'grafico'; pergunta: string; itens: Escolha[];
  /** Consulta mostrada como "os dados do painel" (roda na base do setor; não é corrigida). */
  consultaApoio?: string;
}
/** Escolher 2 a 3 indicadores: `certos` (2–3 índices) e `aceitaveis` (podem completar a escolha). */
export interface EtapaIndicadores {
  tipo: 'indicadores'; pergunta: string; opcoes: string[]; certos: number[]; aceitaveis: number[]; porQue: PorQue;
}
/** Texto livre de até 3 frases, autoavaliado por `criterios`; `exemplo` é uma boa resposta. */
export interface EtapaRecomendacao {
  tipo: 'recomendacao'; pergunta: string; exemplo: string; criterios: readonly string[];
}
export type EtapaCase = EtapaPedido | EtapaEstrutura | EtapaEstimativa | EtapaSql | EtapaGrafico | EtapaIndicadores | EtapaRecomendacao;
export type TipoEtapa = EtapaCase['tipo'];

export interface SelecaoCase {
  id: string; setor: Setor; titulo: string; empresa: string; contexto: string; base: BaseCase; etapas: EtapaCase[];
}

const ORDEM: TipoEtapa[] = ['pedido', 'estrutura', 'estimativa', 'sql', 'indicadores', 'recomendacao'];

type Raw = Record<string, unknown>;
type Fail = (msg: string) => never;

/** Conta frases: cada ".", "!", "?" ou "…" seguido de espaço ou do fim fecha uma; um resto sem ponto conta como uma. */
export function contarFrases(texto: string): number {
  const t = texto.trim();
  if (!t) return 0;
  const fins = t.match(/[.!?…]+(?=\s|$)/g)?.length ?? 0;
  return /[.!?…]$/.test(t) ? fins : fins + 1;
}

function texto(r: Raw, k: string, fail: Fail): string {
  const v = r[k];
  if (v === undefined || v === null || !String(v).trim()) return fail(`campo obrigatório "${k}"`);
  return String(v).trimEnd();
}

function opcoesDistintas(r: Raw, fail: Fail): string[] {
  if (!Array.isArray(r.opcoes) || r.opcoes.length < 2) return fail('"opcoes" deve ser lista com pelo menos 2 itens');
  const opcoes = r.opcoes.map((x) => String(x).trim());
  if (new Set(opcoes).size !== opcoes.length) fail('há opções repetidas');
  return opcoes;
}

/** `por_que` por índice; precisa cobrir exatamente as opções em `erradas`. */
function porQueDasErradas(v: unknown, nOpcoes: number, erradas: Set<number>, fail: Fail): PorQue {
  if (v !== undefined && v !== null && (typeof v !== 'object' || Array.isArray(v))) fail('"por_que" deve mapear o número da opção para o texto');
  const out: PorQue = {};
  for (const [k, txt] of Object.entries((v ?? {}) as Raw)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= nOpcoes) fail(`"por_que" cita a opção ${k}, que não existe`);
    if (!erradas.has(i)) fail(`"por_que" é só para opções erradas (a ${k} vale como resposta)`);
    if (typeof txt !== 'string' || !txt.trim()) fail(`"por_que" da opção ${k} está vazio`);
    out[i] = prose(String(txt));
  }
  for (const i of erradas) if (!(i in out)) fail(`falta "por_que" da opção ${i}`);
  return out;
}

function escolha(r: Raw, fail: Fail): Escolha {
  const pergunta = prose(texto(r, 'pergunta', fail));
  const opcoes = opcoesDistintas(r, fail);
  const resposta = r.resposta;
  if (typeof resposta !== 'number' || !Number.isInteger(resposta) || resposta < 0 || resposta >= opcoes.length) {
    return fail(`resposta ${String(resposta)} não aponta para uma opção`);
  }
  const erradas = new Set(opcoes.map((_, i) => i).filter((i) => i !== resposta));
  return { pergunta, opcoes, resposta, porQue: porQueDasErradas(r.por_que, opcoes.length, erradas, fail) };
}

function indices(v: unknown, nome: string, n: number, fail: Fail): number[] {
  if (!Array.isArray(v)) return fail(`"${nome}" deve ser lista de índices`);
  const out = v.map((x) => {
    if (typeof x !== 'number' || !Number.isInteger(x) || x < 0 || x >= n) return fail(`"${nome}" cita a opção ${String(x)}, que não existe`);
    return x;
  });
  if (new Set(out).size !== out.length) fail(`"${nome}" repete uma opção`);
  return out;
}

function parseEtapa(r: Raw, tipo: TipoEtapa, fail: Fail): EtapaCase {
  switch (tipo) {
    case 'pedido':
    case 'estrutura':
      return { tipo, ...escolha(r, fail) };
    case 'estimativa': {
      const f = r.faixa;
      if (!Array.isArray(f) || f.length !== 2 || f.some((x) => typeof x !== 'number') || (f[0] as number) > (f[1] as number)) {
        return fail('"faixa" deve ser [min, max] com min ≤ max');
      }
      const faixa: [number, number] = [f[0] as number, f[1] as number];
      const referencia = r.referencia;
      if (typeof referencia !== 'number') return fail('"referencia" deve ser número');
      if (referencia < faixa[0] || referencia > faixa[1]) fail(`a faixa [${faixa[0]}, ${faixa[1]}] não contém a referência ${referencia}`);
      return {
        tipo, pergunta: prose(texto(r, 'pergunta', fail)), unidade: texto(r, 'unidade', fail).trim(), faixa, referencia,
        raciocinio: prose(texto(r, 'raciocinio', fail)),
      };
    }
    case 'sql': {
      const corr = (r.correcao ?? {}) as Raw;
      const dicas = r.dicas === undefined || r.dicas === null ? [] : Array.isArray(r.dicas) ? r.dicas.map(String) : fail('"dicas" deve ser lista');
      return {
        tipo, pergunta: prose(texto(r, 'pergunta', fail)), consultaOficial: texto(r, 'consulta_oficial', fail),
        correcao: {
          ordem: corr.ordem === true, tolerancia: typeof corr.tolerancia === 'number' ? corr.tolerancia : 0.001,
          nomesColunas: corr.nomes_colunas === true, antiDecoreba: corr.anti_decoreba === true,
        },
        dicas, explicacao: r.explicacao ? prose(String(r.explicacao)) : undefined,
      };
    }
    case 'grafico': {
      if (!Array.isArray(r.itens) || r.itens.length === 0) return fail('"itens" deve ser lista com pelo menos uma pergunta');
      const itens = (r.itens as unknown[]).map((it, i) => escolha((it ?? {}) as Raw, (m) => fail(`item ${i + 1}: ${m}`)));
      return {
        tipo, pergunta: prose(texto(r, 'pergunta', fail)), itens,
        consultaApoio: r.consulta_apoio ? String(r.consulta_apoio).trimEnd() : undefined,
      };
    }
    case 'indicadores': {
      const opcoes = opcoesDistintas(r, fail);
      const certos = indices(r.certos, 'certos', opcoes.length, fail);
      if (certos.length < 2 || certos.length > 3) fail('"certos" deve ter 2 ou 3 índices');
      const aceitaveis = r.aceitaveis === undefined || r.aceitaveis === null ? [] : indices(r.aceitaveis, 'aceitaveis', opcoes.length, fail);
      for (const i of aceitaveis) if (certos.includes(i)) fail(`a opção ${i} está em "certos" e em "aceitaveis"`);
      const erradas = new Set(opcoes.map((_, i) => i).filter((i) => !certos.includes(i) && !aceitaveis.includes(i)));
      return {
        tipo, pergunta: prose(texto(r, 'pergunta', fail)), opcoes, certos, aceitaveis,
        porQue: porQueDasErradas(r.por_que, opcoes.length, erradas, fail),
      };
    }
    case 'recomendacao': {
      const exemplo = prose(texto(r, 'exemplo', fail));
      if (contarFrases(exemplo) > 3) fail('"exemplo" deve ter até 3 frases');
      return { tipo, pergunta: prose(texto(r, 'pergunta', fail)), exemplo, criterios: CRITERIOS_RECOMENDACAO };
    }
  }
}

export function parseSelecaoCase(text: string, file: string): SelecaoCase {
  let dados: unknown;
  try { dados = parse(text); } catch (e) { throw new Error(`${file}: YAML inválido (${(e as Error).message})`); }
  return validarSelecaoCase(dados, file);
}

/** Case já lido do YAML (content/cases/*.yaml importado com `?dados`, ver src/content/pluginYaml.ts). */
export function validarSelecaoCase(dados: unknown, file: string): SelecaoCase {
  const fail: Fail = (msg) => { throw new Error(`${file}: ${msg}`); };
  const raw = dados as Raw;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('arquivo vazio');

  const setor = texto(raw, 'setor', fail) as Setor;
  if (!SETORES.includes(setor)) fail(`setor desconhecido "${setor}" (use: ${SETORES.join(', ')})`);
  const base = texto(raw, 'base', fail) as BaseCase;
  if (base !== 'aurora' && base !== setor) fail(`"base" deve ser "aurora" ou o próprio setor (${setor})`);
  const contexto = prose(texto(raw, 'contexto', fail));
  const frases = contarFrases(contexto);
  if (frases < 2 || frases > 4) fail(`"contexto" deve ter de 2 a 4 frases (tem ${frases})`);

  if (!Array.isArray(raw.etapas) || raw.etapas.length !== ORDEM.length) fail(`"etapas" deve ser lista com ${ORDEM.length} etapas`);
  const etapas = (raw.etapas as unknown[]).map((e, i) => {
    const efail: Fail = (m) => fail(`etapa ${i + 1}: ${m}`);
    const r = (e ?? {}) as Raw;
    const tipo = String(r.tipo) as TipoEtapa;
    const esperado = ORDEM[i];
    if (esperado === 'sql' && tipo === 'grafico') {
      if (setor !== 'bi') efail('"grafico" só vale no setor bi');
    } else if (tipo !== esperado) efail(`etapa ${i + 1} deve ser "${esperado}" (veio "${tipo}")`);
    return parseEtapa(r, tipo, efail);
  });

  return {
    id: texto(raw, 'id', fail).trim(), setor, titulo: texto(raw, 'titulo', fail).trim(), empresa: texto(raw, 'empresa', fail).trim(),
    contexto, base, etapas,
  };
}

/** A estimativa vale se cair na faixa (bordas inclusive). */
export const corrigirEstimativa = (e: EtapaEstimativa, valor: number): boolean =>
  Number.isFinite(valor) && valor >= e.faixa[0] && valor <= e.faixa[1];

/**
 * Indicadores: 2 ou 3 escolhas distintas, nenhuma fora de certos ∪ aceitáveis, e pelo menos 2 dos certos
 * (com 2 certos, os dois; um aceitável pode ser o 3º).
 */
export function corrigirIndicadores(e: EtapaIndicadores, escolhidos: number[]): boolean {
  if (escolhidos.length < 2 || escolhidos.length > 3 || new Set(escolhidos).size !== escolhidos.length) return false;
  if (escolhidos.some((i) => !e.certos.includes(i) && !e.aceitaveis.includes(i))) return false;
  return escolhidos.filter((i) => e.certos.includes(i)).length >= Math.min(2, e.certos.length);
}

const caseFiles = import.meta.glob('/content/cases/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;
let cache: SelecaoCase[] | null = null;

/** Os cases de content/cases/, na ordem dos nomes de arquivo (01-…, 02-…). */
export function allSelecaoCases(): SelecaoCase[] {
  cache ??= Object.keys(caseFiles).sort().map((file) => validarSelecaoCase(caseFiles[file], file));
  return cache;
}

export const selecaoCaseById = (id: string): SelecaoCase | undefined => allSelecaoCases().find((c) => c.id === id);

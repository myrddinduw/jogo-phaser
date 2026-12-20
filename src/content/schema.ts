import { parse } from 'yaml';
import type { CompareRules } from '../engine/types';

export const TIPOS = ['investigacao', 'prever-saida', 'achar-erro', 'dados-sujos', 'logica', 'montar-pecas'] as const;
export type Tipo = (typeof TIPOS)[number];

export interface MiniTabela { nome: string; colunas: string[]; linhas: (string | number | null)[][] }

export interface Case {
  id: string; distrito: number; ordem: number; titulo: string; tipo: Tipo; conceitos: string[]; chefe: boolean;
  historia: string; pergunta: string; pistas: string[]; dicas: [string, string, string]; explicacao: string;
  alternativa?: string; consultaOficial?: string; permiteVazio: boolean;
  correcao: CompareRules & { antiDecoreba: boolean };
  consultaErrada?: string; linhaDoErro?: number;
  consulta?: string; tabela?: MiniTabela;
  opcoes?: string[]; resposta?: number;
  pecas?: string[]; respostaPecas?: number[];
}

export interface PlacementItem { id: string; pergunta: string; opcoes: string[]; resposta: number; conceitos: string[] }

const MOBILE: Tipo[] = ['prever-saida', 'logica', 'montar-pecas', 'achar-erro'];
export const isMobileFriendly = (c: Case): boolean => MOBILE.includes(c.tipo);

/** Formata linhas como nas opções de "prever a saída": "1, Ana | 2, NULL". */
export function serializeRows(rows: (string | null)[][]): string {
  if (rows.length === 0) return '(nenhuma linha)';
  return rows.map((r) => r.map((v) => (v === null ? 'NULL' : v)).join(', ')).join(' | ');
}

type Raw = Record<string, unknown>;

/** Texto corrido: quebra simples vira espaço; linha em branco e itens "1)" ou "-" mantêm a quebra. */
export function prose(text: string): string {
  return text.trim().split(/\n\s*\n/).map((par) => par.replace(/\n(?!\s*(\d+\)|-\s|•))/g, ' ').replace(/[ \t]+/g, ' ')).join('\n\n');
}

export function parseCase(text: string, file: string): Case {
  const fail = (msg: string): never => { throw new Error(`${file}: ${msg}`); };
  let raw: Raw;
  try { raw = parse(text) as Raw; } catch (e) { return fail(`YAML inválido (${(e as Error).message})`); }
  if (!raw || typeof raw !== 'object') fail('arquivo vazio');
  const str = (k: string, required = true): string | undefined => {
    const v = raw[k];
    if (v === undefined || v === null) return required ? fail(`campo obrigatório "${k}"`) : undefined;
    return String(v).trimEnd();
  };
  const num = (k: string, required = true): number | undefined => {
    const v = raw[k];
    if (v === undefined || v === null) return required ? fail(`campo obrigatório "${k}"`) : undefined;
    if (typeof v !== 'number') return fail(`"${k}" deve ser número`);
    return v;
  };
  const strList = (k: string, required = true): string[] | undefined => {
    const v = raw[k];
    if (v === undefined || v === null) return required ? fail(`campo obrigatório "${k}"`) : undefined;
    if (!Array.isArray(v)) return fail(`"${k}" deve ser lista`);
    return v.map((x) => String(x));
  };

  const tipo = str('tipo') as Tipo;
  if (!TIPOS.includes(tipo)) fail(`tipo desconhecido "${tipo}" (use: ${TIPOS.join(', ')})`);
  const dicas = strList('dicas')!;
  if (dicas.length !== 3) fail(`precisa de exatamente 3 dicas (tem ${dicas.length})`);
  const corr = (raw.correcao ?? {}) as Raw;

  const c: Case = {
    id: str('id')!, distrito: num('distrito')!, ordem: num('ordem')!, titulo: str('titulo')!, tipo,
    conceitos: strList('conceitos')!, chefe: raw.chefe === true,
    historia: prose(str('historia')!), pergunta: prose(str('pergunta')!), pistas: strList('pistas', false) ?? [],
    dicas: dicas as [string, string, string], explicacao: prose(str('explicacao')!), alternativa: str('alternativa', false),
    consultaOficial: str('consulta_oficial', false), permiteVazio: raw.permite_vazio === true,
    correcao: {
      ordem: corr.ordem === true,
      tolerancia: typeof corr.tolerancia === 'number' ? corr.tolerancia : 0.001,
      nomesColunas: corr.nomes_colunas === true,
      antiDecoreba: corr.anti_decoreba === true,
    },
    consultaErrada: str('consulta_errada', false), linhaDoErro: num('linha_do_erro', false),
    consulta: str('consulta', false), opcoes: strList('opcoes', false), resposta: num('resposta', false),
    pecas: strList('pecas', false),
    respostaPecas: Array.isArray(raw.resposta_pecas) ? (raw.resposta_pecas as unknown[]).map(Number) : undefined,
  };
  if (raw.tabela) {
    const t = raw.tabela as Raw;
    c.tabela = { nome: String(t.nome), colunas: (t.colunas as unknown[]).map(String), linhas: t.linhas as MiniTabela['linhas'] };
  }

  const need = (k: keyof Case, yamlKey: string) => { if (c[k] === undefined) fail(`tipo ${tipo} exige "${yamlKey}"`); };
  if (tipo === 'investigacao' || tipo === 'dados-sujos' || tipo === 'achar-erro' || tipo === 'montar-pecas') need('consultaOficial', 'consulta_oficial');
  if (tipo === 'achar-erro') { need('consultaErrada', 'consulta_errada'); need('linhaDoErro', 'linha_do_erro'); }
  if (tipo === 'prever-saida') { need('consulta', 'consulta'); need('tabela', 'tabela'); }
  if (tipo === 'prever-saida' || tipo === 'logica') {
    need('opcoes', 'opcoes'); need('resposta', 'resposta');
    if (c.resposta! < 0 || c.resposta! >= c.opcoes!.length) fail(`resposta ${c.resposta} não aponta para uma opção`);
  }
  if (tipo === 'montar-pecas') {
    need('pecas', 'pecas'); need('respostaPecas', 'resposta_pecas');
    if (c.respostaPecas!.some((i) => i < 0 || i >= c.pecas!.length)) fail('resposta_pecas aponta para peça inexistente');
  }
  return c;
}

export function parsePlacement(text: string, file: string): { distrito: number; itens: PlacementItem[] } {
  const raw = parse(text) as { distrito: number; itens: PlacementItem[] };
  for (const it of raw.itens) {
    if (!it.id || !it.pergunta || !Array.isArray(it.opcoes) || !Array.isArray(it.conceitos)) throw new Error(`${file}: item incompleto ${it.id ?? ''}`);
    if (it.resposta < 0 || it.resposta >= it.opcoes.length) throw new Error(`${file}: resposta inválida em ${it.id}`);
  }
  return raw;
}

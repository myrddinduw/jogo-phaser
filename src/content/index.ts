import { validarConcepts, type ConceptCard } from './concepts';
import { carregarExpressa } from './expressa';
import { carregarRevisaoCodigo } from './revisaoCodigo';
import { parseMissao, validarCase, validarMissao, validarPlacement, type Case, type Placement, type PlacementItem } from './schema';

// `?dados`: o YAML chega já lido no build (src/content/pluginYaml.ts); aqui só a validação do formato.
const caseFiles = import.meta.glob('/content/d*/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;
const placementFiles = import.meta.glob('/content/nivelamento/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;
const missaoFiles = import.meta.glob('/content/missoes/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;
const expressaFiles = import.meta.glob('/content/expressa/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;
const revisaoCodigoFiles = import.meta.glob('/content/revisao/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;
const conceptFiles = import.meta.glob('/content/conceitos/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;

let cache: Case[] | null = null;
let conceptCache: ConceptCard[] | null = null;

export function allCases(): Case[] {
  if (!cache) {
    cache = Object.entries(caseFiles)
      .map(([file, dados]) => validarCase(dados, file))
      .sort((a, b) => a.distrito - b.distrito || a.ordem - b.ordem);
  }
  return cache;
}

export const caseById = (id: string): Case | undefined => allCases().find((c) => c.id === id);
export const casesOfDistrict = (n: number): Case[] => allCases().filter((c) => c.distrito === n);

/**
 * Missões de dados (content/missoes/*.yaml), lidas por parseMissao e ordenadas por `ordem`. Ficam fora de allCases():
 * domínio, desbloqueio, Sessão de hoje e revisão espaçada não as veem.
 */
export function carregarMissoes(files: Record<string, string>): Case[] {
  return ordenarMissoes(Object.entries(files).map(([file, text]) => parseMissao(text, file)));
}
const ordenarMissoes = (ms: Case[]): Case[] => ms.sort((a, b) => a.ordem - b.ordem);

let missaoCache: Case[] | null = null;
export function allMissoes(): Case[] {
  missaoCache ??= ordenarMissoes(Object.entries(missaoFiles).map(([file, dados]) => validarMissao(dados, file)));
  return missaoCache;
}
export const missaoById = (id: string): Case | undefined => allMissoes().find((c) => c.id === id);

/** Trilha expressa de entrevista (content/expressa, ids x-NN): fora de allCases(), como as missões. */
let expressaCache: Case[] | null = null;
export function allExpressa(): Case[] {
  expressaCache ??= carregarExpressa(expressaFiles);
  return expressaCache;
}
export const expressaById = (id: string): Case | undefined => allExpressa().find((c) => c.id === id);

/** Revisão de código de colega (content/revisao, ids r-NN, tipo revisar): fora de allCases(), como a trilha expressa. */
let revisaoCodigoCache: Case[] | null = null;
export function allRevisaoCodigo(): Case[] {
  revisaoCodigoCache ??= carregarRevisaoCodigo(revisaoCodigoFiles);
  return revisaoCodigoCache;
}
export const revisaoCodigoById = (id: string): Case | undefined => allRevisaoCodigo().find((c) => c.id === id);

let placementCache: Placement[] | null = null;

/** Nivelamento de um distrito (arquivo content/nivelamento/d<N>.yaml), ou undefined se o distrito ainda não tem. */
export function placementOf(distrito: number): Placement | undefined {
  placementCache ??= Object.entries(placementFiles).map(([file, dados]) => validarPlacement(dados, file));
  return placementCache.find((p) => p.distrito === distrito);
}

export const placementItems = (distrito: number): PlacementItem[] => placementOf(distrito)?.itens ?? [];

export function allConceptCards(): ConceptCard[] {
  conceptCache ??= Object.entries(conceptFiles).flatMap(([file, dados]) => validarConcepts(dados, file));
  return conceptCache;
}

export const conceptCard = (id: string): ConceptCard | undefined => allConceptCards().find((c) => c.id === id);
export const conceptCards = (distrito: number): ConceptCard[] => allConceptCards().filter((c) => c.distrito === distrito);

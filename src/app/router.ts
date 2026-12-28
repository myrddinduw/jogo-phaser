import type { CategoriaAptidao } from '../aptidao/types';
import type { Case } from '../content/schema';

export type Route =
  | { name: 'inicio' }
  | { name: 'caso'; id: string }
  /** Missões de dados (Portal de Dados): a lista em #/missoes e uma missão em #/missao/<id>. */
  | { name: 'missoes' }
  | { name: 'missao'; id: string }
  /** Trilha expressa de entrevista (content/expressa); cada caso abre em #/caso/x-NN. */
  | { name: 'expressa' }
  /** Revisão de código de colega (content/revisao); cada caso abre em #/caso/r-NN. Não confundir com #/revisao. */
  | { name: 'revisao-codigo' }
  /** Central de Modelos de crédito (src/modelos, src/ui/modelos): 5 etapas guiadas sobre um score sintético. */
  | { name: 'modelos' }
  /** Observatório: estatística por simulação (src/observatorio), sem DuckDB. */
  | { name: 'observatorio' }
  /** Caderno (notebook) de SQL (src/caderno, src/ui/caderno); no modo leve fica 📌 para o computador. */
  | { name: 'caderno' }
  /** Painéis: montar o painel de um pedido no estilo BI e ler a crítica (src/paineis), sem DuckDB. */
  | { name: 'paineis' }
  /** `item`: abre a fila nesse item (link do item da Trilha na Sessão de hoje), em #/revisao/<item>. */
  | { name: 'revisao'; item?: string }
  | { name: 'nivelamento'; distrito?: number }
  | { name: 'perfil' }
  | { name: 'selecao' }
  /** `pergunta`: aberta pelo modo Seleção da Sessão de hoje, direto no treino dessa pergunta. */
  | { name: 'selecao-entrevista'; pergunta?: string }
  | { name: 'selecao-cases' }
  | { name: 'selecao-case'; id: string }
  | { name: 'selecao-testes' }
  | { name: 'selecao-simulado'; tipo: 10 | 20 }
  /** Simulado de entrevista técnica (30 min, src/selecao/simuladoTecnico.ts). */
  | { name: 'selecao-entrevista-tecnica' }
  /** `sessao`: aberto pelo item da Trilha na Sessão de hoje (#/selecao/treino/<categoria>/sessao). */
  /** `umaQuestao`: aberto pelo modo Seleção (#/selecao/treino/<categoria>/selecao), termina na 1ª questão. */
  | { name: 'selecao-treino'; categoria: CategoriaAptidao; sessao?: true; umaQuestao?: true };

const SIMPLE = ['revisao', 'nivelamento', 'perfil', 'missoes', 'expressa', 'revisao-codigo', 'modelos', 'observatorio', 'caderno', 'paineis'] as const;

/** Rotas da Trilha de Seleção (`#/selecao…`), todas carregadas sob demanda em `TelasSelecao`. */
export const ehRotaDeSelecao = (r: Route): boolean => r.name.startsWith('selecao');

/** Categorias aceitas em #/selecao/treino/<categoria>. Cópia de CATEGORIAS (src/aptidao) para o roteador não
 * puxar os geradores para o pacote principal; um teste confere que as duas listas são iguais. */
export const CATEGORIAS_ROTA = ['sequencias', 'matrizes', 'porcentagem', 'tabelas', 'logica', 'deducao', 'velocidade', 'metricas'] as const satisfies readonly CategoriaAptidao[];

/**
 * Lê a rota do hash. Aceita também a URL a partir da query (`?code=abc#/caso/d1-03`): a query é do retorno do
 * login (PKCE) e é ignorada, assim como uma query depois do hash (`#/perfil?code=abc`).
 */
export function parseRoute(hash: string): Route {
  const i = hash.indexOf('#');
  const h = i >= 0 ? hash.slice(i) : hash.startsWith('?') ? '' : hash;
  const parts = h.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  if (parts[0] === 'caso' && parts[1]) return { name: 'caso', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'missao' && parts[1]) return { name: 'missao', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'revisao' && parts.length === 2) return { name: 'revisao', item: decodeURIComponent(parts[1]) };
  if (parts[0] === 'selecao' && parts[1] === 'entrevista' && parts.length === 2) return { name: 'selecao-entrevista' };
  if (parts[0] === 'selecao' && parts[1] === 'entrevista' && parts[2] === 'treinar' && parts[3] && parts.length === 4) {
    return { name: 'selecao-entrevista', pergunta: decodeURIComponent(parts[3]) };
  }
  if (parts[0] === 'selecao' && parts[1] === 'entrevista-tecnica' && parts.length === 2) return { name: 'selecao-entrevista-tecnica' };
  if (parts[0] === 'selecao' && parts[1] === 'cases' && parts.length === 2) return { name: 'selecao-cases' };
  if (parts[0] === 'selecao' && parts[1] === 'case' && parts[2]) return { name: 'selecao-case', id: decodeURIComponent(parts[2]) };
  if (parts[0] === 'selecao' && parts.length === 1) return { name: 'selecao' };
  if (parts[0] === 'selecao') {
    if (parts[1] === 'testes' && parts.length === 2) return { name: 'selecao-testes' };
    if (parts[1] === 'simulado' && parts.length === 3 && (parts[2] === '10' || parts[2] === '20')) return { name: 'selecao-simulado', tipo: parts[2] === '10' ? 10 : 20 };
    const cat = CATEGORIAS_ROTA.find((c) => c === parts[2]);
    if (parts[1] === 'treino' && parts.length === 3 && cat) return { name: 'selecao-treino', categoria: cat };
    if (parts[1] === 'treino' && parts.length === 4 && parts[3] === 'sessao' && cat) return { name: 'selecao-treino', categoria: cat, sessao: true };
    if (parts[1] === 'treino' && parts.length === 4 && parts[3] === 'selecao' && cat) return { name: 'selecao-treino', categoria: cat, sessao: true, umaQuestao: true };
  }
  if (parts[0] === 'nivelamento' && parts.length === 2 && /^[1-9]\d*$/.test(parts[1])) return { name: 'nivelamento', distrito: Number(parts[1]) };
  const simple = SIMPLE.find((s) => s === parts[0]);
  if (simple && parts.length === 1) return { name: simple };
  return { name: 'inicio' };
}

export function routeToHash(r: Route): string {
  if (r.name === 'caso') return `#/caso/${encodeURIComponent(r.id)}`;
  if (r.name === 'missao') return `#/missao/${encodeURIComponent(r.id)}`;
  if (r.name === 'inicio') return '#/';
  if (r.name === 'revisao' && r.item) return `#/revisao/${encodeURIComponent(r.item)}`;
  if (r.name === 'selecao') return '#/selecao';
  if (r.name === 'selecao-entrevista') return r.pergunta ? `#/selecao/entrevista/treinar/${encodeURIComponent(r.pergunta)}` : '#/selecao/entrevista';
  if (r.name === 'selecao-cases') return '#/selecao/cases';
  if (r.name === 'selecao-entrevista-tecnica') return '#/selecao/entrevista-tecnica';
  if (r.name === 'selecao-case') return `#/selecao/case/${encodeURIComponent(r.id)}`;
  if (r.name === 'selecao-testes') return '#/selecao/testes';
  if (r.name === 'selecao-simulado') return `#/selecao/simulado/${r.tipo}`;
  if (r.name === 'nivelamento' && r.distrito && r.distrito !== 1) return `#/nivelamento/${r.distrito}`;
  if (r.name === 'selecao-treino') return `#/selecao/treino/${r.categoria}${r.umaQuestao ? '/selecao' : r.sessao ? '/sessao' : ''}`;
  return `#/${r.name}`;
}

/** Rota de um caso: a missão de dados abre em #/missao/<id>, o caso dos distritos em #/caso/<id>. */
export function rotaDoCaso(c: Pick<Case, 'id' | 'missao'>): Route {
  return c.missao ? { name: 'missao', id: c.id } : { name: 'caso', id: c.id };
}

// ---- Volta do login por link (PKCE) ----

const AUTH_PARAMS = ['code', 'error', 'error_code', 'error_description'];
/** A query tem parâmetros do retorno do login (código PKCE ou erro, como link vencido)? */
export function authParamsIn(search: string): boolean {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return AUTH_PARAMS.some((k) => q.has(k));
}

/** Caminho limpo (sem os parâmetros do login) para history.replaceState, com o hash dado ou o atual. */
export function cleanAuthUrl(href: string, hash: string | null): string {
  const url = new URL(href);
  for (const k of AUTH_PARAMS) url.searchParams.delete(k);
  const h = hash ?? url.hash;
  return url.pathname + url.search + (h && h !== '#' ? h : '');
}

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export interface RouteStores { session?: KV; local?: KV }
export const RETURN_KEY = 'detetive.retorno';
const VALIDADE_MS = 60 * 60 * 1000; // a cópia local vale por 1 hora (o link do e-mail também vence)
const HASH_DO_JOGO = /^#\/[\w\-/%.]*$/;

function defaultStores(): RouteStores {
  const get = (f: () => Storage): KV | undefined => { try { const s = f(); s.getItem('x'); return s; } catch { return undefined; } };
  return { session: get(() => window.sessionStorage), local: get(() => window.localStorage) };
}

/**
 * Guarda a rota atual antes de pedir o link de login. Fica no sessionStorage e, com data, numa cópia no
 * localStorage: o link do e-mail costuma abrir em outra aba, onde o sessionStorage está vazio.
 */
export function rememberRoute(hash: string, stores: RouteStores = defaultStores(), now = new Date()): void {
  if (!HASH_DO_JOGO.test(hash)) return;
  try { stores.session?.setItem(RETURN_KEY, hash); } catch { /* sem armazenamento */ }
  try { stores.local?.setItem(RETURN_KEY, JSON.stringify({ hash, at: now.getTime() })); } catch { /* sem armazenamento */ }
}

/** Devolve (uma vez só) a rota guardada antes do login, ou null. */
export function takeRememberedRoute(stores: RouteStores = defaultStores(), now = new Date()): string | null {
  let hash: string | null = null;
  try { hash = stores.session?.getItem(RETURN_KEY) ?? null; } catch { /* ignora */ }
  if (!hash) {
    try {
      const c = JSON.parse(stores.local?.getItem(RETURN_KEY) ?? 'null') as { hash?: string; at?: number } | null;
      if (c?.hash && typeof c.at === 'number' && now.getTime() - c.at <= VALIDADE_MS) hash = c.hash;
    } catch { /* ignora */ }
  }
  try { stores.session?.removeItem(RETURN_KEY); stores.local?.removeItem(RETURN_KEY); } catch { /* ignora */ }
  return hash && HASH_DO_JOGO.test(hash) ? hash : null;
}

/**
 * Depois que o Supabase trocou o ?code= pela sessão: limpa a query com history.replaceState e volta para a
 * rota onde a pessoa estava. Chamar só quando a página abriu com parâmetros de login (authParamsIn).
 */
export function finishLoginRedirect(): void {
  const volta = takeRememberedRoute();
  const destino = cleanAuthUrl(location.href, volta ?? (location.hash || null));
  const antes = location.hash;
  history.replaceState(history.state, '', destino);
  if (location.hash !== antes) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

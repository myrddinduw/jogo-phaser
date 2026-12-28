/**
 * Investigação em etapas (como o d2-14, paradoxo de Simpson): a tela mostra uma etapa por vez, corrige pela consulta
 * oficial dela e só libera a seguinte depois do acerto; o caso só fica resolvido na última. Dicas e entregas erradas
 * contam no caso todo (a tolerância de entregas erradas é um total de 2 por etapa SQL, somado no caso: errosToleradosDoDesafio).
 * Missões (content/missoes) misturam etapas SQL e de escolha (desfechoDaEntrega).
 * Regras puras, testadas em tests/etapas.test.ts.
 */
import type { Case, Etapa } from '../content/schema';

/** As etapas do caso; um caso sem `etapas` é uma etapa SQL só, com a pergunta e a consulta oficial dele. */
export function etapasDoCaso(c: Pick<Case, 'pergunta' | 'consultaOficial' | 'correcao' | 'etapas'>): Etapa[] {
  if (c.etapas && c.etapas.length > 0) return c.etapas;
  return [{ tipo: 'sql', pergunta: c.pergunta, consultaOficial: c.consultaOficial ?? '', correcao: c.correcao }];
}

/**
 * O caso visto da etapa i. Etapa SQL: pergunta, consulta oficial e correção da etapa; o anti-decoreba é o do caso, e o
 * sem_diff vale se estiver no caso ou na etapa.
 * Etapa de escolha (missões): vira um caso `logica` sem confiança nem tempo, com id próprio (`m-01-e2`) só para a
 * semente do embaralhamento das opções; a tela grava sempre no id original do caso.
 */
export function casoDaEtapa(c: Case, i: number): Case {
  if (!c.etapas || c.etapas.length === 0) return c;
  const k = Math.max(0, Math.min(i, c.etapas.length - 1));
  const e = c.etapas[k];
  if (e.tipo === 'escolha') {
    return {
      ...c, id: `${c.id}-e${k + 1}`, tipo: 'logica', pergunta: e.pergunta, opcoes: e.opcoes, resposta: e.resposta, porQue: e.porQue,
      pedirConfianca: false, tempoLimite: undefined,
    };
  }
  const semDiff = c.semDiff === true || e.semDiff === true;
  return {
    ...c, pergunta: e.pergunta, consultaOficial: e.consultaOficial, correcao: { ...e.correcao, antiDecoreba: c.correcao.antiDecoreba },
    ...(semDiff ? { semDiff } : {}),
  };
}

/** Consultas oficiais das etapas SQL (as de escolha não têm). */
export function consultasDasEtapas(c: Pick<Case, 'etapas'>): string[] {
  return (c.etapas ?? []).flatMap((e) => (e.tipo === 'sql' ? [e.consultaOficial] : []));
}

/** Depois de uma entrega na etapa `atual` (0 = primeira) de `total`. */
export function avancarEtapa(atual: number, total: number, correto: boolean): { etapa: number; resolvido: boolean; avancou: boolean } {
  if (!correto) return { etapa: atual, resolvido: false, avancou: false };
  if (atual + 1 < total) return { etapa: atual + 1, resolvido: false, avancou: true };
  return { etapa: atual, resolvido: true, avancou: false };
}

export interface Desfecho { etapa: number; resolvido: boolean; avancou: boolean; gravar: 'nada' | 'erro' | 'acerto' | 'revelado' }

/**
 * Desfecho de uma entrega numa etapa, com o que gravar no progresso. `revelado`: a etapa de escolha mostrou a
 * resposta depois do limite de tentativas. Antes da última etapa, a revelação conta como erro e abre a seguinte (a
 * missão não fica resolvida nem perde o andamento); na última, encerra como nos casos de escolha (1 estrela).
 * - errado: grava erro e fica na etapa;
 * - certo antes da última: não grava nada e avança; certo na última: grava acerto e resolve.
 */
export function desfechoDaEntrega(atual: number, total: number, e: { correto: boolean; revelado?: boolean }): Desfecho {
  const ultima = atual + 1 >= total;
  if (!e.correto && e.revelado) {
    return ultima ? { etapa: atual, resolvido: true, avancou: false, gravar: 'revelado' } : { etapa: atual + 1, resolvido: false, avancou: true, gravar: 'erro' };
  }
  if (!e.correto) return { etapa: atual, resolvido: false, avancou: false, gravar: 'erro' };
  return ultima ? { etapa: atual, resolvido: true, avancou: false, gravar: 'acerto' } : { etapa: atual + 1, resolvido: false, avancou: true, gravar: 'nada' };
}

/** Etapa em que abrir, a partir da guardada (ajustada se o caso mudou de tamanho). */
export function etapaInicial(guardada: number | undefined, total: number): number {
  if (guardada === undefined || !Number.isInteger(guardada)) return 0;
  return Math.max(0, Math.min(guardada, total - 1));
}

// Etapa em que quem joga parou e quantas dicas já tinha aberto, só neste aparelho (localStorage, fora do progresso
// sincronizado), com cópia em memória. As dicas vão junto porque o acerto de etapa intermediária não grava nada no
// progresso: sem elas, sair e voltar zeraria as dicas e o caso valeria 3 estrelas.
const KEY = (id: string) => `detetive:etapa:${id}`;
// Os erros das etapas de escolha também (errosToleradosDaEntrega os conta à parte da tolerância das etapas SQL).
interface Guardado { etapa: number; dicas: number; errosEscolha?: number }
const memoria = new Map<string, Guardado>();

/** Lê o valor guardado: JSON {etapa, dicas} ou, no formato antigo, só o número da etapa. */
export function lerEtapaGuardada(raw: string | null): Guardado | undefined {
  if (raw === null) return undefined;
  if (/^\d+$/.test(raw)) return { etapa: Number(raw), dicas: 0 };
  try {
    const v = JSON.parse(raw) as Partial<Guardado>;
    if (typeof v?.etapa !== 'number') return undefined;
    const g: Guardado = { etapa: v.etapa, dicas: typeof v.dicas === 'number' ? v.dicas : 0 };
    if (typeof v.errosEscolha === 'number') g.errosEscolha = v.errosEscolha;
    return g;
  } catch { return undefined; }
}

function guardado(id: string): Guardado | undefined {
  try {
    const v = lerEtapaGuardada(localStorage.getItem(KEY(id)));
    if (v) return v;
  } catch { /* sem armazenamento */ }
  return memoria.get(id);
}

export function etapaGuardada(id: string): number | undefined {
  return guardado(id)?.etapa;
}

/** Dicas já abertas no caso (0 a 3). */
export function dicasGuardadas(id: string): number {
  const d = guardado(id)?.dicas ?? 0;
  return Number.isFinite(d) ? Math.max(0, Math.min(3, Math.floor(d))) : 0;
}

/** Erros já feitos nas etapas de escolha do caso (0 se nada guardado). */
export function errosEscolhaGuardados(id: string): number {
  const n = guardado(id)?.errosEscolha ?? 0;
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

// Quem quer saber quando a etapa guardada de um caso muda (o Pipeline redesenha a esteira sem prop nova na tela).
const ouvintes = new Map<string, Set<() => void>>();
function avisar(id: string): void {
  for (const fn of [...(ouvintes.get(id) ?? [])]) fn();
}

/** Chama `fn` sempre que a etapa guardada do caso `id` for gravada ou esquecida; devolve a função que desliga. */
export function ouvirEtapas(id: string, fn: () => void): () => void {
  let doId = ouvintes.get(id);
  if (!doId) { doId = new Set(); ouvintes.set(id, doId); }
  doId.add(fn);
  return () => {
    const atual = ouvintes.get(id);
    if (!atual) return;
    atual.delete(fn);
    if (atual.size === 0) ouvintes.delete(id);
  };
}

export function guardarEtapa(id: string, etapa: number, dicas = 0, errosEscolha = 0): void {
  const v: Guardado = errosEscolha > 0 ? { etapa, dicas, errosEscolha } : { etapa, dicas };
  memoria.set(id, v);
  try { localStorage.setItem(KEY(id), JSON.stringify(v)); } catch { /* sem armazenamento: fica só na memória */ }
  avisar(id);
}

/**
 * Começo de uma rejogada (missão já resolvida): guarda a etapa 1 se nada estiver guardado, para a esteira do Pipeline
 * mostrar a etapa em que quem joga está, e não a missão toda feita. Rejogada em andamento (etapa guardada) fica.
 */
export function guardarInicioDaRejogada(id: string): void {
  if (guardado(id) === undefined) guardarEtapa(id, 0, 0);
}

export function esquecerEtapa(id: string): void {
  memoria.delete(id);
  try { localStorage.removeItem(KEY(id)); } catch { /* sem armazenamento */ }
  avisar(id);
}

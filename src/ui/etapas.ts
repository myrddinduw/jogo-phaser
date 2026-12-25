/**
 * Investigação em etapas (como o d2-14, paradoxo de Simpson): a tela mostra uma etapa por vez, corrige pela consulta
 * oficial dela e só libera a seguinte depois do acerto; o caso só fica resolvido na última. Dicas e entregas erradas
 * contam no caso todo (a tolerância de entregas erradas é um total de 2 por etapa, somado no caso: errosToleradosDoDesafio).
 * Regras puras, testadas em tests/etapas.test.ts.
 */
import type { Case, Etapa } from '../content/schema';

/** As etapas do caso; um caso sem `etapas` é uma etapa só, com a pergunta e a consulta oficial dele. */
export function etapasDoCaso(c: Pick<Case, 'pergunta' | 'consultaOficial' | 'correcao' | 'etapas'>): Etapa[] {
  if (c.etapas && c.etapas.length > 0) return c.etapas;
  return [{ pergunta: c.pergunta, consultaOficial: c.consultaOficial ?? '', correcao: c.correcao }];
}

/** O caso visto da etapa i: pergunta, consulta oficial e correção da etapa; o anti-decoreba é o do caso. */
export function casoDaEtapa(c: Case, i: number): Case {
  if (!c.etapas || c.etapas.length === 0) return c;
  const e = c.etapas[Math.max(0, Math.min(i, c.etapas.length - 1))];
  return { ...c, pergunta: e.pergunta, consultaOficial: e.consultaOficial, correcao: { ...e.correcao, antiDecoreba: c.correcao.antiDecoreba } };
}

/** Depois de uma entrega na etapa `atual` (0 = primeira) de `total`. */
export function avancarEtapa(atual: number, total: number, correto: boolean): { etapa: number; resolvido: boolean; avancou: boolean } {
  if (!correto) return { etapa: atual, resolvido: false, avancou: false };
  if (atual + 1 < total) return { etapa: atual + 1, resolvido: false, avancou: true };
  return { etapa: atual, resolvido: true, avancou: false };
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
interface Guardado { etapa: number; dicas: number }
const memoria = new Map<string, Guardado>();

/** Lê o valor guardado: JSON {etapa, dicas} ou, no formato antigo, só o número da etapa. */
export function lerEtapaGuardada(raw: string | null): Guardado | undefined {
  if (raw === null) return undefined;
  if (/^\d+$/.test(raw)) return { etapa: Number(raw), dicas: 0 };
  try {
    const v = JSON.parse(raw) as Partial<Guardado>;
    if (typeof v?.etapa !== 'number') return undefined;
    return { etapa: v.etapa, dicas: typeof v.dicas === 'number' ? v.dicas : 0 };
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

export function guardarEtapa(id: string, etapa: number, dicas = 0): void {
  const v = { etapa, dicas };
  memoria.set(id, v);
  try { localStorage.setItem(KEY(id), JSON.stringify(v)); } catch { /* sem armazenamento: fica só na memória */ }
}

export function esquecerEtapa(id: string): void {
  memoria.delete(id);
  try { localStorage.removeItem(KEY(id)); } catch { /* sem armazenamento */ }
}

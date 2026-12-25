/**
 * Investigação em etapas (como o d2-14, paradoxo de Simpson): a tela mostra uma etapa por vez, corrige pela consulta
 * oficial dela e só libera a seguinte depois do acerto; o caso só fica resolvido na última. Dicas e entregas erradas
 * contam no caso todo (a tolerância de entregas erradas soma uma cota por etapa: errosToleradosDoDesafio).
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

// Etapa em que quem joga parou, só neste aparelho (localStorage, fora do progresso sincronizado), com cópia em memória.
const KEY = (id: string) => `detetive:etapa:${id}`;
const memoria = new Map<string, number>();

export function etapaGuardada(id: string): number | undefined {
  try {
    const v = localStorage.getItem(KEY(id));
    if (v !== null) return Number(v);
  } catch { /* sem armazenamento */ }
  return memoria.get(id);
}

export function guardarEtapa(id: string, etapa: number): void {
  memoria.set(id, etapa);
  try { localStorage.setItem(KEY(id), String(etapa)); } catch { /* sem armazenamento: fica só na memória */ }
}

export function esquecerEtapa(id: string): void {
  memoria.delete(id);
  try { localStorage.removeItem(KEY(id)); } catch { /* sem armazenamento */ }
}

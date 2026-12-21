/** Cartões de conceito já vistos neste aparelho (o progresso sincronizado também conta: ver conceptToShow). */
const KEY = 'detetive:conceitos-vistos';
// Cópia em memória: sem localStorage (navegação privada), o cartão não reabre na mesma sessão.
const memoria = new Set<string>();

export function loadSeenConcepts(): Set<string> {
  const s = new Set(memoria);
  try { for (const id of JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]) s.add(id); } catch { /* sem armazenamento */ }
  return s;
}

export function markConceptSeen(id: string): void {
  memoria.add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...loadSeenConcepts()])); } catch { /* sem armazenamento: fica só na memória */ }
}

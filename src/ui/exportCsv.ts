/**
 * Exportar o histórico. O jogo também roda como página dentro do claude.ai, onde downloads iniciados pela página
 * podem ser bloqueados; por isso a tela oferece baixar e copiar, e as duas funções avisam se falharam.
 */
export const csvFileName = (today: string): string => `detetive-historico-${today}.csv`;

export interface DownloadDeps {
  doc: { createElement: (tag: 'a') => { href: string; download: string; click: () => void; remove: () => void }; body: { appendChild: (n: never) => unknown } };
  url: { createObjectURL: (b: Blob) => string; revokeObjectURL: (u: string) => void };
}

const depsDoNavegador = (): DownloadDeps => ({ doc: document as unknown as DownloadDeps['doc'], url: URL });

/** Baixa um texto como arquivo `nome`, do tipo `tipo`. Devolve false se o navegador não deixar. */
export function baixarTexto(conteudo: string, nome: string, tipo: string, deps?: DownloadDeps): boolean {
  try {
    const d = deps ?? depsDoNavegador();
    const href = d.url.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = d.doc.createElement('a');
    a.href = href;
    a.download = nome;
    d.doc.body.appendChild(a as never);
    a.click();
    a.remove();
    setTimeout(() => d.url.revokeObjectURL(href), 1000);
    return true;
  } catch {
    return false;
  }
}

/** Baixa o CSV com BOM (\uFEFF) para o Excel reconhecer UTF-8. Devolve false se o navegador não deixar. */
export function downloadCsv(csv: string, nome: string, deps?: DownloadDeps): boolean {
  return baixarTexto('\uFEFF' + csv, nome, 'text/csv;charset=utf-8', deps);
}

/** Copia o CSV (sem BOM). Chamar só a partir de um clique. Devolve false se não houver permissão. */
export async function copyCsv(csv: string, clip: Pick<Clipboard, 'writeText'> | undefined = globalThis.navigator?.clipboard): Promise<boolean> {
  try {
    if (!clip) return false;
    await clip.writeText(csv);
    return true;
  } catch {
    return false;
  }
}

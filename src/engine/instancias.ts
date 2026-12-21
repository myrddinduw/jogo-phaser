import { QueryError } from './runner';
import { MSG_CANCELADA } from './serialRunner';

export interface Cancelavel {
  cancel: () => void;
  /** Termina a instância (worker do DuckDB), liberando a memória. */
  fechar?: () => void;
}

/** Setor da chave de instância (`<semente>:<setor>`, de chaveInstancia), ou null no Projeto 1 (só a semente). */
const setorDaChave = (chave: string): string | null => chave.split(':')[1] ?? null;

/**
 * Ao abrir `nova`, `existente` fica viva? Ficam as do Projeto 1 (sem setor) e as da mesma base (as duas sementes);
 * as de outros setores são fechadas (cada uma carrega o Aurora inteiro num worker).
 */
export const manterMesmaBase = (nova: string, existente: string): boolean => {
  const s = setorDaChave(existente);
  return s === null || s === setorDaChave(nova);
};

export interface CacheDeInstancias<I> {
  /** A instância da chave (cria na primeira vez). Falha com "Consulta cancelada." se Cancelar vier antes de carregar. */
  obter(chave: string): Promise<I>;
  /** Botão Cancelar: libera na hora quem espera um carregamento e interrompe a consulta nas instâncias prontas. */
  cancelar(): void;
}

/**
 * Cache de instâncias do banco, uma por chave (sem DuckDB aqui: `criar` faz a parte do navegador).
 * - Uma carga que falha sai do cache; a próxima chamada tenta de novo.
 * - `descartar` (dado a `criar`, chamado no onStuck) só tira a própria instância: se ela já foi trocada por outra,
 *   não mexe (senão a nova ficaria viva fora do cache, sem o Cancelar alcançá-la, e outra seria criada).
 * - Cancelar durante o carregamento não interrompe a carga: quem esperava recebe "Consulta cancelada." e a próxima
 *   execução aproveita a mesma carga.
 * - `manter` (opcional): ao pedir uma chave, as outras para as quais manter(nova, existente) é falso saem do cache e
 *   são fechadas (`fechar`); uma que ainda carrega é fechada quando terminar.
 */
export function cacheDeInstancias<I extends Cancelavel>(
  criar: (chave: string, descartar: () => void) => Promise<I>,
  opcoes: { manter?: (nova: string, existente: string) => boolean } = {},
): CacheDeInstancias<I> {
  const cache = new Map<string, Promise<I>>();
  const prontas = new Map<Promise<I>, I>();
  const esperando = new Set<(e: Error) => void>();

  const fechadas = new WeakSet<Promise<I>>();
  const liberarOutras = (nova: string) => {
    if (!opcoes.manter) return;
    for (const [chave, p] of [...cache]) {
      if (chave === nova || opcoes.manter(nova, chave)) continue;
      cache.delete(chave);
      fechadas.add(p);
      const pronta = prontas.get(p);
      prontas.delete(p);
      if (pronta) pronta.fechar?.();
      else p.then((i) => i.fechar?.(), () => undefined);
    }
  };

  const carregar = (chave: string): Promise<I> => {
    liberarOutras(chave);
    const existente = cache.get(chave);
    if (existente) return existente;
    let p: Promise<I> | undefined;
    const descartar = () => {
      if (p && cache.get(chave) === p) cache.delete(chave);
      if (p) prontas.delete(p);
    };
    p = criar(chave, descartar);
    const atual = p;
    cache.set(chave, atual);
    atual.then((i) => { if (cache.get(chave) === atual && !fechadas.has(atual)) prontas.set(atual, i); }, descartar);
    return atual;
  };

  return {
    obter(chave) {
      const p = carregar(chave);
      return new Promise<I>((resolve, reject) => {
        const desistir = (e: Error) => { esperando.delete(desistir); reject(e); };
        esperando.add(desistir);
        p.then((i) => { if (esperando.delete(desistir)) resolve(i); }, (e: unknown) => { if (esperando.delete(desistir)) reject(e); });
      });
    },
    cancelar() {
      for (const desistir of [...esperando]) desistir(new QueryError(MSG_CANCELADA));
      for (const i of prontas.values()) i.cancel();
    },
  };
}

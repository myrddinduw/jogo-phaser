import type { ComponentType } from 'react';
import { TIPOS_JANELA, type PropsConteudoJanela, type TipoJanela } from './janelas/tipos';

/**
 * Registro das janelas: cada `src/os/apps/<tipo>.tsx` entra sozinho (import.meta.glob, carregado só quando a janela
 * abre). Funciona com zero ou mais arquivos: a janela que ainda não tem arquivo mostra "Esta janela chega em breve."
 */
export type ModuloApp = { default: ComponentType<PropsConteudoJanela> };
export type CarregadorApp = () => Promise<ModuloApp>;

const TIPOS = new Set<string>(TIPOS_JANELA);

/** `'./apps/correio.tsx'` → `'correio'`; nome fora de TIPOS_JANELA (ou outra pasta, outra extensão) → null. */
export function tipoDoCaminho(caminho: string): TipoJanela | null {
  const m = /^\.\/apps\/([a-z]+)\.tsx$/.exec(caminho);
  return m && TIPOS.has(m[1]) ? (m[1] as TipoJanela) : null;
}

export function montarRegistro<T>(modulos: Record<string, T>): Partial<Record<TipoJanela, T>> {
  const r: Partial<Record<TipoJanela, T>> = {};
  for (const [caminho, carregador] of Object.entries(modulos)) {
    const tipo = tipoDoCaminho(caminho);
    if (tipo) r[tipo] = carregador;
  }
  return r;
}

const REGISTRO = montarRegistro(import.meta.glob<ModuloApp>('./apps/*.tsx'));

export function carregadorDoApp(tipo: TipoJanela): CarregadorApp | null {
  return REGISTRO[tipo] ?? null;
}

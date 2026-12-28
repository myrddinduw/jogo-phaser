/**
 * Plugin do Vite (roda no build, no dev e no Vitest; NUNCA importe isto de código do navegador): os YAML de content/
 * importados com `?dados` viram JSON já lido. O navegador não baixa a biblioteca `yaml` nem lê YAML ao abrir
 * (no celular, ler os casos, missões, nivelamento e cartões custava a maior parte do JavaScript da abertura).
 * Os validadores (`validarCase`, `validarConcepts`, …) recebem o objeto; os `parse…(texto)` dos testes continuam.
 */
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import type { Plugin } from 'vite';
import { parse } from 'yaml';

export const QUERY_DADOS = '?dados';

/** Código do módulo para o texto YAML de `file`: `export default JSON.parse("…")` (JSON.parse lê mais rápido que um literal). */
export function moduloDeYaml(texto: string, file: string): string {
  let dados: unknown;
  try { dados = parse(texto); } catch (e) { throw new Error(`${file}: YAML inválido (${(e as Error).message})`); }
  const json = JSON.stringify(dados);
  // Data, NaN, Infinity ou undefined mudariam no caminho: melhor parar o build do que mudar o conteúdo.
  if (json === undefined || !isDeepStrictEqual(JSON.parse(json), dados)) {
    throw new Error(`${file}: o YAML tem valor que o JSON não guarda (data, NaN, Infinity); escreva entre aspas`);
  }
  return `export default JSON.parse(${JSON.stringify(json)});`;
}

export function pluginConteudoYaml(): Plugin {
  return {
    name: 'detetive:conteudo-yaml',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('.yaml' + QUERY_DADOS)) return null;
      const arquivo = id.slice(0, -QUERY_DADOS.length);
      this.addWatchFile(arquivo);
      return moduloDeYaml(readFileSync(arquivo, 'utf8'), arquivo);
    },
  };
}

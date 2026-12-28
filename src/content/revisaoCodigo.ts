/**
 * Revisão de código de colega (content/revisao/*.yaml): casos do tipo `revisar`, com id `r-NN`, `distrito: 0` e `area`
 * escrita no YAML. Quem joga marca as linhas com problema da consulta de colega e escolhe o comentário de revisão de
 * cada uma. Ficam fora de allCases(), como a trilha expressa: não abrem andar, não contam domínio e não entram na
 * revisão espaçada nem na Sessão de hoje. O formato do tipo está em schema.ts (RevisaoCodigo, LinhaComProblema).
 */
import { lerYaml, validarCase, type Case, type LinhaComProblema } from './schema';

export const ehIdDeRevisaoCodigo = (id: string): boolean => /^r-\d{2}$/.test(id);

/** Caso já lido do YAML (importado com `?dados`, ver pluginYaml.ts). */
export function validarRevisaoCodigo(dados: unknown, file: string): Case {
  const fail = (msg: string): never => { throw new Error(`${file}: ${msg}`); };
  const raw = (dados ?? {}) as Record<string, unknown>;
  if (raw.tipo !== 'revisar') fail('caso de revisão de código tem "tipo: revisar"');
  const c = validarCase(dados, file);
  if (!ehIdDeRevisaoCodigo(c.id)) fail(`id da revisão de código deve ser r-NN (é "${c.id}")`);
  if (c.distrito !== 0) fail('caso de revisão de código tem "distrito: 0"');
  if (raw.area === undefined || raw.area === null) fail('campo obrigatório "area" na revisão de código');
  return c;
}

/** Texto do YAML (testes). */
export function parseRevisaoCodigo(text: string, file: string): Case {
  return validarRevisaoCodigo(lerYaml(text, file), file);
}

export function carregarRevisaoCodigo(files: Record<string, unknown>): Case[] {
  return Object.entries(files).map(([file, dados]) => validarRevisaoCodigo(dados, file)).sort((a, b) => a.ordem - b.ordem);
}

/** A consulta com as linhas trocadas (1 = primeira; troca "" apaga a linha). */
export function aplicarTrocas(consulta: string, trocas: Pick<LinhaComProblema, 'linha' | 'troca'>[]): string {
  const porLinha = new Map(trocas.map((t) => [t.linha, t.troca]));
  return consulta.split('\n').flatMap((l, i) => {
    const t = porLinha.get(i + 1);
    return t === undefined ? [l] : t === '' ? [] : [t];
  }).join('\n');
}

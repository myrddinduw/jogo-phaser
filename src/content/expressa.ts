/**
 * Trilha expressa de entrevista (content/expressa/*.yaml): 8 casos de SQL com o que mais cai em teste técnico
 * (funções de janela, CTE e datas por mês). Id `x-NN`, `distrito: 0`, `area` escrita no YAML; ficam fora de
 * allCases(), como as missões: não abrem andar, não contam no desbloqueio dos distritos e não entram na revisão
 * espaçada nem na Sessão de hoje. Só nestes casos a consulta oficial pode ter CTE e subconsulta.
 * Os conceitos (cartões em content/conceitos/expressa.yaml) usam os ids que os distritos 4 a 6 vão usar: quando eles
 * existirem, basta somar allExpressa() aos casos na conta do domínio.
 */
import { lerYaml, validarCase, type Case } from './schema';

export const ehIdDaExpressa = (id: string): boolean => /^x-\d{2}$/.test(id);

/** Caso da trilha já lido do YAML (importado com `?dados`, ver pluginYaml.ts). */
export function validarExpressa(dados: unknown, file: string): Case {
  const fail = (msg: string): never => { throw new Error(`${file}: ${msg}`); };
  const c = validarCase(dados, file);
  if (!ehIdDaExpressa(c.id)) fail(`id da trilha expressa deve ser x-NN (é "${c.id}")`);
  if (c.distrito !== 0) fail('caso da trilha expressa tem "distrito: 0"');
  if (c.missao) fail('caso da trilha expressa não é missão (sem remetente, ambiente nem chamado)');
  const raw = (dados ?? {}) as Record<string, unknown>;
  if (raw.area === undefined || raw.area === null) fail('campo obrigatório "area" na trilha expressa');
  return c;
}

/** Texto do YAML (testes). */
export function parseExpressa(text: string, file: string): Case {
  return validarExpressa(lerYaml(text, file), file);
}

export function carregarExpressa(files: Record<string, unknown>): Case[] {
  return Object.entries(files).map(([file, dados]) => validarExpressa(dados, file)).sort((a, b) => a.ordem - b.ordem);
}

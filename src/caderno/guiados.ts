/**
 * Cadernos guiados (content/cadernos/*.yaml), lidos no build pelo pluginConteudoYaml. Formato:
 *
 *   id: fechamento-d3            # minúsculas, números e hífen
 *   titulo: Fechamento do D3
 *   resumo: uma frase para a lista
 *   missao: m-05                 # opcional: a missão final de uma fase que este caderno fecha
 *   celulas:
 *     - tipo: texto
 *       texto: "markdown simples"
 *     - tipo: codigo
 *       linguagem: sql           # 'python' entra quando o Pyodide chegar (LINGUAGENS)
 *       codigo: "SELECT …"
 *       grafico: true            # opcional: abre com o gráfico ligado
 *
 * Diferente da importação de arquivo (que descarta o malformado), aqui qualquer erro para o build e o teste.
 */
import { LINGUAGENS, type Caderno, type Celula } from './modelo';
import { MAX_TEXTO_CELULA } from './serializacao';

export interface CadernoGuiado { id: string; titulo: string; resumo: string; missao?: string; celulas: Celula[] }

const ehObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const textoCurto = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= 200;

export function validarGuiado(dados: unknown, file: string): CadernoGuiado {
  const erro = (msg: string) => new Error(`${file}: ${msg}`);
  if (!ehObjeto(dados)) throw erro('o caderno precisa ser um objeto');
  if (typeof dados.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(dados.id)) throw erro('id precisa ter só minúsculas, números e hífen');
  if (!textoCurto(dados.titulo)) throw erro('titulo obrigatório (até 200 caracteres)');
  if (!textoCurto(dados.resumo)) throw erro('resumo obrigatório (até 200 caracteres)');
  if (dados.missao !== undefined && (typeof dados.missao !== 'string' || !/^m-\d{2}$/.test(dados.missao))) throw erro('missao precisa ser o id de uma missão (m-NN)');
  if (!Array.isArray(dados.celulas) || dados.celulas.length === 0) throw erro('celulas precisa ser uma lista não vazia');
  const celulas = dados.celulas.map((c, i): Celula => {
    const id = `c${i + 1}`;
    const erroCel = (msg: string) => erro(`célula ${i + 1}: ${msg}`);
    if (!ehObjeto(c)) throw erroCel('precisa ser um objeto');
    if (c.tipo === 'texto') {
      if (typeof c.texto !== 'string' || !c.texto.trim() || c.texto.length > MAX_TEXTO_CELULA) throw erroCel('texto obrigatório');
      return { id, tipo: 'texto', texto: c.texto.trimEnd() };
    }
    if (c.tipo !== 'codigo') throw erroCel('tipo precisa ser texto ou codigo');
    if (!(LINGUAGENS as readonly unknown[]).includes(c.linguagem)) throw erroCel(`linguagem precisa ser uma de: ${LINGUAGENS.join(', ')}`);
    if (typeof c.codigo !== 'string' || !c.codigo.trim() || c.codigo.length > MAX_TEXTO_CELULA) throw erroCel('codigo obrigatório');
    if (c.grafico !== undefined && typeof c.grafico !== 'boolean') throw erroCel('grafico precisa ser true ou false');
    return { id, tipo: 'codigo', linguagem: 'sql', codigo: c.codigo.trimEnd(), grafico: c.grafico === true };
  });
  return { id: dados.id, titulo: dados.titulo.trim(), resumo: dados.resumo.trim(), ...(dados.missao ? { missao: dados.missao as string } : {}), celulas };
}

const arquivos = import.meta.glob('/content/cadernos/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;

export const CADERNOS_GUIADOS: readonly CadernoGuiado[] = Object.entries(arquivos)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([file, dados]) => validarGuiado(dados, file));

/** Cópia editável do guiado, guardada como qualquer caderno. */
export function cadernoDoGuiado(g: CadernoGuiado, id: string, agora: string): Caderno {
  return { id, titulo: g.titulo, criadoEm: agora, guiado: g.id, ...(g.missao ? { missao: g.missao } : {}), celulas: g.celulas.map((c) => ({ ...c })) };
}

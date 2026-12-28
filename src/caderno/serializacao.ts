/**
 * Caderno ↔ arquivo: `.json` (exportar e importar, validando e descartando o malformado) e `.md` (consultas e
 * resultados em tabela markdown, para o portfólio). Nada daqui vai para o progresso nem para a nuvem.
 */
import type { QueryResult } from '../engine/types';
import { LINGUAGENS, proximoIdDeCelula, type Caderno, type Celula, type Linguagem } from './modelo';

export const FORMATO_CADERNO = 'detetive-caderno';
export const VERSAO_CADERNO = 1;
export const MAX_CELULAS = 200;
/** Caracteres de um texto ou de uma consulta. */
export const MAX_TEXTO_CELULA = 20_000;
export const MAX_TITULO = 120;
export const TITULO_PADRAO = 'Caderno sem título';
/** Linhas de cada resultado no .md. */
export const MAX_LINHAS_MD = 50;

/** Resultado da última execução de uma célula (só na memória da tela). */
export type ResultadoCelula = { tipo: 'ok'; result: QueryResult } | { tipo: 'erro'; mensagem: string };

const ID_OK = /^[a-z0-9-]{1,40}$/;
const ehObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const textoOk = (x: unknown): x is string => typeof x === 'string' && x.length <= MAX_TEXTO_CELULA;

/** A célula, se o formato estiver certo (o id é conferido depois); senão null. */
function lerCelula(x: unknown): Celula | null {
  if (!ehObjeto(x)) return null;
  const id = typeof x.id === 'string' ? x.id : '';
  if (x.tipo === 'texto') return textoOk(x.texto) ? { id, tipo: 'texto', texto: x.texto } : null;
  if (x.tipo === 'codigo') {
    if (!(LINGUAGENS as readonly unknown[]).includes(x.linguagem) || !textoOk(x.codigo)) return null;
    if (x.grafico !== undefined && typeof x.grafico !== 'boolean') return null;
    return { id, tipo: 'codigo', linguagem: x.linguagem as Linguagem, codigo: x.codigo, grafico: x.grafico === true };
  }
  return null;
}

/** Ids estranhos ou repetidos ganham um id novo, que não colide com os que ficaram. */
function arrumarIds(celulas: Celula[]): Celula[] {
  const vistos = new Set<string>();
  const marcadas = celulas.map((c) => {
    if (ID_OK.test(c.id) && !vistos.has(c.id)) { vistos.add(c.id); return c; }
    return { ...c, id: '' };
  });
  const prontas: Celula[] = [];
  for (const c of marcadas) {
    if (c.id) { prontas.push(c); continue; }
    // Acima do maior cN usado: não colide com nenhum id que ficou.
    prontas.push({ ...c, id: proximoIdDeCelula({ celulas: [...marcadas.filter((x) => x.id), ...prontas] }) });
  }
  return prontas;
}

/**
 * Lê o objeto de um caderno (o que fica dentro do arquivo e no aparelho). Sem a lista de células: null. Células
 * malformadas, de linguagem desconhecida ou além de MAX_CELULAS ficam de fora e entram em `descartadas`.
 */
export function lerObjetoCaderno(x: unknown): { caderno: Caderno; descartadas: number } | null {
  if (!ehObjeto(x) || !Array.isArray(x.celulas)) return null;
  let descartadas = 0;
  const validas: Celula[] = [];
  for (const bruta of x.celulas) {
    const c = lerCelula(bruta);
    if (!c || validas.length >= MAX_CELULAS) descartadas++;
    else validas.push(c);
  }
  const titulo = typeof x.titulo === 'string' && x.titulo.trim() ? x.titulo.trim().slice(0, MAX_TITULO) : TITULO_PADRAO;
  const caderno: Caderno = {
    id: typeof x.id === 'string' && ID_OK.test(x.id) ? x.id : 'importado',
    titulo,
    celulas: arrumarIds(validas),
    criadoEm: typeof x.criadoEm === 'string' ? x.criadoEm.slice(0, 40) : '',
  };
  if (typeof x.guiado === 'string' && ID_OK.test(x.guiado)) caderno.guiado = x.guiado;
  if (typeof x.missao === 'string' && /^m-\d{2}$/.test(x.missao)) caderno.missao = x.missao;
  return { caderno, descartadas };
}

/** Lê o conteúdo de um arquivo `.json` de caderno (já como objeto). */
export function lerCaderno(dados: unknown): { caderno: Caderno; descartadas: number } | null {
  if (!ehObjeto(dados) || dados.formato !== FORMATO_CADERNO || dados.versao !== VERSAO_CADERNO) return null;
  return lerObjetoCaderno(dados.caderno);
}

export type Importacao = { ok: true; caderno: Caderno; descartadas: number } | { ok: false; erro: string };

export function importarCaderno(texto: string): Importacao {
  let dados: unknown;
  try { dados = JSON.parse(texto); } catch { return { ok: false, erro: 'O arquivo não é um JSON válido.' }; }
  if (ehObjeto(dados) && dados.formato === FORMATO_CADERNO && typeof dados.versao === 'number' && dados.versao > VERSAO_CADERNO) {
    return { ok: false, erro: 'O caderno foi salvo por uma versão mais nova do jogo.' };
  }
  const r = lerCaderno(dados);
  return r ? { ok: true, ...r } : { ok: false, erro: 'O arquivo não é um caderno do Detetive de Dados.' };
}

export function cadernoParaJson(c: Caderno): string {
  return JSON.stringify({ formato: FORMATO_CADERNO, versao: VERSAO_CADERNO, caderno: c }, null, 2);
}

/** `caderno-<título sem acento>.<ext>`. */
export function nomeDoArquivo(c: Pick<Caderno, 'titulo'>, ext: 'json' | 'md'): string {
  const slug = c.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  return `${slug ? `caderno-${slug}` : 'caderno'}.${ext}`;
}

const celulaMd = (v: string | null): string => (v === null ? 'NULL' : v.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|'));
const linhas = (n: number) => (n === 1 ? '1 linha' : `${n.toLocaleString('pt-BR')} linhas`);

function tabelaMd(r: QueryResult): string {
  if (r.rows.length === 0) return `| ${r.columns.map(celulaMd).join(' | ')} |\n| ${r.columns.map(() => '---').join(' | ')} |\n\n_Nenhuma linha._`;
  const mostradas = r.rows.slice(0, MAX_LINHAS_MD);
  const corpo = [
    `| ${r.columns.map(celulaMd).join(' | ')} |`,
    `| ${r.columns.map(() => '---').join(' | ')} |`,
    ...mostradas.map((l) => `| ${l.map(celulaMd).join(' | ')} |`),
  ].join('\n');
  const rodape = r.rows.length > MAX_LINHAS_MD ? `_Mostrando ${MAX_LINHAS_MD} de ${linhas(r.rows.length)}._` : `_${linhas(r.rows.length)}._`;
  return `${corpo}\n\n${rodape}`;
}

/** O caderno em Markdown: textos como estão, cada consulta num bloco ```sql e o resultado em tabela. */
export function cadernoParaMarkdown(c: Caderno, resultados: Record<string, ResultadoCelula | undefined>): string {
  const partes = [`# ${c.titulo}`, '_Caderno exportado do Detetive de Dados · dados 100% sintéticos do Banco Aurora fictício._'];
  for (const cel of c.celulas) {
    if (cel.tipo === 'texto') { if (cel.texto.trim()) partes.push(cel.texto.trim()); continue; }
    partes.push('```' + cel.linguagem + '\n' + cel.codigo.trim() + '\n```');
    const r = resultados[cel.id];
    if (!r) partes.push('_Célula não executada._');
    else if (r.tipo === 'erro') partes.push(r.mensagem.split('\n').map((l) => `> ${l}`).join('\n'));
    else partes.push(tabelaMd(r.result));
  }
  return partes.join('\n\n') + '\n';
}

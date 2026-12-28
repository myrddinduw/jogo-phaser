import { parse } from 'yaml';
import type { CompareRules } from '../engine/types';

export const TIPOS = ['investigacao', 'prever-saida', 'achar-erro', 'dados-sujos', 'logica', 'montar-pecas', 'revisar'] as const;
export type Tipo = (typeof TIPOS)[number];

export const AREAS = ['atendimento', 'cadastro', 'marketing', 'produtos', 'transacoes', 'cartoes', 'cobranca', 'fraude',
  'credito', 'risco', 'engenharia', 'regulacao'] as const;
export type Area = (typeof AREAS)[number];
export type Dificuldade = 1 | 2 | 3;

/** Tabela de exemplo criada como TEMP TABLE: colunas no formato "nome TIPO"; cada linha tem um valor por coluna. */
export interface MiniTabela { nome: string; colunas: string[]; linhas: (string | number | null)[][] }

/**
 * Segunda tabela de exemplo (`tabela_2` no YAML, para casos de JOIN): mesmo formato, nome em _mini obrigatório e
 * diferente do da primeira. Sem `tabela`, não vale.
 */
export function parseTabela2(v: unknown, tabela: MiniTabela | undefined, fail: (msg: string) => never, campos: [string, string] = ['tabela_2', 'tabela']): MiniTabela {
  return conferirTabela2(parseMiniTabela(v, (m) => fail(`${campos[0]}: ${m}`), true), tabela, fail, campos);
}
function conferirTabela2(t2: MiniTabela, tabela: MiniTabela | undefined, fail: (msg: string) => never, [k2, k1] = ['tabela_2', 'tabela']): MiniTabela {
  if (!tabela) return fail(`${k2} só vale junto com "${k1}"`);
  if (t2.nome === tabela.nome) fail(`${k2}: "${t2.nome}" tem o mesmo nome da ${k1}; use outro nome`);
  return t2;
}

/**
 * Explicação de cada opção errada, mostrada depois da resposta. No YAML:
 *   por_que:
 *     1: "NULL <> texto é desconhecido, não verdadeiro."
 * A chave é o índice da opção (0 = primeira); não pode ser a resposta certa.
 */
export type PorQue = Record<number, string>;

/** Versão alternativa de um caso prever-saida/logica, usada nas revisões. Campos omitidos vêm do caso. */
export interface Variante {
  pergunta: string; consulta?: string; tabela?: MiniTabela; tabela2?: MiniTabela;
  opcoes: string[]; resposta: number; porQue: PorQue;
}

/**
 * Etapa de um caso de investigação em várias partes: o caso só resolve quando todas passam.
 * - sql (padrão; sem `tipo` no YAML): pergunta, consulta oficial e correção próprias, como no d2-14 e no d3-15.
 * - escolha (só em missão, content/missoes): pergunta com opções, resposta, por_que e explicação.
 * `titulo` (opcional, até 24 caracteres) é o rótulo curto da etapa.
 */
export interface EtapaSql {
  tipo: 'sql'; titulo?: string; pergunta: string; consultaOficial: string; correcao: CompareRules;
  /** `sem_diff: true`: sem amostra da diferença no erro só nesta etapa (o do caso vale em todas). */
  semDiff?: boolean;
}
export interface EtapaEscolha { tipo: 'escolha'; titulo?: string; pergunta: string; opcoes: string[]; resposta: number; porQue: PorQue; explicacao: string }
export type Etapa = EtapaSql | EtapaEscolha;

/**
 * Ambiente em que a missão acontece (selo mostrado no chamado); os rótulos são os selos de FASES (carreira.ts).
 * `producao` = produção somente leitura. O Portal de Dados é um aplicativo, não um ambiente: o valor antigo `portal`
 * ainda é aceito no YAML e lido como `producao` (AMBIENTES_LEGADOS).
 */
export const AMBIENTES = ['producao', 'homologacao'] as const;
export type Ambiente = (typeof AMBIENTES)[number];
export const AMBIENTES_LEGADOS: Record<string, Ambiente> = { portal: 'producao' };
export const ROTULO_AMBIENTE: Record<Ambiente, string> = { producao: 'PRODUÇÃO · LEITURA', homologacao: 'HOMOLOGAÇÃO' };
/** Dados do chamado de uma missão de dados: área que pediu, ambiente e número (CH-NNNN). */
export interface Missao { remetente: string; ambiente: Ambiente; chamado: string }

/**
 * Linha com problema de um caso `revisar` (revisão de código de colega). No YAML, em `linhas_com_problema`:
 *   - linha: 3                       (1 = primeira linha da consulta_colega)
 *     troca: "WHERE c.id IN (…)"     (a linha corrigida; "" apaga a linha)
 *     opcoes: [comentário certo, …]  (3 ou 4 comentários de revisão, distintos)
 *     resposta: 0
 *     por_que: { 1: "…", 2: "…" }    (obrigatório para cada opção errada)
 */
export interface LinhaComProblema { linha: number; troca: string; opcoes: string[]; resposta: number; porQue: PorQue }
/**
 * Caso `revisar` (content/revisao, ids r-NN): a consulta de colega de uma área (`colega`, nunca nome de pessoa:
 * "colega do Cadastro"), a pergunta que ela queria responder (`pergunta` do caso) e de 1 a 3 linhas com problema.
 * `consulta_corrigida` aparece na explicação; trocar todas as linhas pelas `troca` dá o mesmo resultado que ela.
 */
export interface RevisaoCodigo { colega: string; consultaColega: string; consultaCorrigida: string; linhas: LinhaComProblema[] }
export const MAX_LINHAS_REVISAO = 3;

export interface Case {
  id: string; distrito: number; ordem: number; titulo: string; tipo: Tipo; conceitos: string[]; chefe: boolean;
  historia: string; pergunta: string; pistas: string[]; dicas: [string, string, string]; explicacao: string;
  alternativa?: string; consultaOficial?: string; permiteVazio: boolean;
  correcao: CompareRules & { antiDecoreba: boolean };
  consultaErrada?: string; linhaDoErro?: number;
  consulta?: string; tabela?: MiniTabela;
  /** Segunda tabela de exemplo (`tabela_2`), mostrada abaixo da primeira. */
  tabela2?: MiniTabela;
  opcoes?: string[]; resposta?: number;
  pecas?: string[]; respostaPecas?: number[];
  /** Área do banco (padrão 'atendimento' no Distrito 1; obrigatória do 2 em diante). */
  area: Area; dificuldade: Dificuldade; minutos: number;
  /** Pergunta de autoexplicação mostrada depois do acerto (resposta livre, não corrigida). */
  reflexao?: string;
  /**
   * `resumo_modelo`: exemplo de resumo para a gestão (até 3 frases: o que achou, quanto, o que recomenda), mostrado
   * depois que quem joga escreve o seu (E4, src/ui/ResumoGestao.tsx). Com ele, a tela oferece o campo opcional.
   */
  resumoModelo?: string;
  /** Pedir "Chute / Acho que sim / Tenho certeza" antes de entregar (padrão: prever-saida e logica). */
  pedirConfianca: boolean;
  /** Modo cronometrado (segundos), só em prever-saida e logica. */
  tempoLimite?: number;
  porQue: PorQue;
  variantes: Variante[];
  etapas?: Etapa[];
  /** Missão de dados (content/missoes): remetente, ambiente e chamado. Ausente nos casos dos distritos. */
  missao?: Missao;
  /** Tipo `revisar` (revisão de código de colega): consulta de colega, a corrigida e as linhas com problema. */
  revisao?: RevisaoCodigo;
  /** A consulta oficial pode usar sintaxe própria do DuckDB (a explicação deve citar a diferença). */
  permiteDuckdb: boolean;
  /**
   * `sem_diff: true`: no erro, nada de amostra "Linhas que sobram na sua resposta" / "Linhas que faltam"
   * (diffLigado em src/engine/compare.ts), onde ela entregaria a resposta. Vale em todas as etapas do caso.
   */
  semDiff?: boolean;
}

export const TIPOS_NIVELAMENTO = ['prever-saida', 'achar-erro', 'logica'] as const;
export type TipoNivelamento = (typeof TIPOS_NIVELAMENTO)[number];

/**
 * Item do nivelamento. Em achar-erro, `opcoes` são as linhas de `consultaErrada` e `resposta` = linha_do_erro - 1,
 * então a tela e a correção tratam os três tipos do mesmo jeito (escolher uma opção).
 */
export interface PlacementItem {
  id: string; tipo: TipoNivelamento; pergunta: string; conceitos: string[];
  opcoes: string[]; resposta: number; explicacao: string;
  /** prever-saida (obrigatórios) e logica (opcionais): tabela de exemplo e consulta mostradas na tela. */
  tabela?: MiniTabela; consulta?: string;
  /** Segunda tabela de exemplo (`tabela_2`), para itens de JOIN. */
  tabela2?: MiniTabela;
  /** achar-erro: a consulta com erro, a linha do erro (1 = primeira) e a consulta corrigida (só para o teste). */
  consultaErrada?: string; linhaDoErro?: number; consultaCerta?: string;
}
/** Um arquivo por distrito em content/nivelamento/d<N>.yaml. */
export interface Placement { distrito: number; nome: string; itens: PlacementItem[] }

const MOBILE: Tipo[] = ['prever-saida', 'logica', 'montar-pecas', 'achar-erro', 'revisar'];
/** Joga no modo leve: tipos de escolha e peças, e a investigação em etapas que são todas de escolha (missões). */
export const isMobileFriendly = (c: Case): boolean =>
  MOBILE.includes(c.tipo) || (c.tipo === 'investigacao' && !!c.etapas && c.etapas.length > 0 && c.etapas.every((e) => e.tipo === 'escolha'));

/** Formata linhas como nas opções de "prever a saída": "1, Ana | 2, NULL". */
export function serializeRows(rows: (string | null)[][]): string {
  if (rows.length === 0) return '(nenhuma linha)';
  return rows.map((r) => r.map((v) => (v === null ? 'NULL' : v)).join(', ')).join(' | ');
}

type Raw = Record<string, unknown>;

/** Texto corrido: quebra simples vira espaço; linha em branco e itens "1)" ou "-" mantêm a quebra. */
export function prose(text: string): string {
  return text.trim().split(/\n\s*\n/).map((par) => par.replace(/\n(?!\s*(\d+\)|-\s|•))/g, ' ').replace(/[ \t]+/g, ' ')).join('\n\n');
}

/** Lê e valida uma tabela de exemplo. `fail` recebe a mensagem já com o contexto do chamador. */
export function parseMiniTabela(v: unknown, fail: (msg: string) => never, exigeMini = false): MiniTabela {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return fail('tabela deve ter nome, colunas e linhas');
  const t = v as Raw;
  if (typeof t.nome !== 'string' || !/^[a-z_][a-z0-9_]*$/.test(t.nome)) return fail('nome de tabela inválido');
  if (exigeMini && !t.nome.endsWith('_mini')) fail(`a tabela "${t.nome}" deve terminar em _mini`);
  if (!Array.isArray(t.colunas) || t.colunas.length === 0) return fail('tabela sem colunas');
  // Em lista YAML em fluxo, "[saldo DECIMAL(12,2)]" chega partido na vírgula: junta de volta os pedaços com parêntese aberto.
  const colunas: string[] = [];
  for (const parte of t.colunas.map((x) => String(x).trim())) {
    const ultima = colunas[colunas.length - 1];
    if (ultima !== undefined && (ultima.split('(').length > ultima.split(')').length)) colunas[colunas.length - 1] = `${ultima},${parte}`;
    else colunas.push(parte);
  }
  for (const col of colunas) if (!/^[a-z_][a-z0-9_]*\s+\S/i.test(col.trim())) fail(`coluna "${col}" deve ter o formato "nome TIPO"`);
  if (!Array.isArray(t.linhas)) return fail('tabela sem linhas');
  const linhas = t.linhas as unknown[];
  linhas.forEach((l, i) => {
    if (!Array.isArray(l) || l.length !== colunas.length) fail(`a linha ${i + 1} da tabela deve ter ${colunas.length} valores`);
    for (const x of l as unknown[]) if (x !== null && typeof x !== 'string' && typeof x !== 'number') fail(`valor inválido na linha ${i + 1} da tabela`);
  });
  return { nome: t.nome, colunas, linhas: linhas as MiniTabela['linhas'] };
}

function parseCorrecao(v: unknown): CompareRules & { antiDecoreba: boolean } {
  const corr = (v ?? {}) as Raw;
  return {
    ordem: corr.ordem === true,
    tolerancia: typeof corr.tolerancia === 'number' ? corr.tolerancia : 0.001,
    nomesColunas: corr.nomes_colunas === true,
    antiDecoreba: corr.anti_decoreba === true,
  };
}

function parsePorQue(v: unknown, nOpcoes: number, resposta: number, fail: (msg: string) => never): PorQue {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) return fail('"por_que" deve mapear o número da opção para o texto');
  const out: PorQue = {};
  for (const [k, txt] of Object.entries(v as Raw)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= nOpcoes) fail(`"por_que" cita a opção ${k}, que não existe`);
    if (i === resposta) fail(`"por_que" é só para opções erradas (a ${k} é a certa)`);
    if (typeof txt !== 'string' || !txt.trim()) fail(`"por_que" da opção ${k} está vazio`);
    out[i] = prose(String(txt));
  }
  return out;
}

function parseOpcoes(raw: Raw, fail: (msg: string) => never): { opcoes: string[]; resposta: number } {
  if (!Array.isArray(raw.opcoes) || raw.opcoes.length < 2) return fail('"opcoes" deve ser lista com pelo menos 2 itens');
  const opcoes = raw.opcoes.map(String);
  const resposta = raw.resposta;
  if (typeof resposta !== 'number' || !Number.isInteger(resposta) || resposta < 0 || resposta >= opcoes.length) {
    return fail(`resposta ${String(resposta)} não aponta para uma opção`);
  }
  return { opcoes, resposta };
}

/** Texto YAML de `file` lido como objeto (os testes leem os arquivos em texto; o jogo recebe o objeto do build). */
export function lerYaml(text: string, file: string): unknown {
  try { return parse(text); } catch (e) { throw new Error(`${file}: YAML inválido (${(e as Error).message})`); }
}

export function parseCase(text: string, file: string): Case {
  return validarCase(lerYaml(text, file), file);
}

/** Caso já lido do YAML (content/d<N>/*.yaml importado com `?dados`, ver pluginYaml.ts). */
export function validarCase(raw: unknown, file: string): Case {
  return lerCaso(raw, file).c;
}

const TITULO_ETAPA_MAX = 24;

/**
 * Missão de dados (content/missoes/*.yaml): um caso de investigação com id `m-NN`, `distrito: 0`, `area` escrita no
 * YAML, remetente, ambiente e chamado, e 2 ou mais etapas (SQL ou escolha).
 */
export function parseMissao(text: string, file: string): Case {
  return validarMissao(lerYaml(text, file), file);
}

export function validarMissao(dados: unknown, file: string): Case {
  const fail = (msg: string): never => { throw new Error(`${file}: ${msg}`); };
  const { c, raw } = lerCaso(dados, file);
  if (!/^m-\d{2}$/.test(c.id)) fail(`id de missão deve ser m-NN (é "${c.id}")`);
  if (c.distrito !== 0) fail('missão tem "distrito: 0"');
  if (c.tipo !== 'investigacao') fail('missão tem "tipo: investigacao"');
  if (raw.area === undefined || raw.area === null) fail('campo obrigatório "area" na missão');
  if (!c.missao) fail('missão precisa de remetente, ambiente e chamado');
  if (!c.etapas || c.etapas.length < 2) fail('missão precisa de 2 etapas ou mais');
  return c;
}

function lerCaso(dados: unknown, file: string): { c: Case; raw: Raw } {
  const fail = (msg: string): never => { throw new Error(`${file}: ${msg}`); };
  const raw = dados as Raw;
  if (!raw || typeof raw !== 'object') fail('arquivo vazio');
  const str = (k: string, required = true): string | undefined => {
    const v = raw[k];
    if (v === undefined || v === null) return required ? fail(`campo obrigatório "${k}"`) : undefined;
    return String(v).trimEnd();
  };
  const num = (k: string, required = true): number | undefined => {
    const v = raw[k];
    if (v === undefined || v === null) return required ? fail(`campo obrigatório "${k}"`) : undefined;
    if (typeof v !== 'number') return fail(`"${k}" deve ser número`);
    return v;
  };
  const strList = (k: string, required = true): string[] | undefined => {
    const v = raw[k];
    if (v === undefined || v === null) return required ? fail(`campo obrigatório "${k}"`) : undefined;
    if (!Array.isArray(v)) return fail(`"${k}" deve ser lista`);
    return v.map((x) => String(x));
  };

  const tipo = str('tipo') as Tipo;
  if (!TIPOS.includes(tipo)) fail(`tipo desconhecido "${tipo}" (use: ${TIPOS.join(', ')})`);
  const dicas = strList('dicas')!;
  if (dicas.length !== 3) fail(`precisa de exatamente 3 dicas (tem ${dicas.length})`);

  const c: Case = {
    id: str('id')!, distrito: num('distrito')!, ordem: num('ordem')!, titulo: str('titulo')!, tipo,
    conceitos: strList('conceitos')!, chefe: raw.chefe === true,
    historia: prose(str('historia')!), pergunta: prose(str('pergunta')!), pistas: strList('pistas', false) ?? [],
    dicas: dicas as [string, string, string], explicacao: prose(str('explicacao')!), alternativa: str('alternativa', false),
    consultaOficial: str('consulta_oficial', false), permiteVazio: raw.permite_vazio === true,
    correcao: parseCorrecao(raw.correcao),
    consultaErrada: str('consulta_errada', false), linhaDoErro: num('linha_do_erro', false),
    consulta: str('consulta', false), opcoes: strList('opcoes', false), resposta: num('resposta', false),
    pecas: strList('pecas', false),
    respostaPecas: Array.isArray(raw.resposta_pecas) ? (raw.resposta_pecas as unknown[]).map(Number) : undefined,
    area: 'atendimento', dificuldade: 1, minutos: 8, reflexao: str('reflexao', false),
    pedirConfianca: tipo === 'prever-saida' || tipo === 'logica', porQue: {}, variantes: [], permiteDuckdb: false,
  };
  const resumo = str('resumo_modelo', false);
  if (resumo !== undefined) {
    if (!resumo.trim()) fail('"resumo_modelo" não pode ser vazio');
    c.resumoModelo = prose(resumo);
  }
  if (raw.tabela) c.tabela = parseMiniTabela(raw.tabela, (m) => fail(`tabela: ${m}`));
  if (raw.tabela_2) c.tabela2 = parseTabela2(raw.tabela_2, c.tabela, fail);

  const bool = (k: string): boolean | undefined => {
    const v = raw[k];
    if (v === undefined || v === null) return undefined;
    if (typeof v !== 'boolean') return fail(`"${k}" deve ser true ou false`);
    return v;
  };
  if (raw.area !== undefined && raw.area !== null) {
    if (!AREAS.includes(raw.area as Area)) fail(`area desconhecida "${String(raw.area)}" (use: ${AREAS.join(', ')})`);
    c.area = raw.area as Area;
  } else if (c.distrito >= 2) fail('campo obrigatório "area" a partir do Distrito 2');
  const dif = num('dificuldade', false);
  if (dif !== undefined) {
    if (dif !== 1 && dif !== 2 && dif !== 3) fail('"dificuldade" deve ser 1, 2 ou 3');
    c.dificuldade = dif as Dificuldade;
  }
  const min = num('minutos', false);
  if (min !== undefined) { if (!(min > 0)) fail('"minutos" deve ser maior que zero'); c.minutos = min; }
  c.pedirConfianca = bool('pedir_confianca') ?? c.pedirConfianca;
  c.permiteDuckdb = bool('permite_duckdb') ?? false;
  if (bool('sem_diff')) c.semDiff = true;
  const escolha = tipo === 'prever-saida' || tipo === 'logica';
  const tl = num('tempo_limite', false);
  if (tl !== undefined) {
    if (!escolha) fail('"tempo_limite" só vale para prever-saida e logica');
    if (!Number.isInteger(tl) || tl <= 0) fail('"tempo_limite" deve ser um número inteiro de segundos maior que zero');
    c.tempoLimite = tl;
  }

  const need = (k: keyof Case, yamlKey: string) => { if (c[k] === undefined) fail(`tipo ${tipo} exige "${yamlKey}"`); };
  const precisaOficial = (tipo === 'investigacao' && !raw.etapas) || tipo === 'dados-sujos' || tipo === 'achar-erro' || tipo === 'montar-pecas';
  if (precisaOficial) need('consultaOficial', 'consulta_oficial');
  if (tipo === 'achar-erro') { need('consultaErrada', 'consulta_errada'); need('linhaDoErro', 'linha_do_erro'); }
  if (tipo === 'prever-saida') { need('consulta', 'consulta'); need('tabela', 'tabela'); }
  if (tipo === 'prever-saida' || tipo === 'logica') {
    need('opcoes', 'opcoes'); need('resposta', 'resposta');
    if (c.resposta! < 0 || c.resposta! >= c.opcoes!.length) fail(`resposta ${c.resposta} não aponta para uma opção`);
  }
  if (raw.por_que !== undefined && raw.por_que !== null) {
    if (!escolha) fail('"por_que" só vale para prever-saida e logica');
    c.porQue = parsePorQue(raw.por_que, c.opcoes!.length, c.resposta!, fail);
  }
  if (raw.variantes !== undefined && raw.variantes !== null) {
    if (!escolha) fail('"variantes" só vale para prever-saida e logica');
    if (!Array.isArray(raw.variantes)) fail('"variantes" deve ser lista');
    c.variantes = (raw.variantes as unknown[]).map((v, i) => {
      const vfail = (m: string): never => fail(`variante ${i + 1}: ${m}`);
      if (!v || typeof v !== 'object') return vfail('formato inválido');
      const rv = v as Raw;
      const { opcoes, resposta } = parseOpcoes(rv, vfail);
      if (tipo === 'logica' && (typeof rv.pergunta !== 'string' || !rv.pergunta.trim())) vfail('variante de logica precisa da própria "pergunta"');
      const variante: Variante = {
        pergunta: typeof rv.pergunta === 'string' ? prose(rv.pergunta) : c.pergunta, opcoes, resposta,
        porQue: parsePorQue(rv.por_que, opcoes.length, resposta, vfail),
      };
      if (tipo === 'prever-saida') {
        variante.consulta = rv.consulta !== undefined && rv.consulta !== null ? String(rv.consulta).trimEnd() : c.consulta;
        variante.tabela = rv.tabela ? parseMiniTabela(rv.tabela, (m) => vfail(`tabela: ${m}`)) : c.tabela;
        // A tabela_2 também vem do caso quando omitida; o nome é conferido contra a tabela que a variante usa.
        if (rv.tabela_2) variante.tabela2 = parseTabela2(rv.tabela_2, variante.tabela, vfail);
        else if (c.tabela2) variante.tabela2 = conferirTabela2(c.tabela2, variante.tabela, vfail);
      }
      return variante;
    });
  }
  const camposMissao = [raw.remetente, raw.ambiente, raw.chamado].filter((v) => v !== undefined && v !== null).length;
  if (camposMissao > 0) {
    if (camposMissao < 3) fail('missão precisa de remetente, ambiente e chamado');
    const remetente = String(raw.remetente).trim(), chamado = String(raw.chamado).trim();
    const lido = String(raw.ambiente).trim(), ambiente = AMBIENTES_LEGADOS[lido] ?? lido;
    if (!remetente) fail('"remetente" vazio');
    if (!AMBIENTES.includes(ambiente as Ambiente)) fail(`ambiente desconhecido "${ambiente}" (use: ${AMBIENTES.join(', ')})`);
    if (!/^CH-\d{4}$/.test(chamado)) fail(`chamado "${chamado}" deve ter o formato CH-NNNN`);
    c.missao = { remetente, ambiente: ambiente as Ambiente, chamado };
  }
  if (raw.etapas !== undefined && raw.etapas !== null) {
    if (tipo !== 'investigacao') fail('"etapas" só vale para investigacao');
    if (!Array.isArray(raw.etapas) || raw.etapas.length === 0) fail('"etapas" deve ser lista com pelo menos uma etapa');
    c.etapas = (raw.etapas as unknown[]).map((e, i): Etapa => {
      const efail = (m: string): never => fail(`etapa ${i + 1}: ${m}`);
      const re = (e ?? {}) as Raw;
      const tipoEtapa = re.tipo === undefined || re.tipo === null ? 'sql' : String(re.tipo);
      if (tipoEtapa !== 'sql' && tipoEtapa !== 'escolha') efail(`tipo de etapa desconhecido "${tipoEtapa}" (use: sql, escolha)`);
      let titulo: string | undefined;
      if (re.titulo !== undefined && re.titulo !== null) {
        titulo = String(re.titulo).trim();
        if (!titulo) efail('"titulo" vazio');
        if (titulo.length > TITULO_ETAPA_MAX) efail(`"titulo" tem mais de ${TITULO_ETAPA_MAX} caracteres`);
      }
      const comTitulo = titulo !== undefined ? { titulo } : {};
      if (typeof re.pergunta !== 'string' || !re.pergunta.trim()) efail('campo obrigatório "pergunta"');
      if (tipoEtapa === 'escolha') {
        if (!c.missao) efail('etapa de escolha só vale em missão (content/missoes)');
        const { opcoes, resposta } = parseOpcoes(re, efail);
        if (new Set(opcoes).size !== opcoes.length) efail('há opções repetidas');
        if (typeof re.explicacao !== 'string' || !re.explicacao.trim()) efail('campo obrigatório "explicacao"');
        return {
          tipo: 'escolha', ...comTitulo, pergunta: prose(String(re.pergunta)), opcoes, resposta,
          porQue: parsePorQue(re.por_que, opcoes.length, resposta, efail), explicacao: prose(String(re.explicacao)),
        };
      }
      if (re.consulta_oficial === undefined || re.consulta_oficial === null) efail('campo obrigatório "consulta_oficial"');
      const { ordem, tolerancia, nomesColunas } = parseCorrecao(re.correcao);
      if (re.sem_diff !== undefined && re.sem_diff !== null && typeof re.sem_diff !== 'boolean') efail('"sem_diff" deve ser true ou false');
      return {
        tipo: 'sql', ...comTitulo, pergunta: prose(String(re.pergunta)), consultaOficial: String(re.consulta_oficial).trimEnd(), correcao: { ordem, tolerancia, nomesColunas },
        ...(re.sem_diff === true ? { semDiff: true } : {}),
      };
    });
  }
  const camposRevisar = ['colega', 'consulta_colega', 'consulta_corrigida', 'linhas_com_problema'];
  if (tipo === 'revisar') c.revisao = lerRevisao(raw, fail);
  else for (const k of camposRevisar) if (raw[k] !== undefined && raw[k] !== null) fail(`"${k}" só vale no tipo revisar`);
  if (tipo === 'montar-pecas') {
    need('pecas', 'pecas'); need('respostaPecas', 'resposta_pecas');
    if (c.respostaPecas!.some((i) => i < 0 || i >= c.pecas!.length)) fail('resposta_pecas aponta para peça inexistente');
  }
  return { c, raw };
}

/** Campos do tipo `revisar` (ver RevisaoCodigo e LinhaComProblema), com as mensagens de erro do formato. */
function lerRevisao(raw: Raw, fail: (msg: string) => never): RevisaoCodigo {
  const texto = (k: string): string => {
    const v = raw[k];
    if (v === undefined || v === null || !String(v).trim()) return fail(`tipo revisar exige "${k}"`);
    return String(v).trim();
  };
  const colega = texto('colega');
  if (!/^colega (do|da|de|dos|das) \S/.test(colega)) fail('"colega" deve ser "colega do/da/de <área>" (ex.: colega do Cadastro), sem nome de pessoa');
  const consultaColega = texto('consulta_colega');
  const consultaCorrigida = texto('consulta_corrigida');
  if (consultaCorrigida === consultaColega) fail('"consulta_corrigida" igual à "consulta_colega"');
  const linhasSql = consultaColega.split('\n');
  if (linhasSql.some((l) => !l.trim())) fail('"consulta_colega" não pode ter linha em branco (cada linha é tocável)');
  const lista = raw.linhas_com_problema;
  if (!Array.isArray(lista) || lista.length < 1 || lista.length > MAX_LINHAS_REVISAO) {
    return fail(`"linhas_com_problema" deve ser lista com 1 a ${MAX_LINHAS_REVISAO} linhas`);
  }
  let anterior = 0;
  const linhas = lista.map((v, i): LinhaComProblema => {
    const lfail = (m: string): never => fail(`linha ${i + 1}: ${m}`);
    const r = (v ?? {}) as Raw;
    const linha = r.linha;
    if (typeof linha !== 'number' || !Number.isInteger(linha) || linha < 1 || linha > linhasSql.length) {
      return lfail(`"linha" deve apontar para uma linha da consulta_colega (1 a ${linhasSql.length})`);
    }
    if (linha <= anterior) lfail('as linhas vão em ordem, sem repetir');
    anterior = linha;
    if (r.troca === undefined || r.troca === null) lfail('campo obrigatório "troca" (texto vazio apaga a linha)');
    const troca = String(r.troca).trimEnd();
    if (troca.trim() === linhasSql[linha - 1].trim()) lfail('"troca" igual à linha da consulta_colega');
    const { opcoes, resposta } = parseOpcoes(r, lfail);
    if (opcoes.length < 3 || opcoes.length > 4) lfail('"opcoes" deve ter 3 ou 4 comentários de revisão');
    if (new Set(opcoes).size !== opcoes.length) lfail('há opções repetidas');
    const porQue = parsePorQue(r.por_que, opcoes.length, resposta, lfail);
    opcoes.forEach((_, k) => { if (k !== resposta && !porQue[k]) lfail(`falta "por_que" da opção ${k}`); });
    return { linha, troca, opcoes, resposta, porQue };
  });
  return { colega, consultaColega, consultaCorrigida, linhas };
}

export function parsePlacement(text: string, file: string): Placement {
  return validarPlacement(lerYaml(text, file), file);
}

export function validarPlacement(dados: unknown, file: string): Placement {
  const fail = (msg: string): never => { throw new Error(`${file}: ${msg}`); };
  const raw = dados as Raw;
  if (!raw || typeof raw !== 'object') fail('arquivo vazio');
  if (typeof raw.distrito !== 'number' || !Number.isInteger(raw.distrito) || raw.distrito < 1) fail('"distrito" deve ser um número inteiro a partir de 1');
  if (!Array.isArray(raw.itens) || raw.itens.length === 0) fail('"itens" deve ser lista com pelo menos um item');
  const nome = typeof raw.nome === 'string' && raw.nome.trim() ? raw.nome.trim() : `Distrito ${raw.distrito as number}`;
  const ids = new Set<string>();
  const itens = (raw.itens as unknown[]).map((v, n): PlacementItem => {
    const r = (v ?? {}) as Raw;
    const ifail = (m: string): never => fail(`item ${typeof r.id === 'string' ? r.id : n + 1}: ${m}`);
    const texto = (k: string, obrigatorio = true): string | undefined => {
      const x = r[k];
      if (x === undefined || x === null || !String(x).trim()) return obrigatorio ? ifail(`campo obrigatório "${k}"`) : undefined;
      return String(x).trimEnd();
    };
    const id = texto('id')!;
    if (ids.has(id)) ifail('id repetido');
    ids.add(id);
    const tipo = texto('tipo') as TipoNivelamento;
    if (!TIPOS_NIVELAMENTO.includes(tipo)) ifail(`tipo "${tipo}" inválido no nivelamento (use: ${TIPOS_NIVELAMENTO.join(', ')})`);
    if (!Array.isArray(r.conceitos) || r.conceitos.length === 0) ifail('"conceitos" deve ser lista com pelo menos um conceito');
    const item: PlacementItem = {
      id, tipo, pergunta: prose(texto('pergunta')!), conceitos: (r.conceitos as unknown[]).map(String),
      opcoes: [], resposta: 0, explicacao: prose(texto('explicacao')!),
    };
    if (tipo === 'achar-erro') {
      item.consultaErrada = texto('consulta_errada')!;
      item.consultaCerta = texto('consulta_certa')!;
      item.opcoes = item.consultaErrada.split('\n');
      const linha = r.linha_do_erro;
      if (typeof linha !== 'number' || !Number.isInteger(linha) || linha < 1 || linha > item.opcoes.length) {
        ifail(`"linha_do_erro" deve apontar para uma linha da consulta (1 a ${item.opcoes.length})`);
      }
      item.linhaDoErro = linha as number;
      item.resposta = item.linhaDoErro - 1;
    } else {
      Object.assign(item, parseOpcoes(r, ifail));
      if (r.tabela) item.tabela = parseMiniTabela(r.tabela, (m) => ifail(`tabela: ${m}`), true);
      if (r.tabela_2) item.tabela2 = parseTabela2(r.tabela_2, item.tabela, ifail);
      item.consulta = texto('consulta', false);
      if (tipo === 'prever-saida' && (!item.tabela || !item.consulta)) ifail('prever-saida exige "tabela" e "consulta"');
      if (new Set(item.opcoes).size !== item.opcoes.length) ifail('há opções repetidas');
    }
    return item;
  });
  return { distrito: raw.distrito as number, nome, itens };
}

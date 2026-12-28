import { parse } from 'yaml';
import { prose } from '../content/schema';
import { mulberry32 } from '../data/rng';
import type { Historia } from '../progress/model';

/**
 * Sala de Entrevista: conteúdo em content/entrevista/ (três arquivos YAML).
 *
 * modelos-star.yaml — modelos para quem joga escrever as próprias histórias:
 *   modelos:
 *     - id: hackathon                 # também é o "tema" usado nas perguntas e em Historia.tema
 *       tema: Um hackathon            # nome que aparece na tela
 *       perguntas: { situacao: [...], tarefa: [...], acao: [...], resultado: [...] }   # perguntas-guia
 *       exemplo: { situacao, tarefa, acao, resultado }   # exemplo genérico e fictício
 *
 * comportamentais.yaml — perguntas sorteadas com cronômetro de 2 min:
 *   perguntas:
 *     - { id, pt, en, temas: [ids de modelos], dica }   # dica: o que quem entrevista quer ouvir
 *
 * tecnicas.yaml — cartões técnicos com revisão espaçada (tec:<id> em reviews):
 *   cartoes:
 *     - id: sql-count
 *       area: sql | excel | powerbi | estatistica | python | ml | credito
 *       pergunta: { pt, en }
 *       resposta: { pt, en }          # 2 a 4 frases
 *       exemplo: código ou fórmula    # em SQL, uma consulta que roda sozinha (WITH ... AS (VALUES ...))
 *       resultado: "2, 1"             # opcional: saída esperada do exemplo SQL, no texto de serializeRows
 *       armadilha: frase curta
 *       fonte: { nome, url }          # documentação oficial onde conferir
 *       conferido: true | false       # true só quando o teste confere o exemplo (exige `resultado`)
 *       conferido_por: calculo        # opcional, fora do SQL: as contas do exemplo são refeitas em TypeScript em
 *                                     # tests/entrevistaContas.test.ts; permite `conferido: true` sem `resultado`
 *
 * Cartão de SQL sempre tem `resultado` (tests/entrevista.test.ts roda o exemplo no DuckDB). Excel e DAX ficam com
 * `conferido: false`: a rede da nuvem não alcança a documentação da Microsoft; a tela avisa que a resposta ainda
 * não foi conferida.
 */

export type Letra = 'situacao' | 'tarefa' | 'acao' | 'resultado';
export const LETRAS: readonly Letra[] = ['situacao', 'tarefa', 'acao', 'resultado'];

export interface ModeloStar {
  id: string; tema: string;
  perguntas: Record<Letra, string[]>;
  exemplo: Record<Letra, string>;
}

export interface PerguntaComportamental { id: string; pt: string; en: string; temas: string[]; dica: string }

export const AREAS_TECNICAS = ['sql', 'excel', 'powerbi', 'estatistica', 'python', 'ml', 'credito'] as const;
export type AreaTecnica = (typeof AREAS_TECNICAS)[number];
export const ROTULOS_AREA: Record<AreaTecnica, string> = {
  sql: 'SQL', excel: 'Excel', powerbi: 'Power BI', estatistica: 'Estatística', python: 'Python', ml: 'ML', credito: 'Crédito',
};

export interface Bilingue { pt: string; en: string }
export interface CartaoTecnico {
  id: string; area: AreaTecnica; pergunta: Bilingue; resposta: Bilingue;
  exemplo: string; resultado?: string; armadilha: string;
  fonte: { nome: string; url: string }; conferido: boolean;
  /** 'calculo': as contas do exemplo são refeitas num teste do repositório (não há saída de SQL para conferir). */
  conferidoPor?: 'calculo';
}

type Raw = Record<string, unknown>;
type Fail = (msg: string) => never;

const failer = (file: string): Fail => (msg) => { throw new Error(`${file}: ${msg}`); };

function lista(raw: unknown, campo: string, fail: Fail): Raw[] {
  const r = (raw ?? {}) as Raw;
  if (!Array.isArray(r[campo]) || r[campo].length === 0) fail(`"${campo}" deve ser lista com pelo menos um item`);
  const itens = r[campo] as unknown[];
  const vistos = new Set<string>();
  return itens.map((it, i) => {
    const o = (it ?? {}) as Raw;
    if (typeof o.id !== 'string' || !o.id.trim()) fail(`item ${i + 1} sem "id"`);
    if (vistos.has(o.id as string)) fail(`id repetido: ${String(o.id)}`);
    vistos.add(o.id as string);
    return o;
  });
}

function texto(o: Raw, k: string, fail: Fail, comProsa = true): string {
  const v = o[k];
  if ((typeof v !== 'string' && typeof v !== 'number') || !String(v).trim()) return fail(`campo obrigatório "${k}"`);
  return comProsa ? prose(String(v)) : String(v).trim();
}

function bilingue(o: Raw, k: string, fail: Fail): Bilingue {
  const v = o[k];
  if (!v || typeof v !== 'object') return fail(`campo obrigatório "${k}" (com pt e en)`);
  const b = v as Raw;
  return { pt: texto(b, 'pt', (m) => fail(`${k}: ${m}`)), en: texto(b, 'en', (m) => fail(`${k}: ${m}`)) };
}

function textos(o: Raw, k: string, fail: Fail): string[] {
  const v = o[k];
  if (!Array.isArray(v) || v.length === 0 || v.some((x) => typeof x !== 'string' || !x.trim())) {
    return fail(`"${k}" deve ser lista de textos com pelo menos um item`);
  }
  return v.map((x: string) => prose(x));
}

export function parseModelosStar(text: string, file: string): ModeloStar[] {
  return validarModelosStar(parse(text), file);
}

export function validarModelosStar(dados: unknown, file: string): ModeloStar[] {
  const fail = failer(file);
  return lista(dados, 'modelos', fail).map((r) => {
    const f: Fail = (m) => fail(`${String(r.id)}: ${m}`);
    const pg = (r.perguntas ?? f('campo obrigatório "perguntas"')) as Raw;
    const ex = (r.exemplo ?? f('campo obrigatório "exemplo"')) as Raw;
    const perguntas = {} as Record<Letra, string[]>, exemplo = {} as Record<Letra, string>;
    for (const l of LETRAS) {
      perguntas[l] = textos(pg, l, (m) => f(`perguntas: ${m}`));
      exemplo[l] = texto(ex, l, (m) => f(`exemplo: ${m}`));
    }
    return { id: r.id as string, tema: texto(r, 'tema', f), perguntas, exemplo };
  });
}

export function parseComportamentais(text: string, file: string): PerguntaComportamental[] {
  return validarComportamentais(parse(text), file);
}

export function validarComportamentais(dados: unknown, file: string): PerguntaComportamental[] {
  const fail = failer(file);
  return lista(dados, 'perguntas', fail).map((r) => {
    const f: Fail = (m) => fail(`${String(r.id)}: ${m}`);
    return { id: r.id as string, pt: texto(r, 'pt', f), en: texto(r, 'en', f), temas: textos(r, 'temas', f), dica: texto(r, 'dica', f) };
  });
}

export function parseTecnicas(text: string, file: string): CartaoTecnico[] {
  return validarTecnicas(parse(text), file);
}

export function validarTecnicas(dados: unknown, file: string): CartaoTecnico[] {
  const fail = failer(file);
  return lista(dados, 'cartoes', fail).map((r) => {
    const f: Fail = (m) => fail(`${String(r.id)}: ${m}`);
    const area = r.area as AreaTecnica;
    if (!AREAS_TECNICAS.includes(area)) f(`"area" deve ser uma de ${AREAS_TECNICAS.join(', ')}`);
    const fonteRaw = r.fonte;
    if (!fonteRaw || typeof fonteRaw !== 'object') f('campo obrigatório "fonte" (nome e url)');
    const fr = fonteRaw as Raw;
    const fonte = { nome: texto(fr, 'nome', (m) => f(`fonte: ${m}`)), url: texto(fr, 'url', (m) => f(`fonte: ${m}`), false) };
    if (!/^https:\/\/\S+$/.test(fonte.url)) f('fonte: "url" deve começar com https://');
    if (typeof r.conferido !== 'boolean') f('campo obrigatório "conferido" (true ou false)');
    const resultado = r.resultado === undefined || r.resultado === null ? undefined : String(r.resultado);
    if (area === 'sql' && resultado === undefined) f('cartão de SQL precisa de "resultado" (o teste roda o exemplo)');
    const porRaw = r.conferido_por;
    if (porRaw !== undefined && porRaw !== null && porRaw !== 'calculo') f('"conferido_por" só aceita "calculo"');
    const porCalculo = porRaw === 'calculo';
    if (porCalculo && r.conferido !== true) f('"conferido_por: calculo" só com "conferido: true"');
    if (r.conferido === true && resultado === undefined && !porCalculo) {
      f('"conferido: true" só com "resultado" que o teste confere (ou "conferido_por: calculo", com as contas num teste)');
    }
    const c: CartaoTecnico = {
      id: r.id as string, area, pergunta: bilingue(r, 'pergunta', f), resposta: bilingue(r, 'resposta', f),
      exemplo: texto(r, 'exemplo', f, false), armadilha: texto(r, 'armadilha', f), fonte, conferido: r.conferido as boolean,
    };
    if (resultado !== undefined) c.resultado = resultado;
    if (porCalculo) c.conferidoPor = 'calculo';
    return c;
  });
}

// `?dados`: o YAML chega já lido no build (src/content/pluginYaml.ts).
const arquivos = import.meta.glob('/content/entrevista/*.yaml', { query: '?dados', import: 'default', eager: true }) as Record<string, unknown>;
const arquivo = (nome: string): [unknown, string] => {
  const caminho = `/content/entrevista/${nome}`;
  const t = arquivos[caminho];
  if (t === undefined) throw new Error(`${caminho}: arquivo não encontrado`);
  return [t, caminho];
};

let cacheModelos: ModeloStar[] | null = null;
let cachePerguntas: PerguntaComportamental[] | null = null;
let cacheCartoes: CartaoTecnico[] | null = null;

export const modelosStar = (): ModeloStar[] => (cacheModelos ??= validarModelosStar(...arquivo('modelos-star.yaml')));
export const perguntasComportamentais = (): PerguntaComportamental[] => (cachePerguntas ??= validarComportamentais(...arquivo('comportamentais.yaml')));
export const cartoesTecnicos = (): CartaoTecnico[] => (cacheCartoes ??= validarTecnicas(...arquivo('tecnicas.yaml')));

export const modeloStar = (id: string): ModeloStar | undefined => modelosStar().find((m) => m.id === id);
export const cartaoTecnico = (id: string): CartaoTecnico | undefined => cartoesTecnicos().find((c) => c.id === id);

/**
 * Sorteia uma pergunta comportamental pela semente, sem repetir as já feitas. Quando todas já foram feitas,
 * recomeça o ciclo e sorteia entre todas.
 */
export function sortearPergunta(
  seed: number, jaFeitas: Iterable<string>, perguntas: PerguntaComportamental[] = perguntasComportamentais(),
): PerguntaComportamental {
  if (perguntas.length === 0) throw new Error('sem perguntas comportamentais');
  const feitas = new Set(jaFeitas);
  const livres = perguntas.filter((p) => !feitas.has(p.id));
  const pool = livres.length ? livres : perguntas;
  return pool[Math.floor(mulberry32(seed)() * pool.length)];
}

/**
 * Histórias ativas para usar numa pergunta: primeiro as dos temas da pergunta (na ordem dos temas, a mais
 * recente primeiro), depois as demais (a mais recente primeiro). Apagadas ficam de fora.
 */
export function sugerirHistorias(pergunta: Pick<PerguntaComportamental, 'temas'>, historias: Historia[]): Historia[] {
  const ativas = historias.filter((h) => !h.apagada);
  const rank = (h: Historia) => { const i = pergunta.temas.indexOf(h.tema); return i === -1 ? pergunta.temas.length : i; };
  return [...ativas].sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
}

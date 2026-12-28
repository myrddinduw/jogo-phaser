import { cortar, LIMITES_HISTORIA as L, MAX_REFLEXAO } from './limites';
import { ehIdDaExpressa } from '../content/expressa';
import { ehIdDeRevisaoCodigo } from '../content/revisaoCodigo';
import { isMobileFriendly, type Case, type PlacementItem, type Tipo } from '../content/schema';
import type { PlanoSelecao } from './planoSelecao';
import type { SimuladoTecnicoRegistro } from '../selecao/historicoTecnico';

/**
 * Registro de um caso. Regra nova (24/12/2026): estrelas e domínio premiam lembrar, não tentativa e erro.
 * - errosTolerados: quantas tentativas erradas ainda valem a estrela máxima e o domínio (0 nas escolhas e peças,
 *   ENTREGAS_ERRADAS_TOLERADAS na investigação com SQL). Ausente = registro resolvido antes da regra nova:
 *   fica congelado com a regra antiga (estrelas e domínio só pelas dicas), para ninguém perder o que já conquistou.
 * - revelado: a resposta foi mostrada depois de errar o limite de tentativas (conta como erro; 1 estrela).
 * - chute: acertou dizendo "Chute" (não conta para o domínio).
 * - revisaoLimpaEm: instante da primeira revisão certa (sem "Chute") de um caso que não foi resolvido limpo. Conta
 *   como acerto limpo para o domínio (diaDoDominio), sem mudar as estrelas: quem usou uma dica num conceito com só 3
 *   casos não fica com o distrito seguinte trancado para sempre.
 * - versaoRegra: REGRA_ATUAL em todo registro gravado pela regra nova. Marca para a sincronização: um aparelho com a
 *   versão antiga devolve o registro sem os campos novos, e a mescla não pode tomá-lo por um registro antigo.
 */
export interface CaseRecord {
  caseId: string; solved: boolean; hintsUsed: number; wrongAttempts: number; solvedAt?: string; updatedAt: string;
  errosTolerados?: number; revelado?: boolean; chute?: boolean; versaoRegra?: number; revisaoLimpaEm?: string;
}

/** Versão da regra de estrelas e domínio gravada em CaseRecord.versaoRegra (1 = antiga, sem o campo). */
export const REGRA_ATUAL = 2;
/**
 * done=true é uma "lápide": a revisão acabou, mas fica registrada para a sincronização não ressuscitá-la.
 * ultimaVariante: qual versão do item foi usada na última revisão (0 = original), para não repetir.
 * revisadoEm: instante da última revisão feita (só recordReview grava). updatedAt muda também quando o item é
 * reagendado sem revisão (erro no simulado reabre `apt:`), então não serve para saber se houve revisão hoje.
 */
export interface ReviewItem {
  caseId: string; step: number; due: string; done?: boolean; ultimaVariante?: number; revisadoEm?: string; updatedAt: string;
  /** Armadilha pessoal: errou dizendo "Tenho certeza". Volta em 1 e em 3 dias; a marca sai depois disso. */
  armadilha?: boolean;
}

/** Instante da última revisão feita do item; itens antigos (sem revisadoEm) usam updatedAt se já foram revisados. */
export const revisadoEm = (r: ReviewItem): string | undefined =>
  r.revisadoEm ?? (r.ultimaVariante !== undefined ? r.updatedAt : undefined);

export type Confianca = 0 | 1 | 2;
export type ModoEvento = 'caso' | 'revisao' | 'nivelamento' | 'reflexao' | 'aptidao' | 'case' | 'entrevista';
/**
 * Uma tentativa registrada. Quem joga analisa esse histórico nos Distritos 9 e 10.
 * modo 'reflexao' não é resposta: é a autoexplicação depois de um acerto, gravada como evento à parte (ver
 * recordReflection). Eventos antigos podem trazer `reflexao` dentro do próprio evento do acerto.
 */
export interface ProgressEvent {
  at: string; caseId: string; tipo: Tipo | string; conceitos: string[]; modo: ModoEvento;
  correto: boolean; dicas: number; segundos: number; confianca?: Confianca; variante?: number; reflexao?: string;
  /** Investigação: faixa de linhas prevista antes da primeira execução (src/ui/previsao.ts) e quantas vieram nela. */
  previsao?: { faixa: string; confianca?: Confianca; linhas: number };
}
export interface Progress {
  records: Record<string, CaseRecord>;
  reviews: Record<string, ReviewItem>;
  placement: Nivelamento | null;
  events: ProgressEvent[];
  /** Banco de histórias STAR da Sala de Entrevista, por id. Apagar só marca `apagada` (ver apagarHistoria). */
  historias: Record<string, Historia>;
  /**
   * Conversas de promoção do AuroraOS que quem joga já viu (ids de src/progress/carreira.ts). Ausente = nenhuma.
   * Fase e cargo não são guardados: são calculados do progresso (faseDaCarreira).
   */
  promocoesVistas?: string[];
  /** Modo Seleção da Sessão de hoje (plano de 14 dias, src/progress/planoSelecao.ts). Ausente = nunca ligado. */
  planoSelecao?: PlanoSelecao;
  /**
   * Resumos para a gestão escritos depois do acerto (E4), por id do caso ou da missão. Ausente = nenhum. Mescla: o
   * mais recente vence por item (mergeResumo em src/progress/resumos.ts).
   */
  resumos?: Record<string, ResumoGestao>;
  /**
   * Simulados de entrevista técnica entregues (Centro de Seleção), por id. Ausente = nenhum. Mescla: união por id
   * (mergeSimuladosTecnicos em src/selecao/historicoTecnico.ts).
   */
  simuladosTecnicos?: Record<string, SimuladoTecnicoRegistro>;
}

/** Resumo para a gestão (até 3 frases) e a lista de conferência marcada por quem joga (ITENS_CONFERENCIA). */
export interface ResumoGestao { caseId: string; texto: string; updatedAt: string; conferencia?: boolean[] }

/** Lista de textos válida para promocoesVistas (valor salvo ou vindo da nuvem); qualquer outra coisa é descartada. */
export const ehListaDeTextos = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/**
 * Conceitos validados pelos nivelamentos (de todos os distritos). `desde`: dia local em que cada conceito foi
 * validado pela primeira vez; nivelamento salvo antes desse campo não o tem, e aí vale o dia de `updatedAt`.
 */
export interface Nivelamento { concepts: string[]; updatedAt: string; desde?: Record<string, string> }

/** Dia local em que o nivelamento validou o conceito (undefined se não validou). */
export function diaDoNivelamento(n: Nivelamento | null | undefined, conceito: string): string | undefined {
  if (!n || !n.concepts.includes(conceito)) return undefined;
  return n.desde?.[conceito] ?? localDay(new Date(n.updatedAt));
}

/**
 * História no formato STAR escrita por quem joga. `apagada` é lápide: a história fica registrada (sem o texto)
 * para a sincronização não trazê-la de volta de um aparelho desatualizado.
 */
export interface Historia {
  id: string; titulo: string; tema: string;
  situacao: string; tarefa: string; acao: string; resultado: string;
  palavrasChave: string[]; updatedAt: string; apagada?: boolean;
}
export type HistoriaNova = Omit<Historia, 'updatedAt' | 'apagada'>;

export const INTERVALOS = [1, 3, 7, 14, 30];
export const ACERTOS_PARA_DOMINAR = 3;
/** Investigação com SQL: entregas erradas que ainda valem a estrela máxima e o domínio (errar faz parte do SQL). */
export const ENTREGAS_ERRADAS_TOLERADAS = 2;
/** Dias entre o primeiro domínio de um conceito e a revisão certa que o consolida. */
export const DIAS_PARA_CONSOLIDAR = 3;

/**
 * Teto de eventos guardados, por grupo: os eventos dos casos (caso, revisão, nivelamento, reflexão), que alimentam
 * calibração e acerto por conceito, e os da Trilha de Seleção (aptidao, case, entrevista). Cada simulado grava até
 * 25 eventos; com um teto só, eles empurrariam para fora os eventos de caso. 2000 eventos da Trilha = 80 simulados.
 */
export const MAX_EVENTS = 5000;
export const MAX_EVENTS_TRILHA = 2000;
export const MODOS_TRILHA = ['aptidao', 'case', 'entrevista'] as const satisfies readonly ModoEvento[];
export const ehEventoTrilha = (e: Pick<ProgressEvent, 'modo'>): boolean => (MODOS_TRILHA as readonly string[]).includes(e.modo);

export const emptyProgress = (): Progress => ({ records: {}, reviews: {}, placement: null, events: [], historias: {} });

const pad = (n: number) => String(n).padStart(2, '0');
export const localDay = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addDays(day: string, n: number): string {
  const [y, m, dd] = day.split('-').map(Number);
  return localDay(new Date(y, m - 1, dd + n, 12));
}

/** Resultado de uma tentativa num caso novo. */
export interface CaseAttempt {
  correct: boolean; hintsUsed: number;
  /** Confiança declarada (escolhas). Erro com 2 vira armadilha; acerto com 0 é chute. */
  confianca?: Confianca;
  /** A resposta foi mostrada depois do limite de tentativas: conta como erro e encerra o caso. */
  revelado?: boolean;
  /** Tentativas erradas que ainda valem a estrela máxima (padrão 0). */
  errosTolerados?: number;
}

const itemNovo = (caseId: string, step: number, now: Date, armadilha?: boolean): ReviewItem => ({
  caseId, step, due: addDays(localDay(now), INTERVALOS[step]), updatedAt: now.toISOString(), ...(armadilha ? { armadilha: true } : {}),
});

/**
 * Missões de dados (`m-NN`, Portal de Dados): trilha própria, fora da revisão espaçada. O registro e as estrelas são
 * gravados como num caso, mas nenhuma missão ganha item de revisão (nem armadilha, nem pela migração).
 */
export const ehIdDeMissao = (id: string): boolean => /^m-\d{2}$/.test(id);

/**
 * Fora da revisão espaçada: missões (m-NN), a trilha expressa de entrevista (x-NN, content/expressa) e a revisão de
 * código de colega (r-NN, content/revisao).
 */
const foraDaRevisao = (id: string): boolean => ehIdDeMissao(id) || ehIdDaExpressa(id) || ehIdDeRevisaoCodigo(id);

/** Registro resolvido de forma "limpa": sem dica, sem passar dos erros tolerados, sem resposta revelada e sem chute. */
export function resolvidoLimpo(r: CaseRecord | undefined): boolean {
  if (!r?.solved || r.hintsUsed > 0) return false;
  if (r.errosTolerados === undefined) return true; // registro antigo: regra antiga congelada
  return !r.revelado && !r.chute && r.wrongAttempts <= r.errosTolerados;
}

/**
 * Grava uma tentativa num caso novo. Todo caso resolvido entra na revisão espaçada: limpo (resolvidoLimpo) começa no
 * passo 1 (3 dias); com erro, dica, chute ou resposta revelada, no passo 0 (amanhã). Erro com "Tenho certeza" cria
 * logo a revisão de amanhã marcada como armadilha, e a marca continua quando o caso for resolvido. Missão
 * (ehIdDeMissao) só grava o registro.
 */
export function recordResult(p: Progress, caseId: string, r: CaseAttempt, now: Date): Progress {
  const old = p.records[caseId];
  if (old?.solved) return p;
  const ts = now.toISOString();
  const resolvido = r.correct || !!r.revelado;
  const rec: CaseRecord = {
    caseId, solved: resolvido, hintsUsed: Math.max(old?.hintsUsed ?? 0, r.hintsUsed),
    wrongAttempts: (old?.wrongAttempts ?? 0) + (r.correct ? 0 : 1), updatedAt: ts,
    errosTolerados: r.errosTolerados ?? 0, versaoRegra: REGRA_ATUAL,
  };
  if (resolvido) rec.solvedAt = ts;
  if (r.revelado && !r.correct) rec.revelado = true;
  if (r.correct && r.confianca === 0) rec.chute = true;
  const next: Progress = { ...p, records: { ...p.records, [caseId]: rec } };
  if (foraDaRevisao(caseId)) return next;
  const armadilha = !!p.reviews[caseId]?.armadilha || (!r.correct && r.confianca === 2);
  if (resolvido) {
    const step = resolvidoLimpo(rec) && !armadilha ? 1 : 0;
    next.reviews = { ...p.reviews, [caseId]: itemNovo(caseId, step, now, armadilha) };
  } else if (armadilha && !p.reviews[caseId]?.armadilha) {
    next.reviews = { ...p.reviews, [caseId]: itemNovo(caseId, 0, now, true) };
  }
  return next;
}

/** updatedAt dos itens criados pela migração: mais antigo que qualquer item de verdade, que vence na sincronização. */
export const UPDATED_AT_MIGRACAO = '1970-01-01T00:00:00.000Z';

/** 1 a 7, fixo para cada id (espalha os vencimentos da migração). */
function diasDaMigracao(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 1 + (h % 7);
}

/**
 * Migração (idempotente): a regra antiga só punha na revisão os casos resolvidos com erro ou dica, e a regra nova
 * só cria o item no momento da resolução. Cada caso resolvido sem item de revisão (nem lápide) ganha um no passo 1,
 * vencendo de 1 a 7 dias a partir de hoje (diasDaMigracao), para não cair tudo no mesmo dia; a Sessão de hoje
 * continua com no máximo MAX_REVISOES_SESSAO revisões. Missões (ehIdDeMissao) ficam de fora. Sem nada a migrar, devolve o mesmo objeto.
 */
export function migrarRevisoes(p: Progress, now: Date): Progress {
  const faltam = Object.values(p.records).filter((r) => r.solved && !p.reviews[r.caseId] && !foraDaRevisao(r.caseId));
  if (faltam.length === 0) return p;
  const hoje = localDay(now);
  const reviews = { ...p.reviews };
  for (const r of faltam) reviews[r.caseId] = { caseId: r.caseId, step: 1, due: addDays(hoje, diasDaMigracao(r.caseId)), updatedAt: UPDATED_AT_MIGRACAO };
  return { ...p, reviews };
}

/**
 * `variante`: qual versão do item foi usada nesta revisão (de pickReviewVariant); 0 = original.
 * `confianca`: erro com "Tenho certeza" (2) marca armadilha; acerto com "Chute" (0) não avança e volta amanhã.
 * A marca de armadilha sai quando o item passa do passo 1 (já voltou em 1 e em 3 dias).
 */
export function recordReview(p: Progress, caseId: string, correct: boolean, now: Date, variante = 0, confianca?: Confianca): Progress {
  const item = p.reviews[caseId];
  if (!item || item.done) return p;
  const today = localDay(now), ts = now.toISOString();
  const base = { caseId, ultimaVariante: variante, revisadoEm: ts, updatedAt: ts };
  const armadilha = (!correct && confianca === 2) || !!item.armadilha;
  let next: ReviewItem;
  if (!correct) next = { ...base, step: 0, due: addDays(today, INTERVALOS[0]) };
  else if (confianca === 0) next = { ...base, step: item.step, due: addDays(today, 1) };
  else if (item.step + 1 >= INTERVALOS.length) next = { ...item, ...base, step: item.step + 1, done: true };
  else next = { ...base, step: item.step + 1, due: addDays(today, INTERVALOS[item.step + 1]) };
  if (armadilha && next.step <= 1 && !next.done) next.armadilha = true;
  else delete next.armadilha;
  const out: Progress = { ...p, reviews: { ...p.reviews, [caseId]: next } };
  // Revisão certa sem "Chute" de um caso resolvido com ajuda: vale como acerto limpo para o domínio (só a primeira).
  const rec = p.records[caseId];
  if (correct && confianca !== 0 && rec?.solved && !resolvidoLimpo(rec) && !rec.revisaoLimpaEm) {
    out.records = { ...p.records, [caseId]: { ...rec, revisaoLimpaEm: ts, updatedAt: ts } };
  }
  return out;
}

/** Uma resposta dada na tela de caso. */
export interface Answer {
  caseId: string; correct: boolean; hintsUsed: number;
  /** A resposta foi mostrada depois do limite de tentativas (múltipla escolha). */
  revelado?: boolean;
  /** Tentativas erradas que ainda valem a estrela máxima (ENTREGAS_ERRADAS_TOLERADAS na investigação). */
  errosTolerados?: number;
  /** Só na revisão: a variante usada e se já houve resposta nesta tela. */
  review?: { variante: number; jaRespondeu: boolean };
  /** Evento desta resposta (null: sem evento). */
  evento: ProgressEvent | null;
}

/**
 * O que uma resposta grava no progresso: o registro do caso (ou o item de revisão) e o evento.
 * Na revisão só a primeira resposta conta, para o item e para o evento: errar e acertar em seguida não vira
 * um acerto na Sessão de hoje nem conta duas vezes na calibração e no acerto por conceito.
 */
export function recordAnswer(p: Progress, a: Answer, now: Date): Progress {
  if (a.review?.jaRespondeu) return p;
  const confianca = a.evento?.confianca;
  let n = a.review
    ? recordReview(p, a.caseId, a.correct, now, a.review.variante, confianca)
    : recordResult(p, a.caseId, { correct: a.correct, hintsUsed: a.hintsUsed, confianca, revelado: a.revelado, errosTolerados: a.errosTolerados }, now);
  if (a.evento) n = recordEvent(n, a.evento);
  return n;
}

export interface ReviewVariant { variante: number; semente: 1 | 2; antiDecoreba: boolean }

/**
 * Qual versão do caso usar numa revisão (função pura).
 * - investigacao e dados-sujos: a mesma pergunta, mas na base B (semente 2) e com anti-decoreba.
 * - prever-saida e logica: variante step % (nVariantes + 1), onde 0 é o item original. Se cair na mesma
 *   variante da revisão anterior (acontece depois de um erro, que volta o passo a 0), pula para a seguinte.
 * - demais tipos: o original.
 * Recebe só o número de variantes (e não o Case) de propósito: o campo `variantes` do schema é de outra etapa,
 * e assim esta regra não depende do formato delas. Quem chama passa `caso.variantes?.length ?? 0`.
 */
export function pickReviewVariant(item: Pick<ReviewItem, 'step' | 'ultimaVariante'>, tipo: Tipo, nVariantes: number): ReviewVariant {
  if (tipo === 'investigacao' || tipo === 'dados-sujos') return { variante: 0, semente: 2, antiDecoreba: true };
  if ((tipo === 'prever-saida' || tipo === 'logica') && nVariantes > 0) {
    const total = nVariantes + 1;
    let variante = item.step % total;
    if (variante === item.ultimaVariante) variante = (variante + 1) % total;
    return { variante, semente: 1, antiDecoreba: false };
  }
  return { variante: 0, semente: 1, antiDecoreba: false };
}

/**
 * Revisões vencidas, mais antigas primeiro, intercaladas: dois itens seguidos não são do mesmo conceito
 * quando houver outra opção. O conceito de um caso é o primeiro de `conceitos` (o principal).
 * Sem `cases`, a fila fica só na ordem de vencimento.
 */
export function dueReviews(p: Progress, today: string, cases?: Pick<Case, 'id' | 'conceitos'>[]): string[] {
  const due = Object.values(p.reviews).filter((r) => !r.done && r.due <= today).sort((a, b) => a.due.localeCompare(b.due)).map((r) => r.caseId);
  if (!cases) return due;
  const conceito = new Map(cases.map((c) => [c.id, c.conceitos[0] ?? c.id]));
  const key = (id: string) => conceito.get(id) ?? `caso:${id}`;
  const restantes = [...due];
  const count = new Map<string, number>();
  for (const id of restantes) count.set(key(id), (count.get(key(id)) ?? 0) + 1);
  // Dá para terminar sem repetir vizinhos se nenhum conceito passar da metade (contando o último já posto).
  const viavel = (ultimo: string, n: number) => [...count].every(([k, c]) => c <= (k === ultimo ? Math.floor(n / 2) : Math.ceil(n / 2)));
  const out: string[] = [];
  let ultimo: string | undefined;
  while (restantes.length) {
    const diferentes = restantes.map((id, i) => [id, i] as const).filter(([id]) => key(id) !== ultimo);
    const tenta = (i: number) => { const k = key(restantes[i]); count.set(k, count.get(k)! - 1); const ok = viavel(k, restantes.length - 1); count.set(k, count.get(k)! + 1); return ok; };
    const escolha = diferentes.find(([, i]) => tenta(i))?.[1] ?? diferentes[0]?.[1] ?? 0;
    const [id] = restantes.splice(escolha, 1);
    count.set(key(id), count.get(key(id))! - 1);
    ultimo = key(id);
    out.push(id);
  }
  return out;
}

/**
 * Que tela abre um item da fila de revisão: `apt:<categoria>` (Sala de Testes: questão nova da categoria),
 * `tec:<cartão>` (Sala de Entrevista: cartão técnico) ou, sem prefixo, um caso.
 */
export type TipoItemRevisao = 'apt' | 'tec' | 'caso';
export function tipoDoItemDeRevisao(id: string): TipoItemRevisao {
  if (id.startsWith('apt:')) return 'apt';
  if (id.startsWith('tec:')) return 'tec';
  return 'caso';
}

/**
 * Revisões de hoje. No celular, casos que exigem o editor ficam esperando o computador (sem contar como erro);
 * as revisões `apt:` e `tec:` não usam editor e ficam na fila. `primeiro`: se estiver na fila, vem antes dos outros
 * (o item da Trilha na Sessão de hoje abre a revisão nele).
 */
export function reviewQueue(
  p: Progress, today: string, light: boolean, cases: Case[], primeiro?: string,
): { fila: string[]; paraComputador: number } {
  const due = dueReviews(p, today, cases);
  const byId = new Map(cases.map((c) => [c.id, c]));
  const fila = light ? due.filter((id) => {
    if (tipoDoItemDeRevisao(id) !== 'caso') return true;
    const c = byId.get(id); return !!c && isMobileFriendly(c);
  }) : due;
  const ordenada = primeiro && fila.includes(primeiro) ? [primeiro, ...fila.filter((id) => id !== primeiro)] : fila;
  return { fila: ordenada, paraComputador: due.length - fila.length };
}

/**
 * Estrelas. Regra nova: 3 − dicas (até 2) − erros além dos tolerados (1 até 2 a mais, 2 depois disso), no mínimo 1;
 * resposta revelada vale 1. Registro antigo (sem errosTolerados): só as dicas contam, como antes.
 */
export function stars(r?: CaseRecord): 0 | 1 | 2 | 3 {
  if (!r?.solved) return 0;
  const dicas = Math.min(r.hintsUsed, 2);
  if (r.errosTolerados === undefined) return (3 - dicas) as 1 | 2 | 3;
  if (r.revelado) return 1;
  const alem = r.wrongAttempts - r.errosTolerados;
  const erros = alem <= 0 ? 0 : alem <= 2 ? 1 : 2;
  return Math.max(1, 3 - dicas - erros) as 1 | 2 | 3;
}

export interface PlacementAnswer { correto: boolean; confianca: Confianca }

/**
 * Conceitos que o nivelamento valida: todos os itens do conceito respondidos certo e nenhum com confiança "Chute" (0).
 * `respostas[i]` é a resposta do item `itens[i]`; item sem resposta conta como não validado.
 */
export function placementMastery(itens: Pick<PlacementItem, 'conceitos'>[], respostas: PlacementAnswer[]): string[] {
  const ok = new Map<string, boolean>();
  itens.forEach((it, i) => {
    const r = respostas[i];
    const valido = !!r && r.correto && r.confianca !== 0;
    for (const k of it.conceitos) ok.set(k, (ok.get(k) ?? true) && valido);
  });
  return [...ok].filter(([, v]) => v).map(([k]) => k);
}

/** Registra uma resposta do nivelamento como evento (modo 'nivelamento', com a confiança). Não mexe nos casos. */
export function recordPlacementAnswer(
  p: Progress, item: Pick<PlacementItem, 'id' | 'tipo' | 'conceitos' | 'resposta'>,
  r: { escolha: number; confianca: Confianca; segundos: number }, now: Date,
): Progress {
  return recordEvent(p, {
    at: now.toISOString(), caseId: item.id, tipo: item.tipo, conceitos: [...item.conceitos], modo: 'nivelamento',
    correto: r.escolha === item.resposta, dicas: 0, segundos: r.segundos, confianca: r.confianca,
  });
}

/** Grava os conceitos validados; quem continua validado mantém o dia em que foi validado (`desde`). */
export function withPlacement(p: Progress, concepts: string[], now: Date): Progress {
  const hoje = localDay(now);
  const desde: Record<string, string> = {};
  for (const k of concepts) desde[k] = diaDoNivelamento(p.placement, k) ?? hoje;
  return { ...p, placement: { concepts: [...concepts], updatedAt: now.toISOString(), desde } };
}

/**
 * Dia em que o caso conta como acerto limpo para o domínio: o da resolução limpa (resolvidoLimpo) ou, se foi
 * resolvido com ajuda, o da primeira revisão certa sem "Chute" (revisaoLimpaEm). undefined: ainda não conta.
 */
function diaDoAcertoLimpo(r: CaseRecord | undefined): string | undefined {
  if (resolvidoLimpo(r)) return localDay(new Date(r!.solvedAt ?? r!.updatedAt));
  if (r?.solved && r.revisaoLimpaEm) return localDay(new Date(r.revisaoLimpaEm));
  return undefined;
}

/**
 * Dia em que cada conceito ficou dominado pela primeira vez (o ACERTOS_PARA_DOMINAR-ésimo caso com acerto limpo,
 * resolvido ou revisado, ou o nivelamento).
 */
function diaDoDominio(p: Progress, cases: Case[]): Map<string, string> {
  const dias = new Map<string, string[]>();
  for (const c of cases) {
    const dia = diaDoAcertoLimpo(p.records[c.id]);
    if (!dia) continue;
    for (const k of c.conceitos) dias.set(k, [...(dias.get(k) ?? []), dia]);
  }
  const out = new Map<string, string>();
  for (const [k, ds] of dias) if (ds.length >= ACERTOS_PARA_DOMINAR) out.set(k, ds.sort()[ACERTOS_PARA_DOMINAR - 1]);
  for (const k of p.placement?.concepts ?? []) {
    const dia = diaDoNivelamento(p.placement, k)!;
    if (!out.has(k) || dia < out.get(k)!) out.set(k, dia);
  }
  return out;
}

/**
 * Conceitos dominados: ACERTOS_PARA_DOMINAR casos resolvidos de forma limpa (resolvidoLimpo) ou, se resolvidos com
 * ajuda, depois acertados na revisão sem "Chute" (revisaoLimpaEm), ou o nivelamento.
 * É o que abre o distrito seguinte (isDistrictUnlocked), para o jogo não travar esperando o tempo passar.
 */
export function masteredConcepts(p: Progress, cases: Case[]): Set<string> {
  return new Set(diaDoDominio(p, cases).keys());
}

/** Conceitos que ficaram dominados (pela primeira vez) naquele dia local, na ordem em que aparecem nos casos. */
export function conceitosDominadosEm(p: Progress, cases: Case[], dia: string): string[] {
  return [...diaDoDominio(p, cases)].filter(([, d]) => d === dia).map(([k]) => k);
}

/**
 * Conceitos consolidados: dominados e lembrados sem ajuda DIAS_PARA_CONSOLIDAR ou mais dias depois do primeiro
 * domínio, de um destes jeitos: uma revisão certa (sem "Chute") de um caso do conceito, ou um caso do conceito
 * resolvido de forma limpa (resolvidoLimpo) nesse prazo. O segundo jeito vale para todo conceito, e é o que faz
 * consolidar quem dominou pelo nivelamento e ainda não tem casos na revisão: resolver limpo um caso novo dias
 * depois mostra o mesmo que acertar uma revisão. Mostra que o aprendizado ficou, não só que aconteceu.
 */
export function consolidatedConcepts(p: Progress, cases: Case[]): Set<string> {
  const dominio = diaDoDominio(p, cases);
  const out = new Set<string>();
  const marcar = (conceitos: string[], dia: string) => {
    for (const k of conceitos) {
      const desde = dominio.get(k);
      if (desde && dia >= addDays(desde, DIAS_PARA_CONSOLIDAR)) out.add(k);
    }
  };
  for (const e of p.events) {
    if (e.modo !== 'revisao' || !e.correto || e.confianca === 0) continue;
    marcar(e.conceitos, localDay(new Date(e.at)));
  }
  for (const c of cases) {
    const r = p.records[c.id];
    if (resolvidoLimpo(r)) marcar(c.conceitos, localDay(new Date(r!.solvedAt ?? r!.updatedAt)));
  }
  return out;
}

/** Distritos com casos em que todos os conceitos estão consolidados (selo 🏅 no mapa e no início). */
export function consolidatedDistricts(p: Progress, cases: Case[]): Set<number> {
  const ok = consolidatedConcepts(p, cases);
  const porDistrito = new Map<number, boolean>();
  for (const c of cases) porDistrito.set(c.distrito, (porDistrito.get(c.distrito) ?? true) && c.conceitos.every((k) => ok.has(k)));
  return new Set([...porDistrito].filter(([, v]) => v).map(([n]) => n));
}

/** O desbloqueio continua pelo domínio simples (masteredConcepts), não pelo consolidado, para não travar o jogo. */
export function isDistrictUnlocked(n: number, p: Progress, cases: Case[]): boolean {
  if (n <= 1) return true;
  const prev = cases.filter((c) => c.distrito === n - 1);
  if (prev.length === 0) return false;
  const mastered = masteredConcepts(p, cases);
  const allMastered = prev.every((c) => c.conceitos.every((k) => mastered.has(k)));
  const boss = prev.find((c) => c.chefe);
  return allMastered && !!boss && !!p.records[boss.id]?.solved;
}

export const eventId = (e: Pick<ProgressEvent, 'at' | 'caseId'>): string => `${e.at}|${e.caseId}`;

/**
 * União de listas de eventos: sem duplicar (id = instante + caso), em ordem de data, só os mais recentes de cada
 * grupo (MAX_EVENTS dos casos e MAX_EVENTS_TRILHA da Trilha). O corte depende só do conjunto, então a mescla
 * continua comutativa.
 */
export function mergeEvents(...listas: ProgressEvent[][]): ProgressEvent[] {
  const porId = new Map<string, ProgressEvent>();
  for (const lista of listas) for (const e of lista) if (!porId.has(eventId(e))) porId.set(eventId(e), e);
  const todos = [...porId.values()].sort((a, b) => a.at.localeCompare(b.at) || a.caseId.localeCompare(b.caseId));
  let sobraTrilha = todos.filter(ehEventoTrilha).length - MAX_EVENTS_TRILHA;
  let sobraCasos = todos.length - (sobraTrilha + MAX_EVENTS_TRILHA) - MAX_EVENTS;
  if (sobraTrilha <= 0 && sobraCasos <= 0) return todos;
  return todos.filter((e) => (ehEventoTrilha(e) ? sobraTrilha-- <= 0 : sobraCasos-- <= 0));
}

export function recordEvent(p: Progress, e: ProgressEvent): Progress {
  return { ...p, events: mergeEvents(p.events, [e]) };
}

/** Evento que é resposta (caso, revisão, nivelamento), e não reflexão. */
export const isAnswerEvent = (e: ProgressEvent): boolean => e.modo !== 'reflexao';

/**
 * Grava a reflexão de quem joga como um segundo evento (modo 'reflexao'), ligado ao caso do acerto. O acerto já foi
 * gravado na hora; como a nuvem só insere eventos (id repetido é ignorado), a reflexão não pode completar o mesmo
 * evento depois. O instante é pelo menos 1 ms depois do acerto, para o id (instante + caso) ser outro.
 */
export function recordReflection(p: Progress, acerto: ProgressEvent, texto: string, now: Date): Progress {
  const t = Math.max(now.getTime(), new Date(acerto.at).getTime() + 1);
  return recordEvent(p, {
    at: new Date(t).toISOString(), caseId: acerto.caseId, tipo: acerto.tipo, conceitos: [...acerto.conceitos], modo: 'reflexao',
    correto: acerto.correto, dicas: acerto.dicas, segundos: 0, reflexao: cortar(texto, MAX_REFLEXAO),
  });
}

const CSV_COLUNAS = ['data', 'caso', 'tipo', 'conceitos', 'modo', 'correto', 'dicas', 'segundos', 'confianca', 'variante', 'reflexao', 'previsao', 'previsao_confianca', 'linhas_reais'];
function csvCampo(v: string | number | undefined): string {
  if (v === undefined) return '';
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Histórico em CSV (RFC 4180: vírgula, aspas duplicadas, linhas separadas por CRLF). Datas em ISO (UTC),
 * conceitos separados por ";", correto como 1/0, campos opcionais vazios quando ausentes.
 * Linhas de modo "reflexao" não são respostas: correto, dicas, segundos, confiança e variante ficam vazios.
 */
export function exportEventsCsv(p: Progress): string {
  const linhas = p.events.map((e) => (isAnswerEvent(e)
    ? [e.at, e.caseId, e.tipo, e.conceitos.join(';'), e.modo, e.correto ? 1 : 0, e.dicas, e.segundos, e.confianca, e.variante, e.reflexao,
      e.previsao?.faixa, e.previsao?.confianca, e.previsao?.linhas]
    : [e.at, e.caseId, e.tipo, e.conceitos.join(';'), e.modo, undefined, undefined, undefined, undefined, undefined, e.reflexao,
      undefined, undefined, undefined]
  ).map(csvCampo).join(','));
  return [CSV_COLUNAS.join(','), ...linhas].join('\r\n');
}

export const ROTULOS_CONFIANCA = ['Chute', 'Acho que sim', 'Tenho certeza'] as const;
export interface CalibrationRow { confianca: Confianca; rotulo: (typeof ROTULOS_CONFIANCA)[number]; respostas: number; acertos: number; taxa: number | null }

/** Para cada nível de confiança declarado, quantas respostas e a taxa de acerto (null se não houver respostas). */
export function calibration(p: Progress): CalibrationRow[] {
  return ([0, 1, 2] as const).map((confianca) => {
    const es = p.events.filter((e) => isAnswerEvent(e) && e.confianca === confianca);
    const acertos = es.filter((e) => e.correto).length;
    return { confianca, rotulo: ROTULOS_CONFIANCA[confianca], respostas: es.length, acertos, taxa: es.length ? acertos / es.length : null };
  });
}

/**
 * Cria ou edita uma história. Uma história apagada não volta por aqui (o id fica encerrado). Cada campo é cortado em
 * LIMITES_HISTORIA, para a linha caber no limite da nuvem (src/progress/limites.ts).
 */
export function salvarHistoria(p: Progress, h: HistoriaNova, now: Date): Progress {
  if (p.historias[h.id]?.apagada) return p;
  const nova: Historia = {
    id: h.id, titulo: cortar(h.titulo, L.titulo), tema: h.tema, situacao: cortar(h.situacao, L.parte), tarefa: cortar(h.tarefa, L.parte),
    acao: cortar(h.acao, L.parte), resultado: cortar(h.resultado, L.parte),
    palavrasChave: h.palavrasChave.slice(0, L.palavras).map((k) => cortar(k, L.palavra)), updatedAt: now.toISOString(),
  };
  return { ...p, historias: { ...p.historias, [h.id]: nova } };
}

/** Apaga uma história: marca `apagada` e limpa o texto, mas mantém o registro (lápide para a sincronização). */
export function apagarHistoria(p: Progress, id: string, now: Date): Progress {
  const h = p.historias[id];
  if (!h) return p;
  const lapide: Historia = {
    id, titulo: '', tema: h.tema, situacao: '', tarefa: '', acao: '', resultado: '', palavrasChave: [],
    updatedAt: now.toISOString(), apagada: true,
  };
  return { ...p, historias: { ...p.historias, [id]: lapide } };
}

/** Histórias não apagadas, a mais recente primeiro. */
export const historiasAtivas = (p: Progress): Historia[] =>
  Object.values(p.historias ?? {}).filter((h) => !h.apagada).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));

/** Id do item de revisão de um cartão técnico da Sala de Entrevista. */
export const tecId = (cartaoId: string): string => `tec:${cartaoId}`;

/**
 * Autoavaliação de um cartão técnico ("eu sabia" ou não). Na primeira vez o cartão entra na revisão espaçada para
 * amanhã; depois segue recordReview (acerto avança 3, 7, 14, 30 dias; erro volta para amanhã).
 */
export function registrarCartaoTecnico(p: Progress, cartaoId: string, sabia: boolean, now: Date): Progress {
  const id = tecId(cartaoId);
  if (p.reviews[id]) return recordReview(p, id, sabia, now);
  return { ...p, reviews: { ...p.reviews, [id]: itemNovo(id, 0, now) } };
}

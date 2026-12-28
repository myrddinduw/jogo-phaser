import type { Area, Case, Dificuldade } from '../../content/schema';
import { comoAbrirDistrito, textoComoAbrir } from '../../progress/desbloqueio';
import { dueReviews, isDistrictUnlocked, stars, type Progress } from '../../progress/model';

/**
 * Caixa do Correio interno (lógica pura): cada caso é um e-mail da área dele. Andares abertos entram inteiros; do
 * primeiro andar trancado que tem casos entra só o chefe, lacrado, com o que falta para abrir.
 */

export const ROTULO_AREA: Record<Area, string> = {
  atendimento: 'Atendimento', cadastro: 'Cadastro', marketing: 'Marketing', produtos: 'Produtos',
  transacoes: 'Transações', cartoes: 'Cartões', cobranca: 'Cobrança', fraude: 'Fraude', credito: 'Crédito',
  risco: 'Risco', engenharia: 'Engenharia', regulacao: 'Regulação',
};

export type EstadoEmail = 'novo' | 'resolvido' | 'revisar' | 'trancado';
export interface Email {
  caseId: string; andar: number; ordem: number; remetente: string; assunto: string; previa: string;
  conceitos: string[]; estado: EstadoEmail; estrelas: 0 | 1 | 2 | 3; chefe: boolean; dificuldade: Dificuldade;
  minutos: number; comoAbrir: string | null;
}
/**
 * `chamados`: chamados do Portal (missões de dados); `revisao-codigo`: pedidos de revisão de código (r-NN,
 * revisaoDeCodigo.ts). Nenhum e-mail de caso de andar entra nessas duas.
 */
export type Pasta = { tipo: 'entrada' } | { tipo: 'resolvidos' } | { tipo: 'revisar' } | { tipo: 'andar'; andar: number } | { tipo: 'chamados' } | { tipo: 'revisao-codigo' };

const LIMITE_PREVIA = 140;

/** Primeira frase do texto (até ".", "!" ou "?" seguido de espaço ou do fim), em uma linha e com no máximo 140 caracteres. */
export function primeiraFrase(texto: string): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  const m = /^.*?[.!?](?=\s|$)/.exec(limpo);
  const frase = m ? m[0] : limpo;
  return frase.length > LIMITE_PREVIA ? frase.slice(0, LIMITE_PREVIA - 1).trimEnd() + '…' : frase;
}

function email(c: Case, p: Progress, vencidas: Set<string>, comoAbrir: string | null): Email {
  const r = p.records[c.id];
  const estado: EstadoEmail = comoAbrir !== null ? 'trancado' : vencidas.has(c.id) ? 'revisar' : r?.solved ? 'resolvido' : 'novo';
  return {
    caseId: c.id, andar: c.distrito, ordem: c.ordem, remetente: ROTULO_AREA[c.area], assunto: c.titulo,
    previa: comoAbrir !== null ? primeiraFrase(comoAbrir) : primeiraFrase(c.historia),
    conceitos: [...c.conceitos], estado, estrelas: r?.solved ? stars(r) : 0, chefe: c.chefe,
    dificuldade: c.dificuldade, minutos: c.minutos, comoAbrir,
  };
}

export function emailsDoCorreio(p: Progress, cases: Case[], today: string): Email[] {
  const vencidas = new Set(dueReviews(p, today));
  const ordenados = [...cases].sort((a, b) => a.distrito - b.distrito || a.ordem - b.ordem);
  const andares = [...new Set(ordenados.map((c) => c.distrito))];
  const out: Email[] = [];
  for (const n of andares) {
    const doAndar = ordenados.filter((c) => c.distrito === n);
    if (isDistrictUnlocked(n, p, cases)) {
      for (const c of doAndar) out.push(email(c, p, vencidas, null));
      continue;
    }
    const chefe = doAndar.find((c) => c.chefe);
    const info = comoAbrirDistrito(n, p, cases);
    if (chefe && info) out.push(email(chefe, p, vencidas, textoComoAbrir(info)));
    break;
  }
  return out;
}

const foiResolvido = (e: Email) => e.estado === 'resolvido' || e.estado === 'revisar';

export function filtrarPasta(emails: Email[], pasta: Pasta): Email[] {
  switch (pasta.tipo) {
    case 'entrada': return emails.filter((e) => e.estado !== 'resolvido');
    case 'resolvidos': return emails.filter(foiResolvido);
    case 'revisar': return emails.filter((e) => e.estado === 'revisar');
    case 'andar': return emails.filter((e) => e.andar === pasta.andar);
    case 'chamados': return [];
    case 'revisao-codigo': return [];
  }
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Busca no assunto, no remetente e nos conceitos, sem acento e sem diferença de maiúsculas. Termo vazio devolve tudo. */
export function buscarEmails(emails: Email[], termo: string): Email[] {
  const t = normalizar(termo);
  if (!t) return emails;
  return emails.filter((e) => [e.assunto, e.remetente, ...e.conceitos].some((campo) => normalizar(campo).includes(t)));
}

export function contagens(emails: Email[]): {
  entrada: number; resolvidos: number; revisar: number; porAndar: Record<number, { resolvidos: number; total: number }>;
} {
  const porAndar: Record<number, { resolvidos: number; total: number }> = {};
  for (const e of emails) {
    const a = (porAndar[e.andar] ??= { resolvidos: 0, total: 0 });
    a.total++;
    if (foiResolvido(e)) a.resolvidos++;
  }
  return {
    entrada: filtrarPasta(emails, { tipo: 'entrada' }).length,
    resolvidos: emails.filter(foiResolvido).length,
    revisar: emails.filter((e) => e.estado === 'revisar').length,
    porAndar,
  };
}

export type Leitura = { tipo: 'nenhum' } | { tipo: 'caso'; email: Email } | { tipo: 'lacrado'; email: Email | null; texto: string };

/**
 * O que o painel de leitura mostra para o caso pedido: o caso (e-mail aberto da caixa), o que falta para abrir
 * (e-mail lacrado, ou caso de um andar além do lacrado, pedido por um link) ou nada (sem caso ou id desconhecido).
 */
export function leituraDoCaso(emails: Email[], caseId: string | undefined, p: Progress, cases: Case[]): Leitura {
  if (!caseId) return { tipo: 'nenhum' };
  const e = emails.find((x) => x.caseId === caseId);
  if (e) return e.comoAbrir !== null ? { tipo: 'lacrado', email: e, texto: e.comoAbrir } : { tipo: 'caso', email: e };
  const c = cases.find((x) => x.id === caseId);
  const info = c ? comoAbrirDistrito(c.distrito, p, cases) : null;
  if (!info || info.aberto) return { tipo: 'nenhum' };
  return { tipo: 'lacrado', email: null, texto: textoComoAbrir(info) };
}

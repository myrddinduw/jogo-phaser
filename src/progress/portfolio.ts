/**
 * Portfólio exportável (E5): um arquivo HTML estático, autocontido e imprimível montado a partir do progresso, para
 * quem joga mostrar em candidaturas. Sem JS, sem rede (CSP `default-src 'none'`), CSS embutido. Traz o que foi
 * resolvido (distritos, missões e trilha expressa) com os conceitos praticados e a consulta de quem joga (ou a
 * oficial, marcada como solução de referência), os resumos para a gestão e os conceitos dominados. Nada sobre a
 * pessoa é inventado: o nome só aparece se estiver no perfil do aparelho. Todo texto passa por escaparHtml.
 */
import type { Case } from '../content/schema';
import type { ConsultasGuardadas } from './consultasGuardadas';
import { masteredConcepts, stars, type Progress } from './model';
import { resumosEscritos } from './resumos';

export const AVISO_DADOS_SINTETICOS =
  'Dados 100% sintéticos: clientes, contas, valores e tabelas vêm do Banco Aurora, um banco fictício do jogo Detetive ' +
  'de Dados. Nenhum dado é real nem de cliente de verdade.';

export interface FontesDoPortfolio {
  /** Casos dos distritos (allCases()). */
  casos: Case[];
  missoes: Case[];
  expressa: Case[];
  /** Consultas aceitas guardadas no aparelho (lerConsultas). */
  consultas: ConsultasGuardadas;
  /** Título do cartão de conceito; sem cartão, o id aparece. */
  tituloDoConceito: (id: string) => string | undefined;
  geradoEm: Date;
  /** Nome do perfil do aparelho (nomeDoPerfilDoAparelho); null = sem nome. */
  nome: string | null;
}

export function escaparHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const dois = (n: number) => String(n).padStart(2, '0');
const dataBr = (d: Date) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
const diaIso = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;

export const nomeDoArquivoDoPortfolio = (d: Date): string => `portfolio-detetive-de-dados-${diaIso(d)}.html`;

/** Mesmo critério do crachá do AuroraOS (src/os/perfil.ts, `detetive.os.perfil`), sem carregar o pacote do AuroraOS. */
export function nomeDoPerfilDoAparelho(kv: Pick<Storage, 'getItem'>): string | null {
  try {
    const v: unknown = JSON.parse(kv.getItem('detetive.os.perfil') ?? 'null');
    if (!v || typeof v !== 'object') return null;
    const nome = (v as { nome?: unknown }).nome;
    if (typeof nome !== 'string') return null;
    const n = nome.trim();
    return n && [...n].length <= 40 ? n : null;
  } catch {
    return null;
  }
}

const e = escaparHtml;

const CSS = `
*{box-sizing:border-box}
body{font-family:Georgia,"Times New Roman",serif;color:#1d1d1f;background:#fff;max-width:52rem;margin:0 auto;padding:2rem 1.25rem;line-height:1.5}
h1{font-size:1.7rem;margin:0 0 .25rem}
h2{font-size:1.25rem;border-bottom:2px solid #1d1d1f;padding-bottom:.2rem;margin-top:2rem}
h3.grupo{font-size:1.1rem;margin:1.25rem 0 .25rem}
h4{font-size:1rem;margin:0 0 .25rem}
.sub{color:#4a4a4f;margin:0}
.aviso{border:2px solid #8a5a00;background:#fff6e0;padding:.75rem 1rem;margin:1rem 0;font-weight:bold}
.item{border:1px solid #c9c9cf;border-radius:6px;padding:.75rem 1rem;margin:.75rem 0;page-break-inside:avoid;break-inside:avoid}
.meta{color:#4a4a4f;font-size:.9rem;margin:.15rem 0}
.rotulo{font-size:.85rem;font-weight:bold;margin:.5rem 0 .15rem}
.ref{color:#5b3a00}
pre{font-family:"Courier New",Courier,monospace;font-size:.85rem;background:#f4f4f6;border:1px solid #dcdce0;padding:.5rem .75rem;white-space:pre-wrap;word-break:break-word;margin:0}
ul.conceitos{columns:2;padding-left:1.2rem}
blockquote{margin:.25rem 0;padding:.25rem .75rem;border-left:4px solid #6b6b70}
footer{margin-top:2rem;font-size:.85rem;color:#4a4a4f}
@media print{body{padding:0;max-width:none}.aviso{background:none}pre{background:none}h2{page-break-after:avoid;break-after:avoid}}
`;

interface Grupo { titulo: string; casos: Case[] }

const porDistrito = (a: Case, b: Case) => a.distrito - b.distrito || a.ordem - b.ordem || a.id.localeCompare(b.id);
const porOrdem = (a: Case, b: Case) => a.ordem - b.ordem || a.id.localeCompare(b.id);

function grupos(p: Progress, f: FontesDoPortfolio): Grupo[] {
  const feito = (c: Case) => p.records[c.id]?.solved === true;
  const out: Grupo[] = [];
  const casos = f.casos.filter(feito).sort(porDistrito);
  for (const d of [...new Set(casos.map((c) => c.distrito))]) out.push({ titulo: `Distrito ${d}`, casos: casos.filter((c) => c.distrito === d) });
  const missoes = f.missoes.filter(feito).sort(porOrdem);
  if (missoes.length) out.push({ titulo: 'Missões de dados', casos: missoes });
  const expressa = f.expressa.filter(feito).sort(porOrdem);
  if (expressa.length) out.push({ titulo: 'Trilha expressa de entrevista', casos: expressa });
  return out;
}

function blocoDeConsulta(sua: string | undefined, referencia: string | undefined): string {
  if (sua) return `<p class="rotulo">Sua consulta</p><pre>${e(sua)}</pre>`;
  if (referencia) {
    return `<p class="rotulo ref">Solução de referência (a sua consulta não ficou guardada neste aparelho)</p><pre>${e(referencia)}</pre>`;
  }
  return '';
}

const TEM_CONSULTA = new Set(['investigacao', 'dados-sujos', 'achar-erro', 'montar-pecas']);

function itemHtml(c: Case, p: Progress, f: FontesDoPortfolio): string {
  const conceitos = c.conceitos.map((k) => f.tituloDoConceito(k) ?? k);
  const n = stars(p.records[c.id]);
  const minhas = f.consultas[c.id] ?? {};
  const partes: string[] = [`<article class="item" id="${e(c.id)}">`, `<h4>${e(c.titulo)}${c.chefe ? ' (caso chefe)' : ''}</h4>`];
  if (c.missao) partes.push(`<p class="meta">Chamado ${e(c.missao.chamado)} · ${e(c.missao.remetente)}</p>`);
  partes.push(`<p class="meta">Conceitos praticados: ${e(conceitos.join(', '))}${n > 0 ? ` · ${'★'.repeat(n)}` : ''}</p>`);
  if (c.etapas && c.etapas.length > 0) {
    c.etapas.forEach((et, i) => {
      partes.push(`<p class="rotulo">Etapa ${i + 1}${et.titulo ? ` · ${e(et.titulo)}` : ''}</p><p>${e(et.pergunta)}</p>`);
      if (et.tipo === 'escolha') partes.push(`<p><strong>Decisão:</strong> ${e(et.opcoes[et.resposta])}</p>`);
      else partes.push(blocoDeConsulta(minhas[i], et.consultaOficial));
    });
  } else {
    partes.push(`<p>${e(c.pergunta)}</p>`);
    if (TEM_CONSULTA.has(c.tipo)) partes.push(blocoDeConsulta(minhas[0], c.consultaOficial));
  }
  partes.push('</article>');
  return partes.join('\n');
}

/** Monta o HTML do portfólio. Mesma entrada, mesmo texto (ordem estável, sem relógio além de `geradoEm`). */
export function montarPortfolio(p: Progress, f: FontesDoPortfolio): string {
  const titulo = f.nome ? `Portfólio de SQL · ${f.nome}` : 'Portfólio de SQL · Detetive de Dados';
  const gs = grupos(p, f);
  const todos = [...f.casos, ...f.missoes, ...f.expressa];
  const tituloDoCaso = new Map(todos.map((c) => [c.id, c.titulo]));
  const resumos = resumosEscritos(p);
  const dominados = [...masteredConcepts(p, [...f.casos, ...f.expressa])]
    .map((k) => ({ k, t: f.tituloDoConceito(k) ?? k }))
    .sort((a, b) => a.t.localeCompare(b.t, 'pt-BR') || a.k.localeCompare(b.k));
  const resolvidos = gs.reduce((s, g) => s + g.casos.length, 0);

  const corpo: string[] = [];
  corpo.push(`<header><h1>${e(titulo)}</h1>`);
  corpo.push(`<p class="sub">Exercícios de SQL e análise de dados resolvidos no jogo Detetive de Dados · gerado em ${dataBr(f.geradoEm)}</p></header>`);
  corpo.push(`<p class="aviso">${e(AVISO_DADOS_SINTETICOS)}</p>`);
  if (resolvidos === 0 && resumos.length === 0 && dominados.length === 0) {
    corpo.push('<p>Ainda não há casos resolvidos neste aparelho. Resolva o primeiro caso e exporte de novo: cada caso resolvido entra aqui com a consulta e os conceitos praticados.</p>');
  } else {
    corpo.push(`<p>${resolvidos === 1 ? '1 caso resolvido' : `${resolvidos} casos resolvidos`} · ${dominados.length === 1 ? '1 conceito dominado' : `${dominados.length} conceitos dominados`}</p>`);
  }
  if (resumos.length > 0) {
    corpo.push('<section><h2>Resumos para a gestão</h2>');
    for (const r of resumos) {
      corpo.push(`<article class="item"><h4>${e(tituloDoCaso.get(r.caseId) ?? r.caseId)}</h4><blockquote>${e(r.texto)}</blockquote>` +
        `<p class="meta">Escrito em ${dataBr(new Date(r.updatedAt))}</p></article>`);
    }
    corpo.push('</section>');
  }
  if (dominados.length > 0) {
    corpo.push('<section><h2>Conceitos dominados</h2><ul class="conceitos">');
    for (const d of dominados) corpo.push(`<li>${e(d.t)}</li>`);
    corpo.push('</ul></section>');
  }
  if (resolvidos > 0) {
    corpo.push('<section><h2>O que foi resolvido</h2>');
    for (const g of gs) {
      corpo.push(`<h3 class="grupo">${e(g.titulo)}</h3>`);
      for (const c of g.casos) corpo.push(itemHtml(c, p, f));
    }
    corpo.push('</section>');
  }
  corpo.push(`<footer><p>${e(AVISO_DADOS_SINTETICOS)}</p></footer>`);

  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${e(titulo)}</title>`,
    `<style>${CSS}</style>`,
    '</head>',
    '<body>',
    ...corpo,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

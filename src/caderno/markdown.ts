/**
 * Markdown simples das células de texto, lido para uma árvore que a tela desenha com elementos React (sem
 * dangerouslySetInnerHTML): HTML cru, links e imagens ficam como texto. Aceita títulos (#, ##, ###), parágrafos,
 * listas (- ou 1.), citação (>), bloco de código (```), **negrito**, *itálico* e `código`.
 */
export type Inline =
  | { t: 'texto'; v: string }
  | { t: 'codigo'; v: string }
  | { t: 'negrito'; filhos: Inline[] }
  | { t: 'italico'; filhos: Inline[] };

export type Bloco =
  | { t: 'titulo'; nivel: 1 | 2 | 3; filhos: Inline[] }
  | { t: 'paragrafo'; linhas: Inline[][] }
  | { t: 'lista'; ordenada: boolean; itens: Inline[][] }
  | { t: 'codigo'; v: string }
  | { t: 'citacao'; filhos: Inline[] };

const ENFASE = /`([^`]+)`|\*\*(\S(?:[^*]*?\S)?)\*\*|\*(\S(?:[^*]*?\S)?)\*/;

export function lerInline(s: string): Inline[] {
  const saida: Inline[] = [];
  const texto = (v: string) => {
    if (!v) return;
    const ult = saida[saida.length - 1];
    if (ult?.t === 'texto') ult.v += v; else saida.push({ t: 'texto', v });
  };
  let resto = s;
  for (let m = ENFASE.exec(resto); m; m = ENFASE.exec(resto)) {
    texto(resto.slice(0, m.index));
    if (m[1] !== undefined) saida.push({ t: 'codigo', v: m[1] });
    else if (m[2] !== undefined) saida.push({ t: 'negrito', filhos: lerInline(m[2]) });
    else saida.push({ t: 'italico', filhos: lerInline(m[3]) });
    resto = resto.slice(m.index + m[0].length);
  }
  texto(resto);
  return saida;
}

const TITULO = /^(#{1,3})\s+(.*)$/;
const ITEM = /^[-*]\s+(.*)$/;
const ITEM_NUM = /^\d{1,3}[.)]\s+(.*)$/;
const CITACAO = /^>\s?(.*)$/;
const CERCA = /^```/;

export function lerMarkdown(texto: string): Bloco[] {
  const linhas = texto.replace(/\r\n?/g, '\n').split('\n');
  const blocos: Bloco[] = [];
  let i = 0;
  const especial = (l: string) => !l.trim() || TITULO.test(l) || ITEM.test(l) || ITEM_NUM.test(l) || CITACAO.test(l) || CERCA.test(l);
  while (i < linhas.length) {
    const l = linhas[i];
    if (!l.trim()) { i++; continue; }
    if (CERCA.test(l)) {
      const corpo: string[] = [];
      for (i++; i < linhas.length && !CERCA.test(linhas[i]); i++) corpo.push(linhas[i]);
      i++;
      blocos.push({ t: 'codigo', v: corpo.join('\n') });
      continue;
    }
    const tit = TITULO.exec(l);
    if (tit) { blocos.push({ t: 'titulo', nivel: tit[1].length as 1 | 2 | 3, filhos: lerInline(tit[2].trim()) }); i++; continue; }
    const lista = ITEM.test(l) ? { re: ITEM, ordenada: false } : ITEM_NUM.test(l) ? { re: ITEM_NUM, ordenada: true } : null;
    if (lista) {
      const itens: Inline[][] = [];
      for (let m = lista.re.exec(linhas[i] ?? ''); m; m = lista.re.exec(linhas[i] ?? '')) { itens.push(lerInline(m[1].trim())); i++; }
      blocos.push({ t: 'lista', ordenada: lista.ordenada, itens });
      continue;
    }
    if (CITACAO.test(l)) {
      const partes: string[] = [];
      for (let m = CITACAO.exec(linhas[i] ?? ''); m; m = CITACAO.exec(linhas[i] ?? '')) { partes.push(m[1].trim()); i++; }
      blocos.push({ t: 'citacao', filhos: lerInline(partes.join(' ')) });
      continue;
    }
    const par: Inline[][] = [];
    do { par.push(lerInline(linhas[i].trim())); i++; } while (i < linhas.length && !especial(linhas[i]));
    blocos.push({ t: 'paragrafo', linhas: par });
  }
  return blocos;
}

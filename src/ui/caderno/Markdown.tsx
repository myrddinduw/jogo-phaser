/** Desenha o markdown simples de uma célula de texto só com elementos React: HTML cru aparece como texto. */
import { Fragment, type ReactNode } from 'react';
import { lerMarkdown, type Inline } from '../../caderno/markdown';

function inline(xs: Inline[]): ReactNode {
  return xs.map((x, i) => {
    switch (x.t) {
      case 'texto': return <Fragment key={i}>{x.v}</Fragment>;
      case 'codigo': return <code key={i}>{x.v}</code>;
      case 'negrito': return <strong key={i}>{inline(x.filhos)}</strong>;
      case 'italico': return <em key={i}>{inline(x.filhos)}</em>;
    }
  });
}

export function Markdown({ texto }: { texto: string }) {
  return (
    <div className="caderno-md">
      {lerMarkdown(texto).map((b, i) => {
        switch (b.t) {
          // # vira h3 (a página e a janela já têm h1 e h2).
          case 'titulo': return b.nivel === 1 ? <h3 key={i}>{inline(b.filhos)}</h3> : b.nivel === 2 ? <h4 key={i}>{inline(b.filhos)}</h4> : <h5 key={i}>{inline(b.filhos)}</h5>;
          case 'paragrafo': return <p key={i}>{b.linhas.map((l, j) => <Fragment key={j}>{j > 0 && ' '}{inline(l)}</Fragment>)}</p>;
          case 'lista': {
            const itens = b.itens.map((it, j) => <li key={j}>{inline(it)}</li>);
            return b.ordenada ? <ol key={i}>{itens}</ol> : <ul key={i}>{itens}</ul>;
          }
          case 'codigo': return <pre key={i}><code>{b.v}</code></pre>;
          case 'citacao': return <blockquote key={i}>{inline(b.filhos)}</blockquote>;
        }
      })}
    </div>
  );
}

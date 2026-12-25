import type { GraficoBarras, Questao, TabelaDados } from '../../../aptidao/types';
import { fmtNum } from '../../../aptidao/comum';
import { ehComparacao } from '../../../aptidao/velocidade';

/** Tabela simples (sem banco) dos itens de tabela e de velocidade. */
export function TabelaSimples({ t }: { t: TabelaDados }) {
  return (
    <div className="table-wrap apt-tabela">
      <table>
        <thead><tr>{t.colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{t.linhas.map((l, i) => (
          <tr key={i}>{l.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : undefined}>{typeof v === 'number' ? fmtNum(v) : v}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

/**
 * Comparação Sistema × Planilha (velocidade) como grade: três colunas no computador; no celular a Planilha desce para
 * baixo do Sistema em cada linha (testes.css), e os códigos cabem em 390 px sem rolar nem cortar dígitos.
 */
export function TabelaComparacao({ t }: { t: TabelaDados }) {
  return (
    <div className="apt-comparacao" role="table" aria-label="Sistema e planilha">
      <div className="cmp-linha cmp-cab" role="row">
        {t.colunas.map((c, j) => <span key={c} role="columnheader" className={['cmp-n', 'cmp-s', 'cmp-p'][j]}>{c}</span>)}
      </div>
      {t.linhas.map(([n, a, b]) => (
        <div key={n} className="cmp-linha" role="row">
          <span role="rowheader" className="cmp-n">{n}</span>
          <span role="cell" className="cmp-s"><span className="rot" aria-hidden="true">S</span>{a}</span>
          <span role="cell" className="cmp-p"><span className="rot" aria-hidden="true">P</span>{b}</span>
        </div>
      ))}
    </div>
  );
}

/** Gráfico de barras horizontais em HTML/CSS, com o valor escrito em cada barra. */
export function GraficoBarrasView({ g }: { g: GraficoBarras }) {
  const max = Math.max(...g.barras.map((b) => b.valor), 1);
  return (
    <figure className="apt-grafico">
      <figcaption>{g.titulo}{g.unidade ? <span className="muted"> ({g.unidade})</span> : null}</figcaption>
      <ul>
        {g.barras.map((b) => (
          <li key={b.rotulo}>
            <span className="rot">{b.rotulo}</span>
            <span className="trilho"><span className="barra" style={{ width: `${(100 * b.valor) / max}%` }} /></span>
            <span className="val">{fmtNum(b.valor)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

interface Props {
  q: Questao;
  escolha: number | null;
  onEscolher: (i: number) => void;
  /** Mostra a certa (verde) e a escolhida errada (vermelho) e trava as opções. */
  revelar?: boolean;
  desativado?: boolean;
}

/**
 * Uma questão da Sala de Testes: enunciado, apoio visual (tabela, gráfico ou figura) e opções.
 * O SVG das matrizes é gerado por src/aptidao/matrizes.ts a partir de números e textos fixos (ver o cabeçalho
 * de lá), por isso pode entrar com dangerouslySetInnerHTML.
 */
export function QuestaoView({ q, escolha, onEscolher, revelar = false, desativado = false }: Props) {
  const classe = (i: number) => {
    const c = ['option', 'apt-opcao'];
    if (q.opcoesSvg) c.push('com-figura');
    if (revelar && i === q.resposta) c.push('certa');
    else if (revelar && i === escolha) c.push('errada');
    else if (!revelar && i === escolha) c.push('selected');
    return c.join(' ');
  };
  return (
    <div className="apt-questao">
      <p className="apt-enunciado">{q.enunciado}</p>
      {q.tabela && (ehComparacao(q.tabela) ? <TabelaComparacao t={q.tabela} /> : <TabelaSimples t={q.tabela} />)}
      {q.grafico && <GraficoBarrasView g={q.grafico} />}
      {q.figuraSvg && <div className="apt-figura" dangerouslySetInnerHTML={{ __html: q.figuraSvg }} />}
      <div className={q.opcoesSvg ? 'options apt-opcoes grade' : 'options apt-opcoes'} role="radiogroup" aria-label="Opções">
        {q.opcoes.map((o, i) => (
          <button key={i} type="button" role="radio" aria-checked={escolha === i} className={classe(i)}
            disabled={desativado || revelar} onClick={() => onEscolher(i)}>
            <span className="letra">{String.fromCharCode(65 + i)}</span>
            {q.opcoesSvg
              ? <span className="fig" dangerouslySetInnerHTML={{ __html: q.opcoesSvg[i] }} />
              : <span className="txt">{o}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

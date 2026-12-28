/**
 * Gráficos do Observatório em SVG próprio (sem biblioteca): cada um com <title>, <desc> e uma legenda visível com
 * os números, para leitor de tela e para quem prefere ler a tabela. Cores só por variáveis do tema (CSS).
 */
import type { Histograma } from '../../observatorio/simulacao';
import { descricaoDoHistograma } from '../../observatorio/experimentos';

const L = 320, A = 150, MARGEM = { esq: 8, dir: 8, topo: 14, base: 22 };

export interface Marca { x: number; rotulo: string }

interface PropsHistograma {
  id: string;
  titulo: string;
  /** Resumo com os números principais (vai na legenda visível e no começo da descrição). */
  resumo: string;
  h: Histograma;
  formatarX: (x: number) => string;
  destaque?: (faixa: number) => boolean;
  marcas?: Marca[];
}

/** Histograma: barras por faixa, eixo com o primeiro e o último limite, marcas verticais opcionais. */
export function GraficoHistograma({ id, titulo, resumo, h, formatarX, destaque, marcas = [] }: PropsHistograma) {
  const min = h.limites[0], max = h.limites[h.limites.length - 1];
  const largura = L - MARGEM.esq - MARGEM.dir, altura = A - MARGEM.topo - MARGEM.base;
  const maior = Math.max(1, ...h.contagens);
  const px = (x: number) => MARGEM.esq + ((x - min) / (max - min || 1)) * largura;
  const passo = largura / h.contagens.length;
  return (
    <figure className="obs-figura">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="obs-svg">
        <title id={`${id}-t`}>{titulo}</title>
        <desc id={`${id}-d`}>{`${resumo} Contagem por faixa: ${descricaoDoHistograma(h, formatarX)}`}</desc>
        {h.contagens.map((c, i) => {
          const alt = (c / maior) * altura;
          return (
            <rect key={i} x={MARGEM.esq + i * passo + 0.5} y={MARGEM.topo + altura - alt} width={Math.max(0.5, passo - 1)} height={alt}
              className={destaque?.(i) ? 'obs-barra obs-barra-destaque' : 'obs-barra'} />
          );
        })}
        <line x1={MARGEM.esq} x2={L - MARGEM.dir} y1={MARGEM.topo + altura} y2={MARGEM.topo + altura} className="obs-eixo" />
        <text x={MARGEM.esq} y={A - 6} className="obs-texto">{formatarX(min)}</text>
        <text x={L - MARGEM.dir} y={A - 6} className="obs-texto" textAnchor="end">{formatarX(max)}</text>
        {marcas.map((m, i) => {
          const x = Math.min(L - MARGEM.dir, Math.max(MARGEM.esq, px(m.x)));
          return (
            <g key={i}>
              <line x1={x} x2={x} y1={MARGEM.topo - 4} y2={MARGEM.topo + altura} className="obs-marca" />
              <text x={x} y={MARGEM.topo - 5} className="obs-texto" textAnchor={x > L * 0.7 ? 'end' : x < L * 0.3 ? 'start' : 'middle'}>{m.rotulo}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="muted">{resumo}</figcaption>
    </figure>
  );
}

export interface LinhaDePontos { rotulo: string; valores: number[]; faixa: [number, number]; resumo: string }

interface PropsPontos {
  id: string;
  titulo: string;
  linhas: LinhaDePontos[];
  min: number;
  max: number;
  verdadeiro: number;
  formatarX: (x: number) => string;
  /** Pontos desenhados por linha (a faixa usa todos os valores). */
  pontosPorLinha?: number;
}

/** Uma faixa de pontos por tamanho de amostra, com a faixa central de 95% e a linha do valor verdadeiro. */
export function GraficoPontos({ id, titulo, linhas, min, max, verdadeiro, formatarX, pontosPorLinha = 250 }: PropsPontos) {
  const esq = 54, dir = 10, topo = 16, alturaLinha = 40, base = 20;
  const altura = topo + linhas.length * alturaLinha + base;
  const px = (x: number) => esq + ((Math.min(max, Math.max(min, x)) - min) / (max - min)) * (L - esq - dir);
  return (
    <figure className="obs-figura">
      <svg viewBox={`0 0 ${L} ${altura}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="obs-svg">
        <title id={`${id}-t`}>{titulo}</title>
        <desc id={`${id}-d`}>{`Valor verdadeiro: ${formatarX(verdadeiro)}. ${linhas.map((l) => l.resumo).join(' ')}`}</desc>
        {linhas.map((l, k) => {
          const y0 = topo + k * alturaLinha;
          return (
            <g key={l.rotulo}>
              <rect x={px(l.faixa[0])} y={y0 + 4} width={Math.max(1, px(l.faixa[1]) - px(l.faixa[0]))} height={alturaLinha - 8} className="obs-faixa" />
              {l.valores.slice(0, pontosPorLinha).map((v, i) => (
                // Espalha os pontos na vertical por posição (determinístico), para os repetidos não se esconderem.
                <circle key={i} cx={px(v)} cy={y0 + 8 + ((i * 37) % (alturaLinha - 16))} r={1.6} className="obs-ponto" />
              ))}
              <text x={4} y={y0 + alturaLinha / 2 + 4} className="obs-texto">{l.rotulo}</text>
            </g>
          );
        })}
        <line x1={px(verdadeiro)} x2={px(verdadeiro)} y1={topo - 6} y2={altura - base} className="obs-marca" />
        <text x={px(verdadeiro)} y={topo - 7} className="obs-texto" textAnchor="middle">{`verdadeiro: ${formatarX(verdadeiro)}`}</text>
        <text x={esq} y={altura - 5} className="obs-texto">{formatarX(min)}</text>
        <text x={L - dir} y={altura - 5} className="obs-texto" textAnchor="end">{formatarX(max)}</text>
      </svg>
      <figcaption className="muted">{linhas.map((l) => l.resumo).join(' ')}</figcaption>
    </figure>
  );
}

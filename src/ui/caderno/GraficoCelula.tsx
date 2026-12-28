/**
 * Gráfico de uma célula SQL em SVG próprio: barras horizontais (categorias) ou linhas (datas, meses, números). Com
 * <title>, <desc> (cada ponto) e legenda visível; cores só por variáveis do tema (caderno.css).
 */
import { descricaoDoGrafico, numeroBr, type DadosGrafico } from '../../caderno/grafico';

const L = 480;
const ROTULO = 130;
const curto = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function Barras({ g }: { g: DadosGrafico }) {
  const linha = 22, topo = 6;
  const altura = topo * 2 + g.pontos.length * linha;
  const maior = Math.max(...g.pontos.map((p) => Math.abs(p.valor)), 1e-9);
  const largura = L - ROTULO - 90;
  return (
    <>
      {g.pontos.map((p, i) => {
        const y = topo + i * linha;
        const w = Math.max(1, (Math.abs(p.valor) / maior) * largura);
        return (
          <g key={i}>
            <text x={ROTULO - 6} y={y + 15} textAnchor="end" className="caderno-graf-texto">{curto(p.rotulo, 20)}</text>
            <rect x={ROTULO} y={y + 3} width={w} height={linha - 6} className={p.valor < 0 ? 'caderno-graf-barra caderno-graf-negativa' : 'caderno-graf-barra'} />
            <text x={ROTULO + w + 4} y={y + 15} className="caderno-graf-texto">{numeroBr(p.valor)}</text>
          </g>
        );
      })}
      <line x1={ROTULO} x2={ROTULO} y1={topo} y2={altura - topo} className="caderno-graf-eixo" />
    </>
  );
}

function Linhas({ g }: { g: DadosGrafico }) {
  const A = 200, esq = 64, dir = 12, topo = 12, base = 26;
  const vs = g.pontos.map((p) => p.valor);
  const min = Math.min(0, ...vs), max = Math.max(0, ...vs);
  const x = (i: number) => esq + (i / Math.max(1, g.pontos.length - 1)) * (L - esq - dir);
  const y = (v: number) => topo + (1 - (v - min) / (max - min || 1)) * (A - topo - base);
  const pts = g.pontos.map((p, i) => `${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(' ');
  const ult = g.pontos.length - 1;
  return (
    <>
      <line x1={esq} x2={L - dir} y1={y(0)} y2={y(0)} className="caderno-graf-eixo" />
      <line x1={esq} x2={esq} y1={topo} y2={A - base} className="caderno-graf-eixo" />
      <text x={esq - 4} y={y(max) + 4} textAnchor="end" className="caderno-graf-texto">{numeroBr(max)}</text>
      {min < 0 && <text x={esq - 4} y={y(min) + 4} textAnchor="end" className="caderno-graf-texto">{numeroBr(min)}</text>}
      <polyline points={pts} className="caderno-graf-linha" />
      {g.pontos.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.valor)} r={3} className="caderno-graf-ponto" />)}
      <text x={esq} y={A - 8} className="caderno-graf-texto">{curto(g.pontos[0].rotulo, 16)}</text>
      <text x={L - dir} y={A - 8} textAnchor="end" className="caderno-graf-texto">{curto(g.pontos[ult].rotulo, 16)}</text>
    </>
  );
}

export function GraficoCelula({ id, g }: { id: string; g: DadosGrafico }) {
  const altura = g.tipo === 'barras' ? 12 + g.pontos.length * 22 : 200;
  const titulo = `${g.rotuloY} por ${g.rotuloX}`;
  return (
    <figure className="caderno-grafico">
      <svg viewBox={`0 0 ${L} ${altura}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="caderno-graf-svg">
        <title id={`${id}-t`}>{titulo}</title>
        <desc id={`${id}-d`}>{descricaoDoGrafico(g)}</desc>
        {g.tipo === 'barras' ? <Barras g={g} /> : <Linhas g={g} />}
      </svg>
      <figcaption className="muted">{g.tipo === 'barras' ? 'Barras' : 'Linhas'}: {titulo} ({g.pontos.length} {g.pontos.length === 1 ? 'ponto' : 'pontos'})</figcaption>
    </figure>
  );
}

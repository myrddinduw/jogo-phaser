/**
 * Gráficos dos Painéis em SVG próprio (sem biblioteca): barras, linhas, pizza, dispersão, dois eixos, tabela e cartão.
 * Cada SVG tem role="img", <title> e <desc> com todos os números (descricaoDoPainel); cores só por variáveis do
 * tema, nas classes de paineis.css. O gráfico desenha a escolha como ela é, inclusive o eixo cortado e a pizza
 * de 12 fatias: o exemplo negativo precisa enganar o olho para a crítica fazer sentido.
 */
import type { ReactNode } from 'react';
import { fmtNum } from '../../aptidao/comum';
import {
  controlesQueCabem, corteDoEixo, descricaoDoPainel, dimensaoDe, fmtValor, medidaDe, ROTULO_GRAFICO, serieDe,
  type Escolha, type Medida, type Pedido, type SeriePares, type SerieValores, type Unidade,
} from '../../paineis/paineis';

const L = 360;
/** Itens desenhados no máximo em barras e cartões (o resto fica na descrição e na crítica de itens demais). */
const MAX_DESENHADOS = 40;

const corta = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

interface Base { id: string; titulo: string; desc: string }

function Svg({ id, titulo, desc, altura, children }: Base & { altura: number; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${L} ${altura}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="paineis-svg">
      <title id={`${id}-t`}>{titulo}</title>
      <desc id={`${id}-d`}>{desc}</desc>
      {children}
    </svg>
  );
}

function Barras({ base, s, u, zero, comN }: { base: Base; s: SerieValores; u: Unidade; zero: boolean; comN: boolean }) {
  const n = Math.min(s.rotulos.length, MAX_DESENHADOS);
  const esq = 112, dir = comN ? 124 : 76, topo = 8, passo = 26, alt = topo + n * passo + 24;
  const min = zero ? 0 : corteDoEixo(s.valores), max = Math.max(...s.valores, min + 1e-9);
  const largura = L - esq - dir;
  const px = (v: number) => Math.max(0, ((v - min) / (max - min)) * largura);
  return (
    <Svg {...base} altura={alt}>
      {s.rotulos.slice(0, n).map((r, i) => {
        const y = topo + i * passo;
        return (
          <g key={r}>
            <text x={esq - 6} y={y + 15} className="paineis-texto" textAnchor="end">{corta(r, 18)}</text>
            <rect x={esq} y={y + 3} width={px(s.valores[i])} height={passo - 8} className="paineis-barra" />
            <text x={esq + px(s.valores[i]) + 4} y={y + 15} className="paineis-texto">
              {fmtValor(u, s.valores[i])}{comN ? ` · n ${fmtNum(s.contagens[i], 0)}` : ''}
            </text>
          </g>
        );
      })}
      <line x1={esq} x2={esq} y1={topo} y2={topo + n * passo} className="paineis-eixo" />
      <text x={esq} y={alt - 6} className="paineis-texto paineis-eixo-rotulo" textAnchor="middle">{fmtValor(u, min)}</text>
      {s.rotulos.length > n && <text x={4} y={alt - 6} className="paineis-texto">{`+ ${fmtNum(s.rotulos.length - n, 0)} não desenhados`}</text>}
    </Svg>
  );
}

function Linhas({ base, s, u, zero, comN }: { base: Base; s: SerieValores; u: Unidade; zero: boolean; comN: boolean }) {
  const esq = 56, dir = 12, topo = 14, alto = 150, comRotulos = s.rotulos.length <= 15;
  const alt = topo + alto + (comRotulos ? 56 : 20);
  const min = zero ? 0 : corteDoEixo(s.valores), max = Math.max(...s.valores, min + 1e-9);
  const k = s.valores.length;
  const px = (i: number) => esq + (k === 1 ? (L - esq - dir) / 2 : (i / (k - 1)) * (L - esq - dir));
  const py = (v: number) => topo + alto - ((v - min) / (max - min)) * alto;
  const pontos = s.valores.map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
  return (
    <Svg {...base} altura={alt}>
      <line x1={esq} x2={esq} y1={topo} y2={topo + alto} className="paineis-eixo" />
      <line x1={esq} x2={L - dir} y1={topo + alto} y2={topo + alto} className="paineis-eixo" />
      <text x={esq - 4} y={topo + 4} className="paineis-texto" textAnchor="end">{fmtValor(u, max)}</text>
      <text x={esq - 4} y={topo + alto} className="paineis-texto" textAnchor="end">{fmtValor(u, min)}</text>
      <polyline points={pontos} className="paineis-linha" />
      {k <= 40 && s.valores.map((v, i) => <circle key={i} cx={px(i)} cy={py(v)} r={3} className="paineis-ponto" />)}
      {comRotulos && s.rotulos.map((r, i) => (
        <text key={r} x={px(i)} y={topo + alto + 12} className="paineis-texto" textAnchor="end" transform={`rotate(-40 ${px(i)} ${topo + alto + 12})`}>
          {corta(r, 14)}{comN ? ` (${fmtNum(s.contagens[i], 0)})` : ''}
        </text>
      ))}
    </Svg>
  );
}

const FATIAS = 6; // classes paineis-fatia-0 … 5, repetidas em pizza com mais fatias
function Pizza({ base, s, u }: { base: Base; s: SerieValores; u: Unidade }) {
  const total = s.valores.reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const cx = L / 2, cy = 100, r = 88;
  let ang = -Math.PI / 2;
  const fatias = s.valores.map((v, i) => {
    const a0 = ang, a1 = ang + (Math.max(0, v) / total) * 2 * Math.PI;
    ang = a1;
    if (s.valores.length === 1) return <circle key={i} cx={cx} cy={cy} r={r} className="paineis-fatia-0" />;
    const p = (a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
    return <path key={i} d={`M ${cx} ${cy} L ${p(a0)} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)} Z`} className={`paineis-fatia paineis-fatia-${i % FATIAS}`} />;
  });
  return (
    <figure className="paineis-pizza">
      <Svg {...base} altura={200}>{fatias}</Svg>
      <ul className="paineis-legenda">
        {s.rotulos.map((rot, i) => (
          <li key={rot}><span className={`paineis-amostra paineis-fatia-${i % FATIAS}`} aria-hidden="true" />{rot}: {fmtValor(u, s.valores[i])} ({fmtNum((Math.max(0, s.valores[i]) / total) * 100, 1, true)}% do círculo)</li>
        ))}
      </ul>
    </figure>
  );
}

function Dispersao({ base, s, m }: { base: Base; s: SeriePares | SerieValores; m: Medida }) {
  const esq = 60, dir = 14, topo = 12, alto = 180, alt = topo + alto + 40;
  const xs = s.tipo === 'pares' ? s.xs : s.valores.map((_, i) => i + 1);
  const ys = s.tipo === 'pares' ? s.ys : s.valores;
  const ux = s.tipo === 'pares' ? m.eixos?.unidadeX ?? m.unidade : 'qtd', uy = s.tipo === 'pares' ? m.eixos?.unidadeY ?? m.unidade : m.unidade;
  const maxX = Math.max(...xs, 1e-9), maxY = Math.max(...ys, 1e-9);
  const px = (x: number) => esq + (x / maxX) * (L - esq - dir), py = (y: number) => topo + alto - (y / maxY) * alto;
  return (
    <Svg {...base} altura={alt}>
      <line x1={esq} x2={esq} y1={topo} y2={topo + alto} className="paineis-eixo" />
      <line x1={esq} x2={L - dir} y1={topo + alto} y2={topo + alto} className="paineis-eixo" />
      {xs.map((x, i) => <circle key={i} cx={px(x)} cy={py(ys[i])} r={xs.length > 40 ? 2.5 : 4} className="paineis-ponto" />)}
      <text x={esq - 4} y={topo + 4} className="paineis-texto" textAnchor="end">{fmtValor(uy, maxY)}</text>
      <text x={esq - 4} y={topo + alto} className="paineis-texto" textAnchor="end">{fmtValor(uy, 0)}</text>
      <text x={esq} y={topo + alto + 14} className="paineis-texto">{fmtValor(ux, 0)}</text>
      <text x={L - dir} y={topo + alto + 14} className="paineis-texto" textAnchor="end">{fmtValor(ux, maxX)}</text>
      <text x={(esq + L - dir) / 2} y={alt - 4} className="paineis-texto" textAnchor="middle">{s.tipo === 'pares' ? `x: ${m.eixos?.x} · y: ${m.eixos?.y}` : `x: posição · y: ${m.rotulo}`}</text>
    </Svg>
  );
}

function DoisEixos({ base, s, m, zero }: { base: Base; s: SeriePares; m: Medida; zero: boolean }) {
  const esq = 56, dir = 40, topo = 14, alto = 160, alt = topo + alto + 64;
  const ux = m.eixos?.unidadeX ?? m.unidade, uy = m.eixos?.unidadeY ?? m.unidade;
  const minX = zero ? 0 : corteDoEixo(s.xs), maxX = Math.max(...s.xs, minX + 1e-9);
  const minY = zero ? 0 : corteDoEixo(s.ys), maxY = Math.max(...s.ys, minY + 1e-9);
  const k = s.xs.length, passo = (L - esq - dir) / k;
  const cx = (i: number) => esq + passo * (i + 0.5);
  const hX = (v: number) => ((v - minX) / (maxX - minX)) * alto, pyY = (v: number) => topo + alto - ((v - minY) / (maxY - minY)) * alto;
  return (
    <Svg {...base} altura={alt}>
      {s.xs.map((x, i) => <rect key={i} x={cx(i) - passo * 0.35} y={topo + alto - hX(x)} width={passo * 0.7} height={hX(x)} className="paineis-barra" />)}
      <polyline points={s.ys.map((y, i) => `${cx(i).toFixed(1)},${pyY(y).toFixed(1)}`).join(' ')} className="paineis-linha paineis-linha-2" />
      {s.ys.map((y, i) => <circle key={i} cx={cx(i)} cy={pyY(y)} r={3.5} className="paineis-ponto-2" />)}
      <line x1={esq} x2={esq} y1={topo} y2={topo + alto} className="paineis-eixo" />
      <line x1={L - dir} x2={L - dir} y1={topo} y2={topo + alto} className="paineis-eixo" />
      <line x1={esq} x2={L - dir} y1={topo + alto} y2={topo + alto} className="paineis-eixo" />
      <text x={esq - 4} y={topo + 4} className="paineis-texto" textAnchor="end">{fmtValor(ux, maxX)}</text>
      <text x={esq - 4} y={topo + alto} className="paineis-texto" textAnchor="end">{fmtValor(ux, minX)}</text>
      <text x={L - dir + 4} y={topo + 4} className="paineis-texto">{fmtValor(uy, maxY)}</text>
      <text x={L - dir + 4} y={topo + alto} className="paineis-texto">{fmtValor(uy, minY)}</text>
      {s.rotulos.map((r, i) => (
        <text key={r} x={cx(i)} y={topo + alto + 12} className="paineis-texto" textAnchor="end" transform={`rotate(-40 ${cx(i)} ${topo + alto + 12})`}>{corta(r, 14)}</text>
      ))}
    </Svg>
  );
}

function Tabela({ titulo, s, m, rotuloDim, comN }: { titulo: string; s: SerieValores | SeriePares; m: Medida; rotuloDim: string; comN: boolean }) {
  return (
    <div className="table-wrap paineis-tabela">
      <table>
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">{rotuloDim}</th>
            {s.tipo === 'pares' ? <><th scope="col">{m.eixos?.x}</th><th scope="col">{m.eixos?.y}</th></> : <th scope="col">{m.rotulo}</th>}
            {comN && <th scope="col">n</th>}
          </tr>
        </thead>
        <tbody>
          {s.rotulos.map((r, i) => (
            <tr key={r}>
              <th scope="row">{r}</th>
              {s.tipo === 'pares'
                ? <><td>{fmtValor(m.eixos?.unidadeX ?? m.unidade, s.xs[i])}</td><td>{fmtValor(m.eixos?.unidadeY ?? m.unidade, s.ys[i])}</td></>
                : <td>{fmtValor(m.unidade, s.valores[i])}</td>}
              {comN && s.tipo === 'valores' && <td>{fmtNum(s.contagens[i], 0)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cartoes({ s, m, comN }: { s: SerieValores; m: Medida; comN: boolean }) {
  const n = Math.min(s.rotulos.length, MAX_DESENHADOS);
  return (
    <div className="paineis-cartoes">
      {s.rotulos.slice(0, n).map((r, i) => (
        <div key={r} className="paineis-cartao">
          <span className="paineis-cartao-numero">{fmtValor(m.unidade, s.valores[i])}</span>
          <span className="muted">{s.rotulos.length === 1 ? m.rotulo : r}{comN ? ` · em ${fmtNum(s.contagens[i], 0)}` : ''}</span>
        </div>
      ))}
      {s.rotulos.length > n && <p className="muted">+ {fmtNum(s.rotulos.length - n, 0)} cartões não desenhados</p>}
    </div>
  );
}

/** O painel montado pela escolha. `id` precisa ser único na página (vira o id do título e da descrição do SVG). */
export function GraficoPainel({ pedido, escolha, id }: { pedido: Pedido; escolha: Escolha; id: string }) {
  const m = medidaDe(pedido, escolha.medida), d = dimensaoDe(pedido, escolha.dimensao), s = serieDe(pedido, escolha);
  const cabe = controlesQueCabem(pedido, escolha);
  const comN = cabe.contagem && escolha.mostrarContagem;
  const zero = !cabe.eixoZero || escolha.eixoZero;
  const titulo = `${pedido.titulo}: ${ROTULO_GRAFICO[escolha.grafico]}`;
  const base: Base = { id, titulo, desc: descricaoDoPainel(pedido, escolha) };
  const g = escolha.grafico;
  let corpo: ReactNode;
  if (g === 'tabela') corpo = <Tabela titulo={titulo} s={s} m={m} rotuloDim={d.rotulo} comN={comN} />;
  else if (g === 'dispersao') corpo = <Dispersao base={base} s={s} m={m} />;
  else if (s.tipo === 'pares') {
    corpo = g === 'dois-eixos' ? <DoisEixos base={base} s={s} m={m} zero={zero} />
      : <p className="paineis-sem-grafico">{ROTULO_GRAFICO[g]} mostra uma medida só e esta escolha tem duas: {m.eixos?.x} e {m.eixos?.y}.</p>;
  } else if (g === 'cartao') corpo = <Cartoes s={s} m={m} comN={comN} />;
  else if (g === 'pizza') corpo = <Pizza base={base} s={s} u={m.unidade} />;
  else if (g === 'linhas') corpo = <Linhas base={base} s={s} u={m.unidade} zero={zero} comN={comN} />;
  else corpo = <Barras base={base} s={s} u={m.unidade} zero={zero} comN={comN} />;
  const legenda = g === 'dois-eixos' && s.tipo === 'pares' ? `Colunas: ${m.eixos?.x} (eixo da esquerda). Linha: ${m.eixos?.y} (eixo da direita).` : null;
  return (
    <figure className="paineis-figura" data-grafico={g}>
      {corpo}
      <figcaption className="muted">{titulo}{legenda ? `. ${legenda}` : ''}{cabe.eixoZero && !escolha.eixoZero ? ' O eixo não começa no zero.' : ''}</figcaption>
    </figure>
  );
}

/**
 * Gráficos da Central de Modelos em SVG próprio (sem biblioteca): ROC, curvas do KS, perda por limiar e PSI por faixa.
 * Cada um é role="img" com título e descrição com os números; as cores vêm das variáveis do tema (--accent, --bad,
 * --ok, --muted) e as séries também se distinguem pelo traço (contínuo × tracejado), não só pela cor.
 */
import { useId } from 'react';
import { fmtNum } from '../../aptidao/comum';
import type { PontoKs, PontoRoc } from '../../modelos/metricas';
import { fmtPct, fmtReais } from '../../modelos/central';

const L = 320, A = 230; // tamanho do desenho (viewBox)
const M = { esq: 56, dir: 12, cima: 12, baixo: 38 };
const LARG = L - M.esq - M.dir, ALT = A - M.cima - M.baixo;
const px = (x: number) => M.esq + x * LARG;
const py = (y: number) => M.cima + (1 - y) * ALT;
const caminho = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)},${py(y).toFixed(1)}`).join('');

function Moldura({ titulo, descricao, children, eixoX, eixoY, marcasX, marcasY }: {
  titulo: string; descricao: string; children: React.ReactNode; eixoX: string; eixoY: string;
  marcasX: { v: number; t: string }[]; marcasY: { v: number; t: string }[];
}) {
  const id = useId();
  return (
    <svg className="modelos-grafico" viewBox={`0 0 ${L} ${A}`} role="img" aria-labelledby={`${id}-t ${id}-d`}>
      <title id={`${id}-t`}>{titulo}</title>
      <desc id={`${id}-d`}>{descricao}</desc>
      <g className="modelos-eixo">
        <line x1={px(0)} y1={py(0)} x2={px(1)} y2={py(0)} />
        <line x1={px(0)} y1={py(0)} x2={px(0)} y2={py(1)} />
        {marcasX.map((m) => <g key={`x${m.v}`}><line x1={px(m.v)} y1={py(0)} x2={px(m.v)} y2={py(0) + 4} /><text x={px(m.v)} y={py(0) + 15} textAnchor="middle">{m.t}</text></g>)}
        {marcasY.map((m) => <g key={`y${m.v}`}><line x1={px(0) - 4} y1={py(m.v)} x2={px(0)} y2={py(m.v)} /><text x={px(0) - 6} y={py(m.v) + 4} textAnchor="end">{m.t}</text></g>)}
        <text x={px(0.5)} y={A - 4} textAnchor="middle">{eixoX}</text>
        <text x={11} y={py(0.5)} textAnchor="middle" transform={`rotate(-90 11 ${py(0.5)})`}>{eixoY}</text>
      </g>
      {children}
    </svg>
  );
}

const MARCAS_01 = [0, 0.5, 1].map((v) => ({ v, t: fmtNum(v, 1) }));
const MARCAS_SCORE = [0, 250, 500, 750, 1000].map((v) => ({ v: v / 1000, t: String(v) }));

export function GraficoRoc({ pontos, auc }: { pontos: PontoRoc[]; auc: number }) {
  const area = `${caminho(pontos.map((p) => [p.fpr, p.tpr]))}L${px(1)},${py(0)}L${px(0)},${py(0)}Z`;
  return (
    <Moldura titulo="Curva ROC" eixoX="Bons recusados (FPR)" eixoY="Maus recusados (TPR)" marcasX={MARCAS_01} marcasY={MARCAS_01}
      descricao={`Curva ROC do score sintético: em cada limiar, a fração de maus recusados contra a de bons recusados. A área sob a curva (AUC) é ${fmtNum(auc, 3, true)}; a diagonal tracejada é um sorteio, com AUC 0,5.`}>
      <path className="modelos-area" d={area} />
      <path className="modelos-diagonal" d={caminho([[0, 0], [1, 1]])} />
      <path className="modelos-linha-maus" d={caminho(pontos.map((p) => [p.fpr, p.tpr]))} />
      <text className="modelos-rotulo" x={px(0.55)} y={py(0.3)}>AUC = {fmtNum(auc, 3, true)}</text>
    </Moldura>
  );
}

export function GraficoKs({ pontos, ks, noKs }: { pontos: PontoKs[]; ks: { ks: number; score: number }; noKs: PontoKs }) {
  const x = ks.score / 1000;
  return (
    <Moldura titulo="Curvas do KS" eixoX="Score" eixoY="Fração acumulada" marcasX={MARCAS_SCORE} marcasY={MARCAS_01}
      descricao={`Distribuições acumuladas do score: a linha contínua é a dos maus e a tracejada, a dos bons. A maior distância entre elas, o KS, é ${fmtNum(ks.ks, 2, true)}, no score ${ks.score}: ${fmtPct(noKs.maus)} dos maus e ${fmtPct(noKs.bons)} dos bons têm score até ali.`}>
      <path className="modelos-linha-maus" d={caminho(pontos.map((p) => [p.score / 1000, p.maus]))} />
      <path className="modelos-linha-bons" d={caminho(pontos.map((p) => [p.score / 1000, p.bons]))} />
      <path className="modelos-marca" d={caminho([[x, noKs.bons], [x, noKs.maus]])} />
      <text className="modelos-rotulo" x={px(x) - 6} y={py((noKs.maus + noKs.bons) / 2)} textAnchor="end">KS = {fmtNum(ks.ks, 2, true)}</text>
      <text className="modelos-legenda" x={px(0.62)} y={py(0.16)}>— maus</text>
      <text className="modelos-legenda" x={px(0.62)} y={py(0.06)}>- - bons</text>
    </Moldura>
  );
}

export function GraficoPerda({ perdas, otimo, escolhido }: { perdas: number[]; otimo: { limiar: number; perda: number }; escolhido: number }) {
  const max = Math.max(...perdas);
  const pts: [number, number][] = [];
  for (let l = 0; l <= 1000; l += 5) pts.push([l / 1000, perdas[l] / max]);
  const marcasY = [0, 0.5, 1].map((v) => ({ v, t: fmtNum((v * max) / 1e6, 1) }));
  return (
    <Moldura titulo="Perda por limiar" eixoX="Limiar" eixoY="Perda (R$ milhões)" marcasX={MARCAS_SCORE} marcasY={marcasY}
      descricao={`Perda total (valores fictícios) em cada limiar. A menor é ${fmtReais(otimo.perda)}, no limiar ${otimo.limiar}; o limiar escolhido, ${escolhido}, dá ${fmtReais(perdas[escolhido])}.`}>
      <path className="modelos-linha-maus" d={caminho(pts)} />
      <path className="modelos-marca" d={caminho([[otimo.limiar / 1000, 0], [otimo.limiar / 1000, 1]])} />
      <circle className="modelos-ponto" cx={px(escolhido / 1000)} cy={py(perdas[escolhido] / max)} r={5} />
      <text className="modelos-rotulo" x={px(otimo.limiar / 1000) + 5} y={py(0.95)}>ótimo: {otimo.limiar}</text>
    </Moldura>
  );
}

export function GraficoPsi({ desenv, nova }: { desenv: number[]; nova: number[] }) {
  const n = desenv.length;
  const max = Math.max(...desenv, ...nova) * 1.1;
  const w = 1 / n;
  return (
    <Moldura titulo="Distribuição por faixa" eixoX="Faixa do score (1 = pior)" eixoY="Fração dos clientes"
      marcasX={desenv.map((_, i) => ({ v: (i + 0.5) * w, t: String(i + 1) }))} marcasY={[0, 1].map((v) => ({ v, t: fmtPct(v * max) }))}
      descricao={`Fração dos clientes em cada uma das ${n} faixas de score: barra cheia = safra de desenvolvimento (10% em cada faixa), barra listrada = safra nova. ${nova.map((x, i) => `Faixa ${i + 1}: ${fmtPct(x)}`).join('; ')}.`}>
      <defs>
        <pattern id="modelos-listras" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="4" className="modelos-listra-fundo" /><line x1="0" y1="0" x2="0" y2="4" className="modelos-listra" />
        </pattern>
      </defs>
      {desenv.map((d, i) => {
        const x0 = px(i * w), bw = (LARG * w) / 2 - 1;
        return (
          <g key={i}>
            <rect className="modelos-barra-desenv" x={x0 + 1} y={py(d / max)} width={bw} height={py(0) - py(d / max)} />
            <rect className="modelos-barra-nova" x={x0 + 1 + bw} y={py(nova[i] / max)} width={bw} height={py(0) - py(nova[i] / max)} fill="url(#modelos-listras)" />
          </g>
        );
      })}
    </Moldura>
  );
}

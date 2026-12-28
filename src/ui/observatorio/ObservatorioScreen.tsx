/**
 * Observatório (#/observatorio e a janela do AuroraOS): estatística por simulação, antes da fórmula. Cada experimento
 * segue a ordem prever → simular → explicar. Só JavaScript (src/observatorio/): sem DuckDB, sem .wasm, roda no
 * celular. Nada vai para o progresso: é um laboratório para mexer à vontade.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { fmtNum } from '../../aptidao/comum';
import { PARES_AB } from '../../observatorio/dadosAB';
import {
  AMOSTRA_FALSOS, EMBARALHAMENTOS, TAMANHOS_LIMITE_CENTRAL, TAXA_BASE, experimento, fmtP, pct, rodarFalsos, rodarGrandesNumeros,
  rodarLimiteCentral, rodarTesteAB, textosDoExperimento, type IdExperimento,
} from '../../observatorio/experimentos';
import { GraficoHistograma, GraficoPontos } from './graficos';
import './observatorio.css';

export const TEXTO_DO_OBSERVATORIO = 'Estatística por simulação, antes da fórmula: você prevê o resultado, simula milhares de vezes e só depois vê a conta. Quatro experimentos, do falso positivo ao teste A/B nas ofertas do Banco Aurora.';

const num = (x: number, casas = 2) => fmtNum(x, casas, true);

/** Bloco comum: título, pergunta, opções da previsão, botão Simular e, depois, o resultado e a explicação. */
function Experimento({ id, previsao, setPrevisao, rodada, simular, controles, antes, resultado, textos }: {
  id: IdExperimento; previsao: string | null; setPrevisao: (p: string) => void; rodada: number; simular: () => void;
  controles?: ReactNode; antes?: ReactNode; resultado: ReactNode; textos: string[] | null;
}) {
  const e = experimento(id);
  const simulado = rodada > 0;
  return (
    <section className="district obs-exp" id={`obs-${id}`} aria-labelledby={`obs-${id}-h`}>
      <h3 id={`obs-${id}-h`}>{e.numero}. {e.titulo}</h3>
      <p className="muted">{e.resumo}</p>
      {antes}
      <p className="question">{e.pergunta}</p>
      <fieldset className="obs-previsao" disabled={simulado}>
        <legend>{simulado ? 'Sua previsão' : 'Antes de simular, escolha sua previsão'}</legend>
        {e.opcoes.map((o) => (
          <button key={o.id} type="button" className={previsao === o.id ? 'option selected' : 'option'} aria-pressed={previsao === o.id} onClick={() => setPrevisao(o.id)}>
            {o.texto}
          </button>
        ))}
      </fieldset>
      {controles}
      <div className="actions">
        <button type="button" className="primary" disabled={!previsao} onClick={simular}>{simulado ? 'Simular de novo' : 'Simular'}</button>
        {simulado && <span className="muted obs-rodada">Rodada {rodada}</span>}
        {!previsao && <span className="muted">Escolha uma previsão para liberar a simulação.</span>}
      </div>
      {simulado && (
        <div className="obs-resultado" aria-live="polite">
          {resultado}
          <div className="verdict obs-explicacao">{textos?.map((t, i) => <p key={i}>{t}</p>)}</div>
        </div>
      )}
    </section>
  );
}

function FalsosPositivos() {
  const [previsao, setPrevisao] = useState<string | null>(null);
  const [rodada, setRodada] = useState(0);
  const [n, setN] = useState<number>(AMOSTRA_FALSOS.inicial);
  const r = useMemo(() => (rodada > 0 ? rodarFalsos(rodada, n) : null), [rodada, n]);
  const textos = r && previsao ? textosDoExperimento('falsos-positivos', r, previsao) : null;
  return (
    <Experimento id="falsos-positivos" previsao={previsao} setPrevisao={setPrevisao} rodada={rodada} simular={() => setRodada((x) => x + 1)} textos={textos}
      controles={(
        <div className="obs-controle">
          <label htmlFor="obs-n-falsos">Clientes em cada grupo: <strong>{fmtNum(n, 0)}</strong></label>
          <input id="obs-n-falsos" type="range" min={AMOSTRA_FALSOS.min} max={AMOSTRA_FALSOS.max} step={AMOSTRA_FALSOS.passo} value={n}
            onChange={(ev) => setN(Number(ev.target.value))} />
        </div>
      )}
      resultado={r && (
        <>
          <p className="obs-destaque"><strong>{fmtNum(r.positivos, 0)}</strong> de {fmtNum(r.total, 0)} testes sem efeito deram p &lt; 0,05 ({pct(r.fracao)}).</p>
          <GraficoHistograma id="obs-h-falsos" titulo="P-valores de 1.000 testes A/B sem efeito"
            resumo={`${fmtNum(r.positivos, 0)} de ${fmtNum(r.total, 0)} p-valores abaixo de 0,05 (a primeira barra, em destaque), com ${fmtNum(r.n, 0)} clientes por grupo e taxa de ${pct(TAXA_BASE, 0)} nos dois.`}
            h={r.histograma} formatarX={(x) => num(x, 2)} destaque={(i) => i === 0} marcas={[{ x: 0.05, rotulo: '0,05' }]} />
        </>
      )} />
  );
}

function GrandesNumeros() {
  const [previsao, setPrevisao] = useState<string | null>(null);
  const [rodada, setRodada] = useState(0);
  const r = useMemo(() => (rodada > 0 ? rodarGrandesNumeros(rodada) : null), [rodada]);
  const textos = r && previsao ? textosDoExperimento('grandes-numeros', r, previsao) : null;
  return (
    <Experimento id="grandes-numeros" previsao={previsao} setPrevisao={setPrevisao} rodada={rodada} simular={() => setRodada((x) => x + 1)} textos={textos}
      resultado={r && (
        <GraficoPontos id="obs-p-grandes" titulo="Taxa de aceite estimada com 20, 200 e 2.000 clientes"
          min={0} max={0.3} verdadeiro={TAXA_BASE} formatarX={(x) => pct(x, 0)}
          linhas={r.amostras.map((a) => ({
            rotulo: `n = ${fmtNum(a.n, 0)}`, valores: a.estimativas, faixa: a.faixa,
            resumo: `Com ${fmtNum(a.n, 0)} clientes, 95% das estimativas entre ${pct(a.faixa[0])} e ${pct(a.faixa[1])}.`,
          }))} />
      )} />
  );
}

function LimiteCentral() {
  const [previsao, setPrevisao] = useState<string | null>(null);
  const [rodada, setRodada] = useState(0);
  const [n, setN] = useState<number>(30);
  const r = useMemo(() => (rodada > 0 ? rodarLimiteCentral(rodada, n) : null), [rodada, n]);
  const textos = r && previsao ? textosDoExperimento('limite-central', r, previsao) : null;
  const reais = (x: number) => `R$ ${fmtNum(x, 0)}`;
  return (
    <Experimento id="limite-central" previsao={previsao} setPrevisao={setPrevisao} rodada={rodada} simular={() => setRodada((x) => x + 1)} textos={textos}
      controles={(
        <div className="obs-controle" role="group" aria-label="Compras por amostra">
          <span>Compras por amostra:</span>
          {TAMANHOS_LIMITE_CENTRAL.map((k) => (
            <button key={k} type="button" className={n === k ? 'option selected' : 'option'} aria-pressed={n === k} onClick={() => setN(k)}>{k}</button>
          ))}
        </div>
      )}
      resultado={r && (
        <div className="obs-par-graficos">
          <GraficoHistograma id="obs-h-pop" titulo="Valores de 20.000 compras simuladas"
            resumo={`Compras: média de R$ ${num(r.mediaPopulacao)}, assimetria de ${num(r.assimetriaPopulacao)} (cauda à direita; o 1% mais caro entra na última barra).`}
            h={r.histPopulacao} formatarX={reais} marcas={[{ x: r.mediaPopulacao, rotulo: 'média' }]} />
          <GraficoHistograma id="obs-h-medias" titulo={`Médias de 2.000 amostras de ${n} compras`}
            resumo={`Médias de ${n} compra${n > 1 ? 's' : ''}: assimetria de ${num(r.assimetriaMedias)}.`}
            h={r.histMedias} formatarX={reais} marcas={[{ x: r.mediaPopulacao, rotulo: 'média' }]} />
        </div>
      )} />
  );
}

function TesteAB() {
  const [idPar, setIdPar] = useState(PARES_AB[0].id);
  const [previsao, setPrevisao] = useState<string | null>(null);
  const [rodada, setRodada] = useState(0);
  const r = useMemo(() => (rodada > 0 ? rodarTesteAB(rodada, idPar) : null), [rodada, idPar]);
  const textos = r && previsao ? textosDoExperimento('teste-ab', r, previsao) : null;
  const par = PARES_AB.find((p) => p.id === idPar)!;
  const trocar = (id: string) => { setIdPar(id); setPrevisao(null); setRodada(0); };
  const pts = (x: number) => `${fmtNum(x * 100, 1)} p.p.`;
  return (
    <Experimento id="teste-ab" previsao={previsao} setPrevisao={setPrevisao} rodada={rodada} simular={() => setRodada((x) => x + 1)} textos={textos}
      antes={(
        <>
          <div className="obs-controle" role="group" aria-label="Campanhas comparadas">
            {PARES_AB.map((p) => (
              <button key={p.id} type="button" className={p.id === idPar ? 'option selected' : 'option'} aria-pressed={p.id === idPar} onClick={() => trocar(p.id)}>{p.rotulo}</button>
            ))}
          </div>
          <ul className="obs-campanhas">
            {[par.a, par.b].map((l) => (
              <li key={l.campanha}><strong>{l.nome}</strong>: {fmtNum(l.aceitas, 0)} aceites em {fmtNum(l.ofertas, 0)} clientes ({pct(l.aceitas / l.ofertas)})</li>
            ))}
          </ul>
        </>
      )}
      resultado={r && (
        <>
          <p className="obs-destaque">p-valor da permutação: <strong>{fmtP(r.permutacao.pValor)}</strong> · teste z: <strong>{fmtP(r.z.pValor)}</strong></p>
          <GraficoHistograma id="obs-h-ab" titulo={`Diferenças de taxa em ${fmtNum(EMBARALHAMENTOS, 0)} embaralhamentos`}
            resumo={`Diferença real: ${fmtNum(r.z.diferenca * 100, 1)} pontos percentuais. ${fmtNum(r.permutacao.extremos, 0)} de ${fmtNum(EMBARALHAMENTOS, 0)} embaralhamentos deram diferença tão grande ou maior, nos dois sentidos (barras em destaque).`}
            h={r.histograma} formatarX={pts}
            destaque={(i) => Math.min(Math.abs(r.histograma.limites[i]), Math.abs(r.histograma.limites[i + 1])) >= Math.abs(r.z.diferenca) - 1e-12}
            marcas={[{ x: r.z.diferenca, rotulo: 'real' }, { x: -r.z.diferenca, rotulo: 'espelho' }]} />
        </>
      )} />
  );
}

export default function ObservatorioScreen({ light }: { light: boolean }) {
  return (
    <div className="obs">
      <section className="district">
        <h2>🔭 Observatório</h2>
        <p className="muted">{TEXTO_DO_OBSERVATORIO}</p>
        {light && <p className="muted">Versão leve: os quatro experimentos rodam aqui mesmo, sem baixar o banco.</p>}
      </section>
      <FalsosPositivos />
      <GrandesNumeros />
      <LimiteCentral />
      <TesteAB />
      <p className="muted obs-fontes">
        Fontes conferidas: NIST/SEMATECH e-Handbook of Statistical Methods (seção 7.3.3, comparação de duas proporções;
        seção 1.3.6.7.1, tabela da normal) e OpenIntro Statistics, 4ª edição, livre (seção 2.3, randomização; seção 5.1,
        variabilidade da proporção e teorema central do limite). Dados 100% sintéticos.
      </p>
      <p><a href="#/">Voltar ao início</a></p>
    </div>
  );
}

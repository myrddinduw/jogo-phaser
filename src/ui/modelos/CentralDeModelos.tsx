/**
 * Central de Modelos de crédito (`#/modelos` no site e no celular; janela `modelos` no AuroraOS): 5 etapas guiadas,
 * cada uma com previsão → ação → explicação, sobre um score sintético. JS puro, sem DuckDB nem `.wasm`.
 */
import { useMemo, useState } from 'react';
import { fmtNum } from '../../aptidao/comum';
import {
  armazenamento, AVISO_SINTETICO, comparacaoDoLimiar, dadosDaCentral, ETAPAS_DA_CENTRAL, fmtPct, fmtReais, fmtTaxa,
  lerEtapasFeitas, marcarEtapaFeita, NOME_DA_CENTRAL, resumoDoLimiar, TEXTO_DA_CENTRAL,
  type DadosDaCentral, type EtapaDaCentral, type Escolha, type IdEtapa,
} from '../../modelos/central';
import type { Matriz } from '../../modelos/metricas';
import { GraficoKs, GraficoPerda, GraficoPsi, GraficoRoc } from './GraficosModelos';
import './modelos.css';

const n = (x: number) => fmtNum(x, 0);

/** Opções de escolha única (previsão e escolhas das etapas), tocáveis e com setas pelo leitor de tela. */
function Opcoes({ escolha, valor, onEscolher, nome, travado }: { escolha: Escolha; valor: number | null; onEscolher: (i: number) => void; nome: string; travado?: boolean }) {
  return (
    <div className="options modelos-opcoes" role="radiogroup" aria-label={nome}>
      {escolha.opcoes.map((o, i) => (
        <button key={o} type="button" role="radio" aria-checked={valor === i} disabled={travado}
          className={`option modelos-opcao${valor === i ? ' selected' : ''}`} onClick={() => onEscolher(i)}>{o}</button>
      ))}
    </div>
  );
}

/** Limiar por controle deslizante, com botões de ajuste fino para o toque. */
function ControleDeLimiar({ valor, onMudar }: { valor: number; onMudar: (v: number) => void }) {
  const ajustar = (d: number) => onMudar(Math.max(0, Math.min(1000, valor + d)));
  return (
    <div className="modelos-limiar">
      <label htmlFor="modelos-limiar">Limiar: <b>{valor}</b> <span className="muted">(recusa score abaixo de {valor})</span></label>
      <input id="modelos-limiar" type="range" min={0} max={1000} step={1} value={valor}
        aria-valuetext={`limiar ${valor}`} onChange={(e) => onMudar(Number(e.target.value))} />
      <div className="modelos-ajustes">
        {[-10, -1, 1, 10].map((d) => (
          <button key={d} type="button" onClick={() => ajustar(d)} aria-label={`${d > 0 ? 'Subir' : 'Descer'} o limiar em ${Math.abs(d)}`}>{d > 0 ? `+${d}` : `−${-d}`}</button>
        ))}
      </div>
    </div>
  );
}

function TabelaMatriz({ m }: { m: Matriz }) {
  return (
    <div className="table-wrap modelos-matriz">
      <table>
        <caption className="sr-only">Matriz de confusão no limiar escolhido</caption>
        <thead><tr><th scope="col">Real \ Decisão</th><th scope="col">Recusado (prevê mau)</th><th scope="col">Aprovado (prevê bom)</th></tr></thead>
        <tbody>
          <tr><th scope="row">Mau</th><td>VP {n(m.vp)}</td><td>FN {n(m.fn)}</td></tr>
          <tr><th scope="row">Bom</th><td>FP {n(m.fp)}</td><td>VN {n(m.vn)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function Indicadores({ d, limiar, comPerda }: { d: DadosDaCentral; limiar: number; comPerda?: boolean }) {
  const r = resumoDoLimiar(d, limiar);
  return (
    <ul className="modelos-indicadores">
      <li>Precisão: <b>{fmtTaxa(r.precisao)}</b></li>
      <li>Recall: <b>{fmtTaxa(r.recall)}</b></li>
      <li>Recusados: <b>{n(r.m.vp + r.m.fp)}</b> de {n(d.carteira.length)}</li>
      {comPerda && <li>Perda: <b>{fmtReais(r.perda)}</b></li>}
    </ul>
  );
}

// ---------------------------------------------------------------- ações de cada etapa

/** Fim da ação: acertou a escolha da etapa (3 a 5) ou achou o ótimo (2), texto do resultado e o limiar fixado (2). */
type Concluir = (acertouEscolha?: boolean, texto?: string, limiar?: number) => void;

function AcaoMatriz({ d, concluir }: { d: DadosDaCentral; concluir: Concluir }) {
  const [limiar, setLimiar] = useState(300);
  const [mexeu, setMexeu] = useState(false);
  const mudar = (v: number) => { setLimiar(v); setMexeu(true); };
  return (
    <>
      <ControleDeLimiar valor={limiar} onMudar={mudar} />
      <div aria-live="polite">
        <TabelaMatriz m={resumoDoLimiar(d, limiar).m} />
        <Indicadores d={d} limiar={limiar} />
      </div>
      <button type="button" className="primary" disabled={!mexeu} onClick={() => concluir()}>Ver a explicação</button>
      {!mexeu && <p className="muted">Mexa no limiar pelo menos uma vez.</p>}
    </>
  );
}

function AcaoCusto({ d, concluir }: { d: DadosDaCentral; concluir: Concluir }) {
  const [limiar, setLimiar] = useState(300);
  return (
    <>
      <ControleDeLimiar valor={limiar} onMudar={setLimiar} />
      <div aria-live="polite">
        <TabelaMatriz m={resumoDoLimiar(d, limiar).m} />
        <Indicadores d={d} limiar={limiar} comPerda />
      </div>
      <button type="button" className="primary" onClick={() => {
        const c = comparacaoDoLimiar(d, limiar);
        concluir(c.noOtimo, c.texto, limiar);
      }}>Fixar este limiar</button>
    </>
  );
}

function AcaoEscolha({ escolha, concluir, children, nome }: { escolha: Escolha; concluir: Concluir; children?: React.ReactNode; nome: string }) {
  const [sel, setSel] = useState<number | null>(null);
  return (
    <>
      {children}
      <p className="question">{escolha.pergunta}</p>
      <Opcoes escolha={escolha} valor={sel} onEscolher={setSel} nome={nome} />
      <button type="button" className="primary" disabled={sel === null} onClick={() => concluir(sel === escolha.certa, `Sua resposta: ${escolha.opcoes[sel!]}.`)}>Confirmar</button>
    </>
  );
}

function AcaoKsAuc({ d, etapa, concluir }: { d: DadosDaCentral; etapa: EtapaDaCentral; concluir: Concluir }) {
  const [aba, setAba] = useState<'roc' | 'ks'>('roc');
  return (
    <AcaoEscolha escolha={etapa.escolha!(d)} concluir={concluir} nome="Leitura do modelo">
      <div className="modelos-abas" role="group" aria-label="Gráfico">
        <button type="button" aria-pressed={aba === 'roc'} className={aba === 'roc' ? 'chip on' : 'chip'} onClick={() => setAba('roc')}>Curva ROC</button>
        <button type="button" aria-pressed={aba === 'ks'} className={aba === 'ks' ? 'chip on' : 'chip'} onClick={() => setAba('ks')}>Curvas do KS</button>
      </div>
      {aba === 'roc' ? <GraficoRoc pontos={d.rocDesenho} auc={d.auc} /> : <GraficoKs pontos={d.ksDesenho} ks={d.ks} noKs={d.noKs} />}
      <p>AUC calculada: <b>{fmtNum(d.auc, 2, true)}</b> · KS calculado: <b>{fmtNum(d.ks.ks, 2, true)}</b> (no score {d.ks.score}) · {n(d.maus)} maus e {n(d.bons)} bons</p>
    </AcaoEscolha>
  );
}

function AcaoVazamento({ d, etapa, concluir }: { d: DadosDaCentral; etapa: EtapaDaCentral; concluir: Concluir }) {
  return (
    <AcaoEscolha escolha={etapa.escolha!(d)} concluir={concluir} nome="Variável que vaza">
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Variáveis candidatas, quando ficam conhecidas e a AUC de cada uma sozinha</caption>
          <thead><tr><th scope="col">Variável</th><th scope="col">Quando fica conhecida</th><th scope="col">AUC sozinha</th></tr></thead>
          <tbody>{d.variaveis.map((v) => <tr key={v.id}><th scope="row">{v.nome}</th><td>{v.quando}</td><td>{fmtNum(v.auc, 2, true)}</td></tr>)}</tbody>
        </table>
      </div>
    </AcaoEscolha>
  );
}

function AcaoPsi({ d, etapa, concluir }: { d: DadosDaCentral; etapa: EtapaDaCentral; concluir: Concluir }) {
  return (
    <AcaoEscolha escolha={etapa.escolha!(d)} concluir={concluir} nome="Leitura do PSI">
      <GraficoPsi desenv={d.distDesenv} nova={d.distNova} />
      <div className="table-wrap">
        <table>
          <caption className="sr-only">PSI faixa a faixa; parcela = (nova − desenv.) × ln(nova ÷ desenv.)</caption>
          <thead><tr><th scope="col">Faixa</th><th scope="col">Desenv.</th><th scope="col">Safra nova</th><th scope="col">Parcela do PSI</th></tr></thead>
          <tbody>
            {d.distDesenv.map((x, i) => (
              <tr key={i}><th scope="row">{i + 1}</th><td>{fmtPct(x)}</td><td>{fmtPct(d.distNova[i])}</td><td>{fmtNum(d.psi.faixas[i], 4, true)}</td></tr>
            ))}
            <tr><th scope="row">Total</th><td>100%</td><td>100%</td><td><b>PSI = {fmtNum(d.psi.total, 3, true)}</b></td></tr>
          </tbody>
        </table>
      </div>
    </AcaoEscolha>
  );
}

// ---------------------------------------------------------------- etapa guiada

type Fase = 'prever' | 'agir' | 'explicar';

function EtapaGuiada({ etapa, numero, d, aoConcluir, proxima }: {
  etapa: EtapaDaCentral; numero: number; d: DadosDaCentral; aoConcluir: (id: IdEtapa) => void; proxima: (() => void) | null;
}) {
  const previsao = useMemo(() => etapa.previsao(d), [etapa, d]);
  const [fase, setFase] = useState<Fase>('prever');
  const [palpite, setPalpite] = useState<number | null>(null);
  const [resultado, setResultado] = useState<{ acertou?: boolean; texto?: string } | null>(null);
  const [limiarFixado, setLimiarFixado] = useState<number | null>(null);

  const concluir: Concluir = (acertou, texto, limiar) => {
    setResultado({ acertou, texto });
    if (limiar !== undefined) setLimiarFixado(limiar);
    setFase('explicar');
    aoConcluir(etapa.id);
  };

  return (
    <section className="district modelos-etapa" aria-labelledby={`modelos-etapa-${etapa.id}`}>
      <h3 id={`modelos-etapa-${etapa.id}`}>Etapa {numero} de {ETAPAS_DA_CENTRAL.length}: {etapa.titulo}</h3>
      <ol className="modelos-fases" aria-label="Fases da etapa">
        {(['prever', 'agir', 'explicar'] as const).map((f) => (
          <li key={f} className={f === fase ? 'atual' : undefined} aria-current={f === fase ? 'step' : undefined}>{f === 'prever' ? '1. Prever' : f === 'agir' ? '2. Fazer' : '3. Entender'}</li>
        ))}
      </ol>

      {fase === 'prever' && (
        <>
          <p className="question">{previsao.pergunta}</p>
          <Opcoes escolha={previsao} valor={palpite} onEscolher={setPalpite} nome="Sua previsão" />
          <button type="button" className="primary" disabled={palpite === null} onClick={() => setFase('agir')}>Confirmar previsão</button>
        </>
      )}

      {fase !== 'prever' && palpite !== null && <p className="muted">Sua previsão: {previsao.opcoes[palpite]}</p>}

      {fase === 'agir' && (
        <>
          <p>{etapa.acao}</p>
          {etapa.id === 'matriz' && <AcaoMatriz d={d} concluir={concluir} />}
          {etapa.id === 'custo' && <AcaoCusto d={d} concluir={concluir} />}
          {etapa.id === 'ks-auc' && <AcaoKsAuc d={d} etapa={etapa} concluir={concluir} />}
          {etapa.id === 'vazamento' && <AcaoVazamento d={d} etapa={etapa} concluir={concluir} />}
          {etapa.id === 'psi' && <AcaoPsi d={d} etapa={etapa} concluir={concluir} />}
        </>
      )}

      {fase === 'explicar' && (
        <div className="modelos-explicacao" role="status">
          <p className={palpite === previsao.certa ? 'ok' : 'modelos-nao-bateu'}>
            {palpite === previsao.certa ? 'Sua previsão bateu.' : `Sua previsão não bateu: o esperado era "${previsao.opcoes[previsao.certa]}".`}
          </p>
          {resultado?.texto && <p>{resultado.texto}</p>}
          {etapa.escolha && resultado?.acertou !== undefined && (
            <p className={resultado.acertou ? 'ok' : 'modelos-nao-bateu'}>
              {resultado.acertou ? 'Escolha certa.' : `A escolha certa: ${etapa.escolha(d).opcoes[etapa.escolha(d).certa]}.`}
            </p>
          )}
          {/* O gráfico da perda só aparece depois de fixar: antes, entregaria o ótimo. */}
          {etapa.id === 'custo' && limiarFixado !== null && <GraficoPerda perdas={d.perdas} otimo={d.otimo} escolhido={limiarFixado} />}
          {etapa.explicacao(d).map((t) => <p key={t}>{t}</p>)}
          {proxima ? <button type="button" className="primary" onClick={proxima}>Próxima etapa →</button> : <p><a href="#/">Voltar ao início</a></p>}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- tela e seção da Home

export default function CentralDeModelos({ light }: { light: boolean }) {
  const d = useMemo(dadosDaCentral, []);
  const [feitas, setFeitas] = useState<IdEtapa[]>(() => lerEtapasFeitas(armazenamento()));
  const [atual, setAtual] = useState(0);
  const ir = (i: number) => { setAtual(i); window.scrollTo(0, 0); };
  return (
    <section className={`district modelos${light ? ' modelos-leve' : ''}`}>
      <h2>📈 {NOME_DA_CENTRAL}</h2>
      <p className="muted">{TEXTO_DA_CENTRAL}</p>
      <p className="modelos-aviso">{AVISO_SINTETICO} Taxa de maus: {fmtPct(d.taxaDeMaus)} ({n(d.maus)} de {n(d.carteira.length)}).</p>
      <nav className="modelos-trilha" aria-label="Etapas da Central de Modelos">
        {ETAPAS_DA_CENTRAL.map((e, i) => (
          <button key={e.id} type="button" className={i === atual ? 'chip on' : 'chip'} aria-current={i === atual ? 'step' : undefined} onClick={() => ir(i)}>
            {i + 1}. {e.titulo}{feitas.includes(e.id) ? ' ✓' : ''}
          </button>
        ))}
      </nav>
      <EtapaGuiada key={ETAPAS_DA_CENTRAL[atual].id} etapa={ETAPAS_DA_CENTRAL[atual]} numero={atual + 1} d={d}
        aoConcluir={(id) => setFeitas(marcarEtapaFeita(armazenamento(), id))}
        proxima={atual < ETAPAS_DA_CENTRAL.length - 1 ? () => ir(atual + 1) : null} />
      <p className="muted">{feitas.length} de {ETAPAS_DA_CENTRAL.length} etapas feitas neste aparelho.</p>
      {atual < ETAPAS_DA_CENTRAL.length - 1 && <p><a href="#/">Voltar ao início</a></p>}
    </section>
  );
}

import { useMemo, useState, type ReactNode } from 'react';
import {
  contarFrases, corrigirEstimativa, corrigirIndicadores, type Escolha, type EtapaEstimativa, type EtapaGrafico,
  type EtapaIndicadores, type EtapaRecomendacao,
} from '../../../selecao/cases';
import { criterioAutomatico, lerNumero, marcasComAutomaticos, type RespostaEtapa } from '../../../selecao/casesUi';
import { ordemDasOpcoes } from '../../logic';

/** O que toda etapa recebe da tela do case. */
export interface EtapaProps<E> {
  etapa: E;
  feita: boolean;
  resposta: RespostaEtapa;
  salvar: (patch: RespostaEtapa) => void;
  /** Uma resposta conferida: vira evento; se certa, a etapa fica feita. */
  tentativa: (correto: boolean) => void;
}

const num = (n: number) => n.toLocaleString('pt-BR');

/** Explicação de cada opção errada (mostrada depois do acerto). */
function PorQueLista({ opcoes, porQue }: { opcoes: string[]; porQue: Record<number, string> }) {
  const itens = Object.entries(porQue);
  if (itens.length === 0) return null;
  return (
    <details className="porque">
      <summary>Por que as outras opções não servem</summary>
      <ul>{itens.map(([i, t]) => <li key={i}><strong>{opcoes[Number(i)]}</strong>: {t}</li>)}</ul>
    </details>
  );
}

/** Uma escolha de opção única: a errada mostra o por_que e fica riscada; tenta de novo até acertar. */
export function EscolhaUnica({ e, feita, erradas, onErrada, onCerta, compacta }: {
  e: Escolha; feita: boolean; erradas: number[]; onErrada: (i: number) => void; onCerta: () => void; compacta?: boolean;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const [ultima, setUltima] = useState<number | null>(null);
  const ordem = useMemo(() => ordemDasOpcoes(e.pergunta, e.opcoes), [e.pergunta, e.opcoes]);
  const confirmar = () => {
    if (sel === null) return;
    if (sel === e.resposta) { setUltima(null); onCerta(); }
    else { setUltima(sel); onErrada(sel); setSel(null); }
  };
  return (
    <div className={compacta ? 'escolha compacta' : 'escolha'}>
      <div className="options" role="radiogroup" aria-label={e.pergunta}>
        {ordem.map((i) => {
          const o = e.opcoes[i];
          const certa = feita && i === e.resposta;
          const cls = certa ? 'option right' : erradas.includes(i) ? 'option crossed' : sel === i ? 'option selected' : 'option';
          return (
            <button key={i} role="radio" aria-checked={sel === i || certa} className={cls}
              disabled={feita || erradas.includes(i)} onClick={() => { setSel(i); setUltima(null); }}>
              {certa && '✓ '}{o}
            </button>
          );
        })}
      </div>
      {!feita && <button className="primary" disabled={sel === null} onClick={confirmar}>Confirmar</button>}
      {ultima !== null && !feita && (
        <div className="verdict wrong" role="alert"><p><strong>Não é essa.</strong> {e.porQue[ultima] ?? 'Releia o contexto e tente de novo.'}</p></div>
      )}
      {feita && <PorQueLista opcoes={e.opcoes} porQue={e.porQue} />}
    </div>
  );
}

/** Pedido e estrutura: múltipla escolha com uma resposta. */
export function EtapaEscolha({ etapa, feita, resposta, salvar, tentativa }: EtapaProps<Escolha>) {
  const erradas = (resposta.erradas ?? []).filter((x): x is number => typeof x === 'number');
  return (
    <>
      <p className="question">{etapa.pergunta}</p>
      <EscolhaUnica e={etapa} feita={feita} erradas={erradas}
        onErrada={(i) => { salvar({ erradas: [...erradas, i] }); tentativa(false); }}
        onCerta={() => tentativa(true)} />
      {feita && <p className="ok" role="status">✓ Isso mesmo.</p>}
    </>
  );
}

const ERROS_PARA_MOSTRAR = 3;

/** Estimativa: número com vírgula ou ponto; certa se cair na faixa. Depois mostra a faixa e o raciocínio. */
export function EtapaEstimativaView({ etapa, feita, resposta, salvar, tentativa }: EtapaProps<EtapaEstimativa>) {
  const [texto, setTexto] = useState(resposta.texto ?? '');
  const [aviso, setAviso] = useState<string | null>(null);
  const erros = (resposta.erradas ?? []).length;
  const [mostrar, setMostrar] = useState(false);
  const conferir = () => {
    const n = lerNumero(texto);
    if (n === null) { setAviso('Digite um número, como 90 ou 2,5.'); return; }
    salvar({ texto });
    if (corrigirEstimativa(etapa, n)) { setAviso(null); tentativa(true); return; }
    salvar({ texto, erradas: [...(resposta.erradas ?? []), texto] });
    setAviso(n > etapa.faixa[1]
      ? `${num(n)} ${etapa.unidade} fica acima do que se espera. Refaça a conta por partes.`
      : `${num(n)} ${etapa.unidade} fica abaixo do que se espera. Refaça a conta por partes.`);
    tentativa(false);
  };
  const raciocinio = (
    <div className="raciocinio">
      <p><strong>Faixa aceita:</strong> de {num(etapa.faixa[0])} a {num(etapa.faixa[1])} {etapa.unidade} (referência: {num(etapa.referencia)}).</p>
      <p>{etapa.raciocinio}</p>
    </div>
  );
  return (
    <>
      <p className="question">{etapa.pergunta}</p>
      <form className="estimativa" onSubmit={(ev) => { ev.preventDefault(); if (!feita) conferir(); }}>
        <label htmlFor="estimativa">Sua estimativa</label>
        <div className="linha">
          <input id="estimativa" inputMode="decimal" autoComplete="off" value={texto} disabled={feita}
            onChange={(ev) => { setTexto(ev.target.value); setAviso(null); salvar({ texto: ev.target.value }); }} />
          <span className="unidade">{etapa.unidade}</span>
        </div>
        {!feita && <button className="primary" type="submit" disabled={!texto.trim()}>Conferir</button>}
      </form>
      {aviso && !feita && <div className="verdict wrong" role="alert"><p>{aviso}</p></div>}
      {!feita && erros >= ERROS_PARA_MOSTRAR && !mostrar && (
        <button className="ghost" onClick={() => setMostrar(true)}>Ver o raciocínio de referência</button>
      )}
      {!feita && mostrar && raciocinio}
      {feita && <div className="verdict right" role="status"><p className="ok"><strong>✓ Dentro da faixa.</strong></p>{raciocinio}</div>}
    </>
  );
}

/** Indicadores: marcar 2 ou 3. */
export function EtapaIndicadoresView({ etapa, feita, resposta, salvar, tentativa }: EtapaProps<EtapaIndicadores>) {
  const [marcados, setMarcados] = useState<number[]>(resposta.escolhidos ?? []);
  const [retorno, setRetorno] = useState<string[] | null>(null);
  const ordem = useMemo(() => ordemDasOpcoes(etapa.pergunta, etapa.opcoes), [etapa.pergunta, etapa.opcoes]);
  const alternar = (i: number) => {
    if (feita) return;
    const n = marcados.includes(i) ? marcados.filter((x) => x !== i) : marcados.length >= 3 ? marcados : [...marcados, i];
    setMarcados(n); setRetorno(null); salvar({ escolhidos: n });
  };
  const conferir = () => {
    if (corrigirIndicadores(etapa, marcados)) { setRetorno(null); tentativa(true); return; }
    const ruins = marcados.filter((i) => etapa.porQue[i]);
    setRetorno(ruins.length > 0 ? ruins.map((i) => `${etapa.opcoes[i]}: ${etapa.porQue[i]}`)
      : ['Faltou pelo menos um indicador essencial para esse problema.']);
    tentativa(false);
  };
  return (
    <>
      <p className="question">{etapa.pergunta}</p>
      <p className="muted">Marque de 2 a 3 ({marcados.length} marcado{marcados.length === 1 ? '' : 's'}).</p>
      <div className="options" role="group" aria-label="Indicadores">
        {ordem.map((i) => {
          const o = etapa.opcoes[i];
          const on = marcados.includes(i);
          const cls = feita ? (etapa.certos.includes(i) ? 'option right' : etapa.aceitaveis.includes(i) ? 'option ok-too' : 'option')
            : on ? 'option selected' : 'option';
          return (
            <button key={i} role="checkbox" aria-checked={on} className={cls} disabled={feita || (!on && marcados.length >= 3)}
              onClick={() => alternar(i)}>
              <span className="check" aria-hidden>{on ? '☑' : '☐'}</span> {o}
            </button>
          );
        })}
      </div>
      {!feita && <button className="primary" disabled={marcados.length < 2} onClick={conferir}>Conferir</button>}
      {retorno && !feita && (
        <div className="verdict wrong" role="alert">
          <strong>Ainda não.</strong>
          <ul>{retorno.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      {feita && (
        <div className="verdict right" role="status">
          <p className="ok"><strong>✓ Boa escolha.</strong></p>
          <p>Essenciais: {etapa.certos.map((i) => etapa.opcoes[i]).join('; ')}.</p>
          {etapa.aceitaveis.length > 0 && <p>Também vale: {etapa.aceitaveis.map((i) => etapa.opcoes[i]).join('; ')}.</p>}
          <PorQueLista opcoes={etapa.opcoes} porQue={etapa.porQue} />
        </div>
      )}
    </>
  );
}

/** BI: um gráfico para cada pergunta do painel. A etapa fica feita quando todos os itens estão certos. */
export function EtapaGraficoView({ etapa, feita, resposta, salvar, tentativa, dados }: EtapaProps<EtapaGrafico> & { dados?: ReactNode }) {
  const certos = resposta.itensCertos ?? [];
  const erradas = resposta.erradas ?? [];
  return (
    <>
      <p className="question">{etapa.pergunta}</p>
      {dados}
      <ol className="graficos">
        {etapa.itens.map((it, k) => {
          const ok = feita || certos.includes(k);
          const errs = erradas.filter((x): x is string => typeof x === 'string' && x.startsWith(`${k}:`)).map((x) => Number(x.split(':')[1]));
          return (
            <li key={k} className={ok ? 'feito' : undefined}>
              <p><strong>{it.pergunta}</strong></p>
              <EscolhaUnica e={it} feita={ok} erradas={errs} compacta
                onErrada={(i) => { salvar({ erradas: [...erradas, `${k}:${i}`] }); tentativa(false); }}
                onCerta={() => {
                  const n = [...certos, k];
                  salvar({ itensCertos: n });
                  if (n.length === etapa.itens.length) tentativa(true);
                }} />
            </li>
          );
        })}
      </ol>
      {feita && <p className="ok" role="status">✓ Todos os gráficos certos.</p>}
    </>
  );
}

/** Recomendação: até 3 frases; depois autoavaliação pelos critérios e o exemplo de boa resposta. */
export function EtapaRecomendacaoView({ etapa, feita, resposta, salvar, tentativa }: EtapaProps<EtapaRecomendacao>) {
  const [texto, setTexto] = useState(resposta.texto ?? '');
  const [avaliando, setAvaliando] = useState(false);
  const [marcasMao, setMarcas] = useState<boolean[]>(resposta.avaliacao ?? etapa.criterios.map(() => false));
  // "Tem pelo menos um número?" sai do próprio texto; os outros critérios, quem joga marca.
  const marcas = marcasComAutomaticos(etapa.criterios, marcasMao, texto);
  const frases = contarFrases(texto);
  const longa = frases > 3;
  const fase = feita ? 'fim' : avaliando ? 'avaliar' : 'escrever';
  return (
    <>
      <p className="question">{etapa.pergunta}</p>
      <label htmlFor="recomendacao" className="muted">Sua recomendação</label>
      <textarea id="recomendacao" rows={5} value={texto} readOnly={fase !== 'escrever'}
        onChange={(ev) => { setTexto(ev.target.value); salvar({ texto: ev.target.value }); }} />
      <p className={longa ? 'contador error' : 'contador muted'} aria-live="polite">
        {frases} de 3 frases{longa ? ': corte para no máximo 3.' : ''}
      </p>
      {fase === 'escrever' && <button className="primary" disabled={frases === 0 || longa} onClick={() => setAvaliando(true)}>Pronto, avaliar</button>}
      {fase !== 'escrever' && (
        <fieldset className="criterios">
          <legend>Releia e marque o que a sua resposta tem</legend>
          {etapa.criterios.map((k, i) => (
            <label key={k} className={criterioAutomatico(k) ? 'criterio auto' : 'criterio'}>
              <input type="checkbox" checked={marcas[i]} disabled={fase === 'fim' || criterioAutomatico(k)}
                onChange={() => { const n = marcas.map((m, j) => (j === i ? !m : m)); setMarcas(n); salvar({ avaliacao: n }); }} />
              <span>{k}{criterioAutomatico(k) && <span className="muted auto-nota"> {marcas[i] ? '(conferido no texto)' : '(nenhum algarismo no texto)'}</span>}</span>
            </label>
          ))}
        </fieldset>
      )}
      {fase === 'avaliar' && (
        <>
          <button className="primary" onClick={() => { salvar({ texto, avaliacao: marcas }); tentativa(true); }}>Concluir autoavaliação</button>
          <button className="ghost" onClick={() => setAvaliando(false)}>Voltar a editar</button>
        </>
      )}
      {fase === 'fim' && (
        <div className="verdict right" role="status">
          <p><strong>{marcas.filter(Boolean).length} de {etapa.criterios.length} critérios.</strong>
            {marcas.every(Boolean) ? ' Recomendação completa.' : ' Na próxima, tente cobrir o que faltou.'}</p>
          <h4>Um exemplo de boa resposta</h4>
          <blockquote className="exemplo">{etapa.exemplo}</blockquote>
        </div>
      )}
    </>
  );
}

import { useMemo, useRef, useState } from 'react';
import { placementOf } from '../content/index';
import type { PlacementItem } from '../content/schema';
import { ROTULOS_CONFIANCA, placementMastery, recordPlacementAnswer, withPlacement, type Confianca, type PlacementAnswer } from '../progress/model';
import { conceitosDoNivelamento, juntarNivelamento } from '../progress/placementDistrito';
import { useProgress } from '../progress/useProgress';
import { ordemDasOpcoes } from './logic';

interface Resposta extends PlacementAnswer { escolha: number }

/**
 * Nivelamento de um distrito: uma pergunta por vez; antes de confirmar, quem joga diz a confiança.
 * Um conceito só conta como dominado se todos os seus itens estiverem certos e nenhum foi "Chute".
 */
export function PlacementScreen({ distrito = 1 }: { distrito?: number }) {
  const nivelamento = useMemo(() => placementOf(distrito), [distrito]);
  const itens = nivelamento?.itens ?? [];
  const { progress, update } = useProgress();
  const [i, setI] = useState(-1);
  const [respostas, setRespostas] = useState<Resposta[]>([]);
  const [escolha, setEscolha] = useState<number | null>(null);
  const [confianca, setConfianca] = useState<Confianca | null>(null);
  const inicio = useRef(Date.now());

  if (!nivelamento || itens.length === 0) {
    return (
      <section className="today">
        <h2>Nivelamento</h2>
        <p>O nivelamento do Distrito {distrito} ainda não está pronto. Enquanto isso, você pode jogar os casos do distrito.</p>
        <a className="button primary" href="#/">Voltar ao início</a>
      </section>
    );
  }

  const doDistrito = new Set(conceitosDoNivelamento(itens));
  const jaValidados = (progress.placement?.concepts ?? []).filter((c) => doDistrito.has(c)).length;
  const comecar = () => { setRespostas([]); setEscolha(null); setConfianca(null); inicio.current = Date.now(); setI(0); };

  if (i === -1) {
    return (
      <section className="today">
        <h2>Nivelamento: {nivelamento.nome}</h2>
        <p><strong>Quer testar se já domina o Distrito {distrito}?</strong></p>
        <p>
          São {itens.length} perguntas: prever a saída, achar a linha com erro e lógica. Antes de confirmar cada resposta,
          diga quanta certeza você tem. Um conceito só conta como dominado se você acertar todas as perguntas dele sem
          marcar "Chute". Os casos continuam disponíveis para treinar.
        </p>
        {jaValidados > 0 && <p className="muted">Você já fez o nivelamento ({jaValidados} {jaValidados === 1 ? 'conceito validado' : 'conceitos validados'} neste distrito). Refazer substitui o resultado deste distrito.</p>}
        <button className="primary" onClick={comecar}>Começar</button>
      </section>
    );
  }

  if (i >= itens.length) {
    const ok = placementMastery(itens, respostas);
    const acertos = respostas.filter((r) => r.correto).length;
    const noChute = itens.filter((_, k) => respostas[k]?.correto && respostas[k]?.confianca === 0);
    const erradas = itens.filter((_, k) => !respostas[k]?.correto);
    return (
      <section className="today">
        <h2>Resultado: {acertos} de {itens.length}</h2>
        <p>Conceitos validados: {ok.length ? ok.map((c) => <span key={c} className="tag">{c}</span>) : 'nenhum ainda. Sem problema: os casos vão ensinar.'}</p>
        {noChute.length > 0 && <p className="muted">Você acertou {noChute.length === 1 ? '1 pergunta' : `${noChute.length} perguntas`} no chute; esses conceitos ficam para os casos confirmarem.</p>}
        {erradas.length > 0 && (
          <>
            <h3>Para rever</h3>
            <ul>{erradas.map((it) => <li key={it.id}><strong>{it.pergunta}</strong> {it.explicacao}</li>)}</ul>
          </>
        )}
        <button className="primary" onClick={() => { update((p) => withPlacement(p, juntarNivelamento(p.placement?.concepts ?? [], itens, ok), new Date())); location.hash = '#/'; }}>Salvar e ir para os casos</button>
      </section>
    );
  }

  const it = itens[i];
  const confirmar = () => {
    if (escolha === null || confianca === null) return;
    const segundos = Math.round((Date.now() - inicio.current) / 1000);
    update((p) => recordPlacementAnswer(p, it, { escolha, confianca, segundos }, new Date()));
    setRespostas((r) => [...r, { escolha, confianca, correto: escolha === it.resposta }]);
    setEscolha(null); setConfianca(null); inicio.current = Date.now();
    setI(i + 1);
  };

  return (
    <section className={it.tipo === 'achar-erro' ? 'bugline' : 'choice'}>
      <p className="muted">Pergunta {i + 1} de {itens.length}</p>
      <h3>{it.pergunta}</h3>
      <Opcoes it={it} escolha={escolha} onEscolha={setEscolha} />
      {escolha !== null && (
        <div className="confidence" role="group" aria-label="Quanta certeza você tem?">
          <p><strong>Quanta certeza você tem?</strong></p>
          <div className="options">
            {ROTULOS_CONFIANCA.map((rot, k) => (
              <button key={rot} className={confianca === k ? 'option selected' : 'option'} aria-pressed={confianca === k}
                onClick={() => setConfianca(k as Confianca)}>{rot}</button>
            ))}
          </div>
        </div>
      )}
      <button className="primary" disabled={escolha === null || confianca === null} onClick={confirmar}>Confirmar</button>
    </section>
  );
}

function Opcoes({ it, escolha, onEscolha }: { it: PlacementItem; escolha: number | null; onEscolha: (k: number) => void }) {
  const cls = (base: string, k: number) => (escolha === k ? `${base} selected` : base);
  if (it.tipo === 'achar-erro') {
    return (
      <>
        <p><strong>Toque na linha que está errada.</strong></p>
        <ol className="code lines">
          {it.opcoes.map((l, k) => (
            <li key={k}><button className={cls('line', k)} aria-pressed={escolha === k} onClick={() => onEscolha(k)}>{l || ' '}</button></li>
          ))}
        </ol>
      </>
    );
  }
  const t = it.tabela;
  return (
    <>
      {t && (
        <>
          <p className="muted">Tabela <code>{t.nome}</code>:</p>
          <div className="table-wrap">
            <table>
              <thead><tr>{t.colunas.map((col) => <th key={col}>{col.split(' ')[0]}</th>)}</tr></thead>
              <tbody>{t.linhas.map((r, k) => <tr key={k}>{r.map((v, j) => <td key={j} className={v === null ? 'null' : undefined}>{v === null ? 'NULL' : String(v)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </>
      )}
      {it.consulta && <pre className="code">{it.consulta}</pre>}
      <div className="options">
        {ordemDasOpcoes(it.id, it.opcoes).map((k) => [it.opcoes[k], k] as const).map(([o, k]) => <button key={k} className={cls('option', k)} aria-pressed={escolha === k} onClick={() => onEscolha(k)}>{o}</button>)}
      </div>
    </>
  );
}

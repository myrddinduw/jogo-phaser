import { useMemo, useRef, useState } from 'react';
import { conceptCard, placementOf } from '../content/index';
import type { MiniTabela, PlacementItem } from '../content/schema';
import { ROTULOS_CONFIANCA, placementMastery, recordPlacementAnswer, withPlacement, type Confianca, type PlacementAnswer } from '../progress/model';
import { conceitosDoNivelamento, juntarNivelamento } from '../progress/placementDistrito';
import { inicioDoNivelamento, lerRetomada, textoMudancaNivelamento, type RetomadaGuardada } from '../progress/primeirosPassos';
import { useProgress } from '../progress/useProgress';
import { ordemDasOpcoes } from './logic';

interface Resposta extends PlacementAnswer { escolha: number }

/** Nivelamento interrompido fica guardado por distrito, para retomar de onde parou (sem armazenamento, não retoma). */
const chaveRetomada = (distrito: number) => `detetive-nivelamento-d${distrito}`;
function lerGuardado(distrito: number): string | null { try { return localStorage.getItem(chaveRetomada(distrito)); } catch { return null; } }
function guardar(distrito: number, g: RetomadaGuardada | null) {
  try { if (g) localStorage.setItem(chaveRetomada(distrito), JSON.stringify(g)); else localStorage.removeItem(chaveRetomada(distrito)); } catch { /* sem armazenamento */ }
}
const tituloConceito = (id: string) => conceptCard(id)?.titulo ?? id;

/**
 * Nivelamento de um distrito: uma pergunta por vez; antes de confirmar, quem joga diz a confiança.
 * Um conceito só conta como dominado se todos os seus itens estiverem certos e nenhum foi "Chute".
 */
export function PlacementScreen({ distrito = 1 }: { distrito?: number }) {
  const nivelamento = useMemo(() => placementOf(distrito), [distrito]);
  const itens = nivelamento?.itens ?? [];
  const { progress, update } = useProgress();
  const retomada = useMemo(() => lerRetomada(lerGuardado(distrito), itens), [distrito, itens]);
  // Respondeu tudo e saiu sem salvar: volta direto ao resultado.
  const [abertura] = useState(() => inicioDoNivelamento(retomada, itens.length));
  const [i, setI] = useState(abertura.i);
  const [respostas, setRespostas] = useState<Resposta[]>(abertura.respostas);
  const [escolha, setEscolha] = useState<number | null>(null);
  const [confianca, setConfianca] = useState<Confianca | null>(null);
  const inicio = useRef(Date.now());
  const [salvo, setSalvo] = useState<string | null>(null);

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
  const comecar = () => { guardar(distrito, null); setRespostas([]); setEscolha(null); setConfianca(null); inicio.current = Date.now(); setI(0); };
  const retomar = () => { if (!retomada) return; setRespostas(retomada); setEscolha(null); setConfianca(null); inicio.current = Date.now(); setI(retomada.length); };

  if (salvo !== null) {
    return (
      <section className="today">
        <h2>Nivelamento salvo ✓</h2>
        <p>{salvo}</p>
        <a className="button primary" href="#/">Ir para os casos</a>
      </section>
    );
  }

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
        {retomada && (
          <div className="verdict">
            <p>Você parou na pergunta {Math.min(retomada.length + 1, itens.length)} de {itens.length}.</p>
            <button className="primary" onClick={retomar}>Continuar de onde parou</button>
          </div>
        )}
        {jaValidados > 0 && <p className="muted">Você já fez o nivelamento ({jaValidados} {jaValidados === 1 ? 'conceito validado' : 'conceitos validados'} neste distrito). Refazer substitui o resultado deste distrito.</p>}
        <button className={retomada ? 'ghost' : 'primary'} onClick={comecar}>{retomada ? 'Recomeçar do zero' : 'Começar'}</button>
      </section>
    );
  }

  if (i >= itens.length) {
    const ok = placementMastery(itens, respostas);
    const acertos = respostas.filter((r) => r.correto).length;
    const noChute = itens.filter((_, k) => respostas[k]?.correto && respostas[k]?.confianca === 0);
    const erradas = itens.map((it, k) => ({ it, r: respostas[k] })).filter(({ r }) => !r?.correto);
    const salvar = () => {
      const antes = progress.placement?.concepts ?? [];
      const depois = juntarNivelamento(antes, itens, ok);
      update((p) => withPlacement(p, juntarNivelamento(p.placement?.concepts ?? [], itens, ok), new Date()));
      guardar(distrito, null);
      setSalvo(textoMudancaNivelamento(antes, depois));
    };
    return (
      <section className="today">
        <h2>Resultado: {acertos} de {itens.length}</h2>
        <p>Conceitos validados: {ok.length ? ok.map((c) => <span key={c} className="tag">{tituloConceito(c)}</span>) : 'nenhum ainda. Sem problema: os casos vão ensinar.'}</p>
        {noChute.length > 0 && <p className="muted">Você acertou {noChute.length === 1 ? '1 pergunta' : `${noChute.length} perguntas`} no chute; esses conceitos ficam para os casos confirmarem.</p>}
        <button className="primary" onClick={salvar}>Salvar resultado</button>
        {erradas.length > 0 && (
          <>
            <h3>Para rever</h3>
            <ul className="nivel-rever">{erradas.map(({ it, r }) => <ParaRever key={it.id} it={it} escolha={r?.escolha} />)}</ul>
          </>
        )}
      </section>
    );
  }

  const it = itens[i];
  const confirmar = () => {
    if (escolha === null || confianca === null) return;
    const segundos = Math.round((Date.now() - inicio.current) / 1000);
    update((p) => recordPlacementAnswer(p, it, { escolha, confianca, segundos }, new Date()));
    const novas = [...respostas, { escolha, confianca, correto: escolha === it.resposta }];
    setRespostas(novas);
    guardar(distrito, { ids: itens.map((x) => x.id), respostas: novas });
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
  return (
    <>
      {it.tabela && <Tabela t={it.tabela} />}
      {it.consulta && <pre className="code">{it.consulta}</pre>}
      <div className="options">
        {ordemDasOpcoes(it.id, it.opcoes).map((k) => [it.opcoes[k], k] as const).map(([o, k]) => <button key={k} className={cls('option', k)} aria-pressed={escolha === k} onClick={() => onEscolha(k)}>{o}</button>)}
      </div>
    </>
  );
}

function Tabela({ t }: { t: MiniTabela }) {
  return (
    <>
      <p className="muted">Tabela <code>{t.nome}</code>:</p>
      <div className="table-wrap">
        <table>
          <thead><tr>{t.colunas.map((col) => <th key={col}>{col.split(' ')[0]}</th>)}</tr></thead>
          <tbody>{t.linhas.map((r, k) => <tr key={k}>{r.map((v, j) => <td key={j} className={v === null ? 'null' : undefined}>{v === null ? 'NULL' : String(v)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

/** Uma pergunta errada no resultado: a tabela, a consulta, a sua resposta, a certa e a explicação. */
function ParaRever({ it, escolha }: { it: PlacementItem; escolha?: number }) {
  const linha = (k: number) => `linha ${k + 1}: ${it.opcoes[k].trim()}`;
  const texto = (k: number) => (it.tipo === 'achar-erro' ? linha(k) : it.opcoes[k]);
  return (
    <li>
      <p><strong>{it.pergunta}</strong></p>
      {it.tabela && <Tabela t={it.tabela} />}
      {it.tipo === 'achar-erro' ? <pre className="code">{it.consultaErrada}</pre> : it.consulta && <pre className="code">{it.consulta}</pre>}
      <p className="resp">Sua resposta: <code className="sua">{escolha === undefined ? '(sem resposta)' : texto(escolha)}</code></p>
      <p className="resp">Certa: <code className="certa">{texto(it.resposta)}</code></p>
      <p>{it.explicacao}</p>
    </li>
  );
}

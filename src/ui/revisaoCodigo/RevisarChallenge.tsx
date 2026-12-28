import { useMemo, useState } from 'react';
import type { Case, LinhaComProblema } from '../../content/schema';
import { MiniTables } from '../MiniTable';
import { ordemDasOpcoes } from '../logic';
import { conferirComentario, conferirMarcacao, idDoComentario, textoDaMarcacao } from './correcao';

interface Props { c: Case; onResult: (correct: boolean) => void }

/** Estado do comentário de uma linha achada: escolhas erradas e se terminou (certo ou revelado). */
interface Comentario { erradas: number[]; porQue: string | null; feito: boolean; revelado: boolean }

/**
 * Revisão de código (tipo `revisar`): 1) tocar nas linhas com problema e conferir; 2) escolher o comentário de revisão
 * de cada linha achada. Regras em correcao.ts. Cada erro chama onResult(false); o fim chama onResult(true). Sem banco:
 * joga igual no computador e no celular (tocar na linha).
 */
export function RevisarChallenge({ c, onResult }: Props) {
  const rev = c.revisao!;
  const linhas = rev.consultaColega.split('\n');
  const problemas = rev.linhas.map((l) => l.linha);
  const [marcadas, setMarcadas] = useState<number[]>([]);
  const [achadas, setAchadas] = useState<number[]>([]);
  const [certas, setCertas] = useState<number[]>([]);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);
  const [comentarios, setComentarios] = useState<Record<number, Comentario>>({});
  const [fim, setFim] = useState(false);
  const comentando = achadas.length === problemas.length;

  const alternar = (n: number) => {
    if (comentando || achadas.includes(n) || certas.includes(n)) return;
    setMarcadas((m) => (m.includes(n) ? m.filter((x) => x !== n) : [...m, n]));
  };
  const conferir = () => {
    if (marcadas.length === 0) return;
    const r = conferirMarcacao(problemas, marcadas, achadas);
    setAchadas((a) => [...a, ...r.achadas].sort((x, y) => x - y));
    setCertas((cs) => [...cs, ...r.enganos]);
    setMarcadas([]);
    setAviso({ texto: textoDaMarcacao(r), erro: r.enganos.length > 0 });
    for (let k = 0; k < r.enganos.length; k++) onResult(false);
  };
  const comentar = (l: LinhaComProblema, escolhida: number) => {
    const atual = comentarios[l.linha] ?? { erradas: [], porQue: null, feito: false, revelado: false };
    if (atual.feito) return;
    const r = conferirComentario(l, escolhida, atual.erradas.length);
    const novo: Comentario = r.certo ? { ...atual, porQue: null, feito: true }
      : { erradas: [...atual.erradas, escolhida], porQue: r.porQue, feito: r.revelar, revelado: r.revelar };
    const todos = { ...comentarios, [l.linha]: novo };
    setComentarios(todos);
    if (!r.certo) onResult(false);
    if (rev.linhas.every((x) => todos[x.linha]?.feito)) { setFim(true); onResult(true); }
  };

  const classe = (n: number) => achadas.includes(n) ? 'line achada' : certas.includes(n) ? 'line crossed' : marcadas.includes(n) ? 'line selected' : 'line';
  return (
    <section className="revisar">
      <MiniTables tabelas={[c.tabela]} />
      <p><strong>{comentando ? 'Consulta revisada:' : 'Toque nas linhas com problema e confira a marcação.'}</strong></p>
      <ol className="code lines revisar-linhas">
        {linhas.map((l, i) => (
          <li key={i}>
            <button type="button" className={classe(i + 1)} aria-pressed={marcadas.includes(i + 1) || achadas.includes(i + 1)}
              disabled={comentando || achadas.includes(i + 1) || certas.includes(i + 1)} onClick={() => alternar(i + 1)}>
              {l}{achadas.includes(i + 1) ? '  ⚑' : ''}
            </button>
          </li>
        ))}
      </ol>
      {!comentando && (
        <button type="button" className="primary" disabled={marcadas.length === 0} onClick={conferir}>
          Conferir marcação{marcadas.length > 0 ? ` (${marcadas.length})` : ''}
        </button>
      )}
      {aviso && <p className={aviso.erro ? 'error' : 'muted'} role={aviso.erro ? 'alert' : 'status'}>{aviso.texto}</p>}
      {comentando && rev.linhas.map((l) => (
        <ComentarioDaLinha key={l.linha} caseId={c.id} l={l} codigo={linhas[l.linha - 1]} estado={comentarios[l.linha]}
          bloqueado={fim} onEscolher={(k) => comentar(l, k)} />
      ))}
    </section>
  );
}

function ComentarioDaLinha({ caseId, l, codigo, estado, bloqueado, onEscolher }: {
  caseId: string; l: LinhaComProblema; codigo: string; estado: Comentario | undefined; bloqueado: boolean; onEscolher: (k: number) => void;
}) {
  const ordem = useMemo(() => ordemDasOpcoes(idDoComentario(caseId, l.linha), l.opcoes), [caseId, l]);
  const feito = !!estado?.feito;
  return (
    <div className="revisar-comentario">
      <p><strong>Linha {l.linha}:</strong> <code>{codigo.trim()}</code></p>
      {feito ? (
        <p className={estado?.revelado ? 'error' : 'ok'} role="status">
          {estado?.revelado ? 'Foram 2 escolhas sem acertar; o comentário certo é: ' : '✅ Comentário: '}{l.opcoes[l.resposta]}
        </p>
      ) : (<>
        <p className="muted">Qual comentário você deixa nesta linha?</p>
        <div className="options" role="group" aria-label={`Comentário da linha ${l.linha}`}>
          {ordem.map((k) => (
            <button key={k} type="button"
              className={estado?.erradas.includes(k) ? 'option crossed' : 'option'}
              disabled={bloqueado || estado?.erradas.includes(k)} onClick={() => onEscolher(k)}>
              {l.opcoes[k]}
            </button>
          ))}
        </div>
        {estado?.porQue && <p className="error" role="alert"><strong>Não é esse.</strong> {estado.porQue}</p>}
      </>)}
    </div>
  );
}

/** Depois de resolver: os comentários de cada linha e a consulta corrigida (exemplo resolvido). */
export function RevisaoResolvida({ c }: { c: Case }) {
  const rev = c.revisao!;
  const linhas = rev.consultaColega.split('\n');
  return (
    <div className="fix revisar-resolvida">
      <h4>Comentários da revisão</h4>
      <ul>{rev.linhas.map((l) => (
        <li key={l.linha}><strong>Linha {l.linha}</strong> <code>{linhas[l.linha - 1].trim()}</code>: {l.opcoes[l.resposta]}</li>
      ))}</ul>
      <h4>Consulta corrigida</h4>
      <pre className="code">{rev.consultaCorrigida}</pre>
    </div>
  );
}

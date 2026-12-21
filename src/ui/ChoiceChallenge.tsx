import { useState } from 'react';
import type { Case } from '../content/schema';
import type { Confianca } from '../progress/model';
import { Confidence } from './Confidence';
import { calibrationMessage } from './logic';
import { MiniTable } from './MiniTable';
import { Timer } from './Timer';

export interface ChoiceExtra { confianca?: Confianca; tempoEsgotado?: boolean }
interface Props { c: Case; onResult: (correct: boolean, extra: ChoiceExtra) => void }

/**
 * "Prever a saída" e "lógica pura": escolher uma opção (sem banco). Com pedir_confianca, você diz quão
 * certa está a resposta antes de confirmar; com tempo_limite, há um cronômetro e estourar conta como erro.
 */
export function ChoiceChallenge({ c, onResult }: Props) {
  const [sel, setSel] = useState<number | null>(null);
  const [conf, setConf] = useState<Confianca | undefined>(undefined);
  const [wrong, setWrong] = useState<number[]>([]);
  const [retorno, setRetorno] = useState<{ porQue?: string; calib: string | null } | null>(null);
  const [fim, setFim] = useState(false);
  const pronto = sel !== null && (!c.pedirConfianca || conf !== undefined);

  const confirmar = () => {
    if (!pronto || sel === null) return;
    const certo = sel === c.resposta;
    const confianca = c.pedirConfianca ? conf : undefined;
    if (certo) setFim(true);
    else {
      setWrong((w) => [...w, sel]);
      setRetorno({ porQue: c.porQue[sel], calib: calibrationMessage(confianca, false) });
      setSel(null); setConf(undefined);
    }
    onResult(certo, { confianca });
  };

  return (
    <section className="choice">
      {c.tempoLimite && <Timer segundos={c.tempoLimite} parado={fim} onExpire={() => { setFim(true); onResult(false, { tempoEsgotado: true }); }} />}
      {c.tabela && <MiniTable t={c.tabela} />}
      {c.consulta && <pre className="code">{c.consulta}</pre>}
      <p><strong>{c.tipo === 'prever-saida' ? 'O que essa consulta retorna?' : 'Qual é a resposta?'}</strong></p>
      <div className="options" role="radiogroup">
        {c.opcoes!.map((o, i) => (
          <button key={i} role="radio" aria-checked={sel === i}
            className={wrong.includes(i) ? 'option crossed' : sel === i ? 'option selected' : 'option'}
            disabled={wrong.includes(i) || fim} onClick={() => { setSel(i); setRetorno(null); }}>
            {o}
          </button>
        ))}
      </div>
      {sel !== null && c.pedirConfianca && <Confidence value={conf} onChange={setConf} />}
      <button className="primary" onClick={confirmar} disabled={!pronto || fim}>Confirmar resposta</button>
      {retorno && (
        <div className="verdict wrong" role="alert">
          <p><strong>Não é essa.</strong> {retorno.porQue ?? 'Releia com calma e tente de novo.'}</p>
          {retorno.calib && <p className="calib">{retorno.calib}</p>}
        </div>
      )}
    </section>
  );
}

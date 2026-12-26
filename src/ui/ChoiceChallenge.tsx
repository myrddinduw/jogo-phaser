import { useMemo, useState } from 'react';
import type { Case } from '../content/schema';
import type { Confianca } from '../progress/model';
import { Confidence } from './Confidence';
import { calibrationMessage, MAX_TENTATIVAS_ESCOLHA, ordemDasOpcoes } from './logic';
import { MiniTables } from './MiniTable';
import { Timer } from './Timer';

export interface ChoiceExtra { confianca?: Confianca; tempoEsgotado?: boolean; revelado?: boolean }
interface Props {
  c: Case; onResult: (correct: boolean, extra: ChoiceExtra) => void;
  /** Aviso depois do primeiro erro (padrão: o dos casos, que voltam na revisão). As etapas de missão seguem adiante. */
  textoUltimaTentativa?: string;
}

export const TEXTO_ULTIMA_TENTATIVA = 'Você tem mais uma tentativa. Se errar de novo, eu mostro a resposta e o caso volta na revisão.';

/**
 * "Prever a saída" e "lógica pura": escolher uma opção (sem banco). Com pedir_confianca, você diz quanta certeza
 * tem antes de confirmar; com tempo_limite, há um cronômetro e estourar conta como erro.
 * No máximo MAX_TENTATIVAS_ESCOLHA tentativas: depois disso a tela de caso mostra a resposta com a explicação
 * (onResult com revelado), conta como erro e o caso volta na revisão. Assim não dá para acertar eliminando opções.
 */
export function ChoiceChallenge({ c, onResult, textoUltimaTentativa = TEXTO_ULTIMA_TENTATIVA }: Props) {
  const [sel, setSel] = useState<number | null>(null);
  const [conf, setConf] = useState<Confianca | undefined>(undefined);
  const [wrong, setWrong] = useState<number[]>([]);
  const [retorno, setRetorno] = useState<{ porQue?: string; calib: string | null } | null>(null);
  const [fim, setFim] = useState(false);
  // Opções embaralhadas na exibição (semente fixa por item); sel guarda o índice original.
  const ordem = useMemo(() => ordemDasOpcoes(c.id, c.opcoes!), [c.id, c.opcoes]);
  const pronto = sel !== null && (!c.pedirConfianca || conf !== undefined);

  const confirmar = () => {
    if (!pronto || sel === null) return;
    const certo = sel === c.resposta;
    const confianca = c.pedirConfianca ? conf : undefined;
    const esgotou = !certo && wrong.length + 1 >= MAX_TENTATIVAS_ESCOLHA;
    if (certo || esgotou) setFim(true);
    else {
      setWrong((w) => [...w, sel]);
      setRetorno({ porQue: c.porQue[sel], calib: calibrationMessage(confianca, false) });
      setSel(null); setConf(undefined);
    }
    onResult(certo, esgotou ? { confianca, revelado: true } : { confianca });
  };

  return (
    <section className="choice">
      {c.tempoLimite && <Timer segundos={c.tempoLimite} parado={fim} onExpire={() => { setFim(true); onResult(false, { tempoEsgotado: true }); }} />}
      <MiniTables tabelas={[c.tabela, c.tabela2]} />
      {c.consulta && <pre className="code">{c.consulta}</pre>}
      <p><strong>{c.tipo === 'prever-saida' ? 'O que essa consulta retorna?' : 'Qual é a resposta?'}</strong></p>
      <div className="options" role="radiogroup">
        {ordem.map((i) => [c.opcoes![i], i] as const).map(([o, i]) => (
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
          <p className="muted">{textoUltimaTentativa}</p>
        </div>
      )}
    </section>
  );
}

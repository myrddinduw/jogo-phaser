import { useRef, useState } from 'react';
import { historiasAtivas, recordEvent } from '../../../progress/model';
import { useProgress } from '../../../progress/useProgress';
import { modeloStar, perguntasComportamentais, sugerirHistorias, type PerguntaComportamental } from '../../../selecao/entrevista';
import {
  LIMITE_RESPOSTA, ROTULOS_CRITERIOS, criteriosIniciais, perguntaDoDia, todosMarcados, type Criterios, type Idioma,
} from '../../../selecao/entrevistaUi';
import { Timer } from '../../Timer';
import { formatClock } from '../../logic';
import { ResumoHistoria } from './Historias';

type Fase = 'pronto' | 'falando' | 'avaliar' | 'feito';

/**
 * Pergunta sorteada, cronômetro de 2 min, história sugerida como apoio e autoavaliação. Não grava áudio.
 * `perguntaInicial`: a pergunta do dia do modo Seleção (vinda da Sessão de hoje); depois de guardar, volta à Sessão.
 */
export function Treinar({ idioma, irParaHistorias, perguntaInicial }: { idioma: Idioma; irParaHistorias: () => void; perguntaInicial?: string }) {
  const { progress, update } = useProgress();
  const [puladas, setPuladas] = useState<string[]>([]);
  const [doPlano] = useState(() => perguntasComportamentais().find((q) => q.id === perguntaInicial));
  const [pergunta, setPergunta] = useState<PerguntaComportamental>(() => doPlano ?? perguntaDoDia(new Date(), progress.events, []));
  const [fase, setFase] = useState<Fase>('pronto');
  const [esgotou, setEsgotou] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [criterios, setCriterios] = useState<Criterios>(criteriosIniciais(0));
  const inicio = useRef(0);

  const sugestao = sugerirHistorias(pergunta, historiasAtivas(progress))[0];
  const texto = idioma === 'en' ? pergunta.en : pergunta.pt;

  const nova = (extraPuladas: string[]) => {
    const p = [...puladas, ...extraPuladas];
    setPuladas(p);
    setPergunta(perguntaDoDia(new Date(), progress.events, p));
    setFase('pronto'); setEsgotou(false);
  };
  const comecar = () => { inicio.current = Date.now(); setEsgotou(false); setFase('falando'); };
  const terminei = () => {
    const s = Math.round((Date.now() - inicio.current) / 1000);
    setSegundos(s); setCriterios(criteriosIniciais(s)); setFase('avaliar');
  };
  const guardar = () => {
    update((p) => recordEvent(p, {
      at: new Date().toISOString(), caseId: pergunta.id, tipo: 'comportamental', conceitos: [], modo: 'entrevista',
      correto: todosMarcados(criterios), dicas: 0, segundos,
    }));
    setFase('feito');
  };

  return (
    <div className="ent-treino">
      <p className="question ent-pergunta" lang={idioma === 'en' ? 'en' : 'pt-BR'}>{texto}</p>

      {fase === 'pronto' && (
        <div className="actions">
          <button type="button" className="primary" onClick={comecar}>Começar a responder (2 min)</button>
          <button type="button" className="ghost" onClick={() => nova([pergunta.id])}>Outra pergunta</button>
        </div>
      )}

      {fase === 'falando' && (
        <>
          <Timer segundos={LIMITE_RESPOSTA} ajustavel={false} onExpire={() => setEsgotou(true)} />
          {esgotou && <p className="hint" role="status">Tempo esgotado: feche a frase e toque em “Terminei”.</p>}
          <p className="muted">Responda em voz alta, como na entrevista. Nada é gravado.</p>
          <div className="actions"><button type="button" className="primary" onClick={terminei}>Terminei</button></div>
        </>
      )}

      {(fase === 'avaliar' || fase === 'feito') && (
        <div className="ent-avaliacao">
          <p>Você respondeu em <strong>{formatClock(segundos)}</strong>.</p>
          <fieldset className="confidence ent-criterios" disabled={fase === 'feito'}>
            <legend>Autoavaliação</legend>
            {(Object.keys(ROTULOS_CRITERIOS) as (keyof Criterios)[]).map((k) => (
              <label key={k} className={k === 'tempo' ? 'ent-check auto' : 'ent-check'}>
                <input type="checkbox" checked={criterios[k]} disabled={k === 'tempo'}
                  onChange={(e) => setCriterios({ ...criterios, [k]: e.target.checked })} />
                <span>{ROTULOS_CRITERIOS[k]}{k === 'tempo' && <span className="muted"> (pelo cronômetro)</span>}</span>
              </label>
            ))}
          </fieldset>
          <div className="hint"><strong>O que quem entrevista quer ouvir:</strong> {pergunta.dica}</div>
          {fase === 'avaliar' ? (
            <div className="actions"><button type="button" className="primary" onClick={guardar}>Guardar avaliação</button></div>
          ) : (
            <>
              <p className={todosMarcados(criterios) ? 'ok' : 'muted'} role="status">
                {todosMarcados(criterios) ? 'Resposta completa. Anotado no seu histórico.' : 'Anotado no seu histórico. Tente de novo com o que faltou.'}
              </p>
              <div className="actions">
                {doPlano?.id === pergunta.id && <a className="button primary" href="#/">Voltar à Sessão de hoje</a>}
                <button type="button" className={doPlano?.id === pergunta.id ? undefined : 'primary'} onClick={() => nova([])}>Próxima pergunta</button>
                <button type="button" onClick={() => { setFase('pronto'); setEsgotou(false); }}>Repetir esta</button>
              </div>
            </>
          )}
        </div>
      )}

      <section className="ent-apoio">
        <h3>História sugerida</h3>
        {sugestao ? (
          <details>
            <summary><strong>{sugestao.titulo}</strong> <span className="tag">{modeloStar(sugestao.tema)?.tema ?? sugestao.tema}</span></summary>
            <ResumoHistoria h={sugestao} />
          </details>
        ) : (
          <p className="muted">Você ainda não tem histórias para apoiar a resposta.{' '}
            <button type="button" className="ghost" onClick={irParaHistorias}>Escrever uma história</button></p>
        )}
      </section>
    </div>
  );
}

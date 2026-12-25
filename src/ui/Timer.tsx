import { useEffect, useMemo, useRef, useState } from 'react';
import { safeStorage } from '../progress/store';
import { formatClock, remainingSeconds } from './logic';
import { lerTempoEnigmas, limiteAjustado } from './tempoEnigmas';

interface Props {
  /** Limite em segundos. */
  segundos: number;
  /** Chamado uma vez, quando o tempo acaba. */
  onExpire: () => void;
  /** Congela o cronômetro (ex.: depois de responder). */
  parado?: boolean;
  /** Aplica a escolha "Tempo dos enigmas" do Perfil (padrão). false onde o tempo faz parte do treino. */
  ajustavel?: boolean;
}

/** Cronômetro regressivo reutilizável (modo cronometrado e, depois, simulados da Trilha de Seleção). */
export function Timer({ segundos: base, onExpire, parado = false, ajustavel = true }: Props) {
  const limite = useMemo(() => (ajustavel ? limiteAjustado(base, lerTempoEnigmas(safeStorage())) : base), [base, ajustavel]);
  const segundos = limite ?? 0;
  const inicio = useRef(Date.now());
  const expirou = useRef(false);
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;
  const [resta, setResta] = useState(segundos);

  useEffect(() => {
    if (parado || limite === null) return;
    const tick = () => {
      const r = remainingSeconds(inicio.current, Date.now(), segundos);
      setResta(r);
      if (r === 0 && !expirou.current) { expirou.current = true; expireRef.current(); }
    };
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [segundos, parado, limite]);

  if (limite === null) return <p className="timer muted">⏱ Sem limite de tempo (escolha do Perfil)</p>;

  const pouco = resta <= Math.min(10, Math.ceil(segundos / 4));
  return (
    <p className={pouco ? 'timer low' : 'timer'} role="timer" aria-label={`Tempo restante: ${formatClock(resta)}`}>
      ⏱ {formatClock(resta)}
    </p>
  );
}

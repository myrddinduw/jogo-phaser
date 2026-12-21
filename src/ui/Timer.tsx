import { useEffect, useRef, useState } from 'react';
import { formatClock, remainingSeconds } from './logic';

interface Props {
  /** Limite em segundos. */
  segundos: number;
  /** Chamado uma vez, quando o tempo acaba. */
  onExpire: () => void;
  /** Congela o cronômetro (ex.: depois de responder). */
  parado?: boolean;
}

/** Cronômetro regressivo reutilizável (modo cronometrado e, depois, simulados da Trilha de Seleção). */
export function Timer({ segundos, onExpire, parado = false }: Props) {
  const inicio = useRef(Date.now());
  const expirou = useRef(false);
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;
  const [resta, setResta] = useState(segundos);

  useEffect(() => {
    if (parado) return;
    const tick = () => {
      const r = remainingSeconds(inicio.current, Date.now(), segundos);
      setResta(r);
      if (r === 0 && !expirou.current) { expirou.current = true; expireRef.current(); }
    };
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [segundos, parado]);

  const pouco = resta <= Math.min(10, Math.ceil(segundos / 4));
  return (
    <p className={pouco ? 'timer low' : 'timer'} role="timer" aria-label={`Tempo restante: ${formatClock(resta)}`}>
      ⏱ {formatClock(resta)}
    </p>
  );
}

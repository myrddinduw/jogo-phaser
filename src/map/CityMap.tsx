import { useEffect, useRef, useState } from 'react';
import { allCases, casesOfDistrict } from '../content/index';
import { consolidatedDistricts, isDistrictUnlocked, type Progress } from '../progress/model';
import { safeStorage } from '../progress/store';
import type { MapState } from './CityScene';
import { DISTRICTS } from './districts';
import { montarMapa } from './mapaJogo';
import { animacaoLigada, guardarPreferenciaAnimacao, lerPreferenciaAnimacao, type PrefAnimacao } from './mapaLaco';

const REDUZIR = '(prefers-reduced-motion: reduce)';

function usePrefereMenosMovimento(): boolean {
  const [reduz, setReduz] = useState(() => typeof matchMedia === 'function' && matchMedia(REDUZIR).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(REDUZIR);
    const on = () => setReduz(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduz;
}

/** Mapa da cidade (Phaser). Carregado sob demanda, só no modo completo. */
export default function CityMap({ progress }: { progress: Progress }) {
  const host = useRef<HTMLDivElement>(null);
  const reduz = usePrefereMenosMovimento();
  const [pref, setPref] = useState<PrefAnimacao | null>(() => lerPreferenciaAnimacao(safeStorage()));
  const animar = animacaoLigada(reduz, pref);
  const cases = allCases();
  const unlocked = DISTRICTS.filter((d) => isDistrictUnlocked(d.numero, progress, cases)).map((d) => d.numero);
  const done = DISTRICTS.filter((d) => { const cs = casesOfDistrict(d.numero); return cs.length > 0 && cs.every((c) => progress.records[c.id]?.solved); }).map((d) => d.numero);
  const consolidated = [...consolidatedDistricts(progress, cases)];
  const key = `${unlocked.join(',')}|${done.join(',')}|${consolidated.join(',')}|${animar}`;

  useEffect(() => {
    const el = host.current!;
    const state: MapState = {
      unlocked: new Set(unlocked), done: new Set(done), consolidated: new Set(consolidated), animar,
      onPick: (n) => document.getElementById(`distrito-${n}`)?.scrollIntoView({ behavior: animar ? 'smooth' : 'auto' }),
      onPredio: (href) => { location.hash = href; },
    };
    const ctl = montarMapa(el, state, animar);
    // Fora da vista (rolado até a lista), o laço dorme.
    const io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((es) => { for (const e of es) ctl.setVisivel(e.isIntersecting); })
      : null;
    io?.observe(el);
    return () => { io?.disconnect(); ctl.desmontar(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const alternar = () => {
    const nova: PrefAnimacao = animar ? 'pausado' : 'animado';
    guardarPreferenciaAnimacao(nova, safeStorage());
    setPref(nova);
  };

  return (
    <div className="map-bloco">
      <div className="map" ref={host} role="img"
        aria-label="Mapa da cidade de Aurora. Os links abaixo do mapa levam aos mesmos distritos e ao Centro de Seleção." />
      <div className="map-rodape">
        <p className="muted">Os links abaixo do mapa levam aos mesmos lugares.</p>
        <button type="button" className="ghost" onClick={alternar}>
          {animar ? '⏸ Pausar a animação' : '▶ Animar o mapa'}
        </button>
      </div>
    </div>
  );
}

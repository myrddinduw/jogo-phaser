import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { allCases, casesOfDistrict } from '../content/index';
import { consolidatedDistricts, isDistrictUnlocked, type Progress } from '../progress/model';
import { CityScene, type MapState } from './CityScene';
import { DISTRICTS } from './districts';

/** Mapa da cidade (Phaser). Carregado sob demanda, só no modo completo. */
export default function CityMap({ progress }: { progress: Progress }) {
  const host = useRef<HTMLDivElement>(null);
  const cases = allCases();
  const unlocked = DISTRICTS.filter((d) => isDistrictUnlocked(d.numero, progress, cases)).map((d) => d.numero);
  const done = DISTRICTS.filter((d) => { const cs = casesOfDistrict(d.numero); return cs.length > 0 && cs.every((c) => progress.records[c.id]?.solved); }).map((d) => d.numero);
  const consolidated = [...consolidatedDistricts(progress, cases)];
  const key = `${unlocked.join(',')}|${done.join(',')}|${consolidated.join(',')}`;

  useEffect(() => {
    const state: MapState = {
      unlocked: new Set(unlocked), done: new Set(done), consolidated: new Set(consolidated),
      onPick: (n) => document.getElementById(`distrito-${n}`)?.scrollIntoView({ behavior: 'smooth' }),
      onPredio: (href) => { location.hash = href; },
    };
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: host.current!, backgroundColor: '#1b1e2b',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY, width: 960, height: 540 },
      callbacks: { preBoot: (g) => g.registry.set('state', state) },
      scene: [CityScene],
    });
    return () => game.destroy(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div className="map" ref={host} aria-label="Mapa da cidade de Aurora" />;
}

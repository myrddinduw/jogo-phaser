import { useState } from 'react';
import { safeStorage } from '../progress/store';
import { guardarTempoEnigmas, lerTempoEnigmas, OPCOES_TEMPO, type TempoEnigmas } from './tempoEnigmas';

/** Bloco do Perfil: tempo dos enigmas cronometrados (WCAG 2.2.1). Vale a partir do próximo enigma aberto. */
export function TempoEnigmasOpcao() {
  const [tempo, setTempo] = useState<TempoEnigmas>(() => lerTempoEnigmas(safeStorage()));
  return (
    <section className="tempo-enigmas">
      <h2 id="tempo-enigmas-titulo">Tempo dos enigmas</h2>
      <p className="muted">Os enigmas de lógica têm cronômetro (90 s no Distrito 1). Se o tempo atrapalha, aumente ou desligue.</p>
      <div role="radiogroup" aria-labelledby="tempo-enigmas-titulo">
        {OPCOES_TEMPO.map((o) => (
          <label key={o.id} className="radio">
            <input type="radio" name="tempo-enigmas" checked={tempo === o.id}
              onChange={() => { guardarTempoEnigmas(o.id, safeStorage()); setTempo(o.id); }} />
            {o.rotulo}
          </label>
        ))}
      </div>
    </section>
  );
}

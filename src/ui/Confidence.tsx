import { ROTULOS_CONFIANCA, type Confianca } from '../progress/model';

interface Props { value: Confianca | undefined; onChange: (c: Confianca) => void }

/** "Quanta certeza você tem?" antes de confirmar (calibração). */
export function Confidence({ value, onChange }: Props) {
  return (
    <fieldset className="confidence">
      <legend>Quanta certeza você tem?</legend>
      {ROTULOS_CONFIANCA.map((r, i) => (
        <button key={r} type="button" className={value === i ? 'chip on' : 'chip'} aria-pressed={value === i}
          onClick={() => onChange(i as Confianca)}>{r}</button>
      ))}
    </fieldset>
  );
}

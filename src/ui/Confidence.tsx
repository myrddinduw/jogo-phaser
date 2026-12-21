import { ROTULOS_CONFIANCA, type Confianca } from '../progress/model';

interface Props { value: Confianca | undefined; onChange: (c: Confianca) => void }

/** "Quão certa está a sua resposta?" antes de confirmar (calibração). */
export function Confidence({ value, onChange }: Props) {
  return (
    <fieldset className="confidence">
      <legend>Quão certa está a sua resposta?</legend>
      {ROTULOS_CONFIANCA.map((r, i) => (
        <button key={r} type="button" className={value === i ? 'chip on' : 'chip'} aria-pressed={value === i}
          onClick={() => onChange(i as Confianca)}>{r}</button>
      ))}
    </fieldset>
  );
}

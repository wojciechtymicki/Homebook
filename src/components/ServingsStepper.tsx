import { clampServings } from '../lib/shopping'

export default function ServingsStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper" role="group" aria-label="Servings">
      <button type="button" className="btn small" onClick={() => onChange(clampServings(value - 1))} disabled={value <= 1} aria-label="Fewer servings">
        −
      </button>
      <span>
        <strong>{value}</strong> {value === 1 ? 'serving' : 'servings'}
      </span>
      <button type="button" className="btn small" onClick={() => onChange(clampServings(value + 1))} disabled={value >= 99} aria-label="More servings">
        +
      </button>
    </div>
  )
}

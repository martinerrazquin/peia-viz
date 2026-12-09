import { Math as TeX } from '../math/Math'

interface RangeSliderProps {
  id: string
  /** Símbolo visible (LaTeX). */
  symbolTex: string
  /** Nombre accesible (p. ej. «Desvío estándar σ»). */
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  format: (value: number) => string
}

function decimalsOf(step: number): number {
  const s = String(step)
  return s.includes('.') ? (s.split('.')[1]?.length ?? 0) : 0
}

/**
 * Slider nativo (accesible por teclado) con símbolo y valor visibles. El cambio
 * es inmediato, también durante el arrastre.
 */
export function RangeSlider({ id, symbolTex, label, value, min, max, step, onChange, format }: RangeSliderProps) {
  const decimals = decimalsOf(step)
  return (
    <div className="range-slider">
      <label htmlFor={id} className="range-slider-label">
        <TeX tex={symbolTex} />
        <span className="visually-hidden">{label}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        onChange={(e) => onChange(Number(Number(e.currentTarget.value).toFixed(decimals)))}
      />
      <output htmlFor={id} className="range-slider-value tabular">
        {format(value)}
      </output>
    </div>
  )
}

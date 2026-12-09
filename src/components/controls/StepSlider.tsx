import { Math as TeX } from '../math/Math'

interface StepSliderProps {
  id: string
  symbolTex: string
  label: string
  /** Valores permitidos, en orden creciente. */
  values: readonly number[]
  value: number
  onChange: (value: number) => void
  format: (value: number) => string
}

/** Slider sobre una lista de valores discretos (p. ej. tamaños muestrales). */
export function StepSlider({ id, symbolTex, label, values, value, onChange, format }: StepSliderProps) {
  const index = Math.max(0, values.indexOf(value))
  return (
    <div className="range-slider">
      <label htmlFor={id} className="range-slider-label">
        <TeX tex={symbolTex} />
        <span className="visually-hidden">{label}</span>
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={values.length - 1}
        step={1}
        value={index}
        aria-valuetext={format(value)}
        onChange={(e) => onChange(values[Number(e.currentTarget.value)] as number)}
      />
      <output htmlFor={id} className="range-slider-value tabular">
        {format(value)}
      </output>
    </div>
  )
}

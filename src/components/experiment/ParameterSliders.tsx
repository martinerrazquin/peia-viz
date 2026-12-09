import { RangeSlider } from '../controls/RangeSlider'
import { type PopulationModel, withModel } from '../../core/distributions/registry'
import { formatNumber } from '../../core/format/number'

interface ParameterSlidersProps {
  model: PopulationModel
  /** Prefijo de los id (varias poblaciones en una misma vista). */
  idPrefix?: string
  onChange: (id: string, value: number) => void
  /** Rango más estrecho que el de la definición, por parámetro (p. ej. p ∈ [0,01; 0,99]). */
  limits?: Readonly<Record<string, ParameterLimits>>
}

export interface ParameterLimits {
  readonly min: number
  readonly max: number
}

/** Sliders de los parámetros de una población, construidos desde su definición. */
export function ParameterSliders({ model, idPrefix = 'param', onChange, limits }: ParameterSlidersProps) {
  return withModel(model, (d, params) => (
    <>
      {d.parameters.map((p) => (
        <RangeSlider
          key={p.id}
          id={`${idPrefix}-${p.id}`}
          symbolTex={p.symbolTex}
          label={p.label}
          value={params[p.id] as number}
          min={limits?.[p.id]?.min ?? p.min}
          max={limits?.[p.id]?.max ?? p.max}
          step={p.step}
          format={(v) => formatNumber(v)}
          onChange={(v) => onChange(p.id, v)}
        />
      ))}
    </>
  ))
}

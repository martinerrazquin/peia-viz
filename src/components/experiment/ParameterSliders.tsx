import { RangeSlider } from '../controls/RangeSlider'
import { type PopulationModel, withModel } from '../../core/distributions/registry'
import { formatNumber } from '../../core/format/number'

interface ParameterSlidersProps {
  model: PopulationModel
  /** Prefijo de los id (varias poblaciones en una misma vista). */
  idPrefix?: string
  onChange: (id: string, value: number) => void
}

/** Sliders de los parámetros de una población, construidos desde su definición. */
export function ParameterSliders({ model, idPrefix = 'param', onChange }: ParameterSlidersProps) {
  return withModel(model, (d, params) => (
    <>
      {d.parameters.map((p) => (
        <RangeSlider
          key={p.id}
          id={`${idPrefix}-${p.id}`}
          symbolTex={p.symbolTex}
          label={p.label}
          value={params[p.id] as number}
          min={p.min}
          max={p.max}
          step={p.step}
          format={(v) => formatNumber(v)}
          onChange={(v) => onChange(p.id, v)}
        />
      ))}
    </>
  ))
}

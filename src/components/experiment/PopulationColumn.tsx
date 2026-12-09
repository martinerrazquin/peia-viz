/**
 * Una columna de un experimento con dos poblaciones (VIS-03, VIS-05):
 * población k con sus parámetros y su gráfico, y su muestra con nₖ.
 */
import { StepSlider } from '../controls/StepSlider'
import { Math as TeX } from '../math/Math'
import { type PopulationModel, withModel } from '../../core/distributions/registry'
import { mean } from '../../core/estimators/statistics'
import { formatInteger } from '../../core/format/number'
import type { Domain } from '../../core/plotting/domains'
import { ParameterSliders } from './ParameterSliders'
import { PopulationPlot } from './PopulationPlot'
import { SamplePlot } from './SamplePlot'
import { sampleSizesFor } from './sampleSizes'

export interface PopulationColumnProps {
  /** Número de población: 1 o 2. */
  k: 1 | 2
  columnRef: React.Ref<HTMLDivElement>
  populationRef: React.Ref<HTMLDivElement>
  sampleRef: React.Ref<HTMLDivElement>
  model: PopulationModel
  limits?: Readonly<Record<string, { min: number; max: number }>>
  onParam: (id: string, value: number) => void
  n: number
  minN: number
  onN: (n: number) => void
  domain: Domain
  /** Tope vertical común a las dos poblaciones. */
  yTop: number
  width: number
  populationHeight: number
  sampleHeight: number
  discrete: boolean
  observations: readonly number[]
  /** Símbolo de la estimación marcada en la muestra (x̄₁, p̂₂…). */
  estimateSymbol: string
  emptyMessage?: string
}

export function PopulationColumn(props: PopulationColumnProps) {
  const { k, model, n, domain, width, observations } = props
  const tex = withModel(model, (d, p) => d.texWithValues(p)).replace(/^X /, `X_${k} `)
  return (
    <div className="population-column" ref={props.columnRef}>
      <section className="stage" aria-labelledby={`stage-population-${k}`}>
        <div className="stage-head">
          <h2 id={`stage-population-${k}`}>Población {k}</h2>
          <span className="stage-formula">
            <TeX tex={tex} />
          </span>
        </div>
        <div className="stage-controls column-controls">
          <ParameterSliders model={model} idPrefix={`param${k}`} population={k} limits={props.limits} onChange={props.onParam} />
        </div>
        <div ref={props.populationRef}>
          <PopulationPlot
            model={model}
            domain={domain}
            yTop={props.yTop}
            width={width}
            height={props.populationHeight}
            title={`Población ${k}`}
          />
        </div>
      </section>
      <section className="stage" aria-labelledby={`stage-sample-${k}`}>
        <div className="stage-head">
          <h2 id={`stage-sample-${k}`}>Muestra {k}</h2>
          <div className="stage-controls">
            <StepSlider
              id={`sample-size-${k}`}
              symbolTex={`n_${k}`}
              label={`Tamaño de la muestra ${k}`}
              values={sampleSizesFor(props.minN)}
              value={n}
              format={(v) => formatInteger(v)}
              onChange={props.onN}
            />
          </div>
        </div>
        <div ref={props.sampleRef}>
          <SamplePlot
            domain={domain}
            observations={observations}
            discrete={props.discrete}
            width={width}
            height={props.sampleHeight}
            estimateMarker={observations.length > 0 ? { value: mean(observations), label: props.estimateSymbol } : null}
            emptyMessage={props.emptyMessage}
            title={`Muestra ${k}`}
          />
        </div>
      </section>
    </div>
  )
}

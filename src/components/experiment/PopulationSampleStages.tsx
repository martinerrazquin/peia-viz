import type { Ref } from 'react'
import { StepSlider } from '../controls/StepSlider'
import { Math as TeX } from '../math/Math'
import { type PopulationModel, withModel } from '../../core/distributions/registry'
import { formatInteger } from '../../core/format/number'
import type { Domain } from '../../core/plotting/domains'
import { type ParameterLimits, ParameterSliders } from './ParameterSliders'
import { PopulationPlot } from './PopulationPlot'
import { MAX_ANIMATED_OBSERVATIONS } from './runner'
import { SamplePlot } from './SamplePlot'
import { sampleSizesFor } from './sampleSizes'

interface PopulationSampleStagesProps {
  model: PopulationModel
  domain: Domain
  width: number
  populationHeight: number
  sampleHeight: number
  populationRef?: Ref<HTMLDivElement>
  sampleRef?: Ref<HTMLDivElement>
  onParam: (id: string, value: number) => void
  limits?: Readonly<Record<string, ParameterLimits>>
  n: number
  minN: number
  onN: (n: number) => void
  sampleSizeNotice?: string | null
  observations: readonly number[]
  discrete: boolean
  /** Marca sobre la muestra (x̄, p̂…), sólo si tiene las mismas unidades que X. */
  estimateMarker?: { value: number; label: string } | null
  emptyMessage?: string
  /** Aclara que la animación muestra 40 observaciones cuando n es mayor. */
  showAnimationCaption: boolean
}

/** Etapas 1 y 2 de las vistas de una población: población con sus parámetros y muestra actual con su n. */
export function PopulationSampleStages(props: PopulationSampleStagesProps) {
  const { model, domain, width, n } = props
  return (
    <>
      <section className="stage" aria-labelledby="stage-population">
        <div className="stage-head">
          <h2 id="stage-population">Población</h2>
          <span className="stage-formula">
            <TeX tex={withModel(model, (d, p) => d.texWithValues(p))} />
          </span>
          <div className="stage-controls">
            <ParameterSliders model={model} onChange={props.onParam} limits={props.limits} />
          </div>
        </div>
        <div ref={props.populationRef}>
          <PopulationPlot model={model} domain={domain} width={width} height={props.populationHeight} />
        </div>
      </section>

      <section className="stage" aria-labelledby="stage-sample">
        <div className="stage-head">
          <h2 id="stage-sample">Muestra actual</h2>
          <div className="stage-controls">
            <StepSlider
              id="sample-size"
              symbolTex="n"
              label="Tamaño muestral n"
              values={sampleSizesFor(props.minN)}
              value={n}
              format={(v) => formatInteger(v)}
              onChange={props.onN}
            />
            {props.sampleSizeNotice && <span className="control-hint">{props.sampleSizeNotice}</span>}
          </div>
        </div>
        <div ref={props.sampleRef}>
          <SamplePlot
            domain={domain}
            observations={props.observations}
            discrete={props.discrete}
            width={width}
            height={props.sampleHeight}
            estimateMarker={props.estimateMarker}
            emptyMessage={props.emptyMessage}
          />
        </div>
        {props.showAnimationCaption && n > MAX_ANIMATED_OBSERVATIONS && (
          <p className="plot-caption">
            La animación muestra {MAX_ANIMATED_OBSERVATIONS} de las {formatInteger(n)} observaciones; el resto se
            incorpora sin animar. El cálculo usa siempre las {formatInteger(n)}.
          </p>
        )}
      </section>
    </>
  )
}

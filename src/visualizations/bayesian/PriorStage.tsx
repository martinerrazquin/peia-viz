import type { Dispatch } from 'react'
import { RangeSlider } from '../../components/controls/RangeSlider'
import { Math as TeX } from '../../components/math/Math'
import type { BayesFamily, ConjugateModel } from '../../core/bayes/conjugate'
import { distributionTex } from '../../core/bayes/describe'
import { formatNumber } from '../../core/format/number'
import { PRIOR_SPECS } from './config'
import { priorWeightText } from './formulas'
import { activePreset, type Hyperparameters, type UpdateAction } from './state'
import { PARAMETER_SYMBOL } from './texts'

interface PriorStageProps {
  family: BayesFamily
  hyper: Hyperparameters
  model: ConjugateModel
  dispatch: Dispatch<UpdateAction>
}

/** Prior: hiperparámetros, presets y cuántas observaciones previas vale. Común a las dos pestañas. */
export function PriorStage({ family, hyper, model, dispatch }: PriorStageProps) {
  const spec = PRIOR_SPECS[family]
  const preset = activePreset(family, hyper)
  return (
    <section className="stage stage-prior" aria-labelledby="stage-prior">
      <div className="stage-head">
        <h2 id="stage-prior">Prior</h2>
        <span className="stage-formula">
          <TeX tex={`${PARAMETER_SYMBOL[family].tex} \\sim ${distributionTex(model.prior)}`} />
        </span>
        <div className="stage-controls">
          {spec.hyperparameters.map((h) => (
            <RangeSlider
              key={h.id}
              id={`prior-${h.id}`}
              symbolTex={h.symbolTex}
              label={h.label}
              value={hyper[h.id] as number}
              min={h.min}
              max={h.max}
              step={h.step}
              format={(v) => formatNumber(v)}
              onChange={(value) => dispatch({ type: 'hyper', id: h.id, value })}
            />
          ))}
        </div>
      </div>
      <div className="prior-row">
        <div className="prior-presets" role="group" aria-label="Priors predefinidas">
          {spec.presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className="button preset-button"
              aria-pressed={preset === p.id}
              onClick={() => dispatch({ type: 'preset', values: p.values })}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span className="control-hint">{priorWeightText(model)}</span>
      </div>
    </section>
  )
}

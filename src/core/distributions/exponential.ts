import { texNumber } from '../format/number'
import { exponentialPdf } from '../statistics/densities'
import type { DistributionDefinition } from './types'

export type ExponentialParams = {
  lambda: number
}

/** Probabilidad de cola que queda fuera de la ventana visible sugerida. */
const VISIBLE_TAIL = 1e-3

export const exponential: DistributionDefinition<ExponentialParams> = {
  id: 'exponential',
  name: 'Exponencial',
  measure: 'pdf',
  parameters: [
    {
      id: 'lambda',
      label: 'Tasa λ',
      symbolTex: '\\lambda',
      default: 1,
      min: 0.1,
      max: 5,
      step: 0.1,
      isValid: (v) => v > 0,
    },
  ],
  support: () => ({ type: 'interval', lower: 0, upper: Infinity }),
  density: ({ lambda }, x) => exponentialPdf(x, lambda),
  // Transformada inversa −log(1 − u)/λ con u ∈ [0, 1): nunca evalúa log(0). Una uniforme por observación.
  sampleOne: ({ lambda }, rng) => -Math.log1p(-rng()) / lambda,
  texSymbolic: 'X \\sim \\operatorname{Exp}(\\lambda)',
  texWithValues: ({ lambda }) => `X \\sim \\operatorname{Exp}(${texNumber(lambda)})`,
  // Ventana finita [0, q₀,₉₉₉]; el soporte sigue siendo [0, ∞).
  suggestedRange: ({ lambda }) => [0, -Math.log(VISIBLE_TAIL) / lambda],
}

import { texNumber } from '../format/number'
import type { DistributionDefinition } from './types'

export type BernoulliParams = {
  p: number
}

export const bernoulli: DistributionDefinition<BernoulliParams> = {
  id: 'bernoulli',
  name: 'Bernoulli',
  measure: 'pmf',
  parameters: [
    {
      id: 'p',
      label: 'Probabilidad de éxito p',
      symbolTex: 'p',
      default: 0.3,
      min: 0,
      max: 1,
      step: 0.01,
      isValid: (v) => v >= 0 && v <= 1,
    },
  ],
  support: () => ({ type: 'points', points: [0, 1] }),
  // Sin potencias 0^0: las dos masas se dan explícitamente.
  density: ({ p }, x) => (x === 1 ? p : x === 0 ? 1 - p : 0),
  sampleOne: ({ p }, rng) => (rng() < p ? 1 : 0),
  texSymbolic: 'X \\sim \\operatorname{Bernoulli}(p)',
  texWithValues: ({ p }) => `X \\sim \\operatorname{Bernoulli}(${texNumber(p)})`,
  suggestedRange: () => [0, 1],
}

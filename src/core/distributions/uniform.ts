import { texNumber } from '../format/number'
import type { DistributionDefinition } from './types'

export type UniformParams = {
  theta: number
}

export const uniform: DistributionDefinition<UniformParams> = {
  id: 'uniform',
  name: 'Uniforme',
  measure: 'pdf',
  parameters: [
    {
      id: 'theta',
      label: 'Extremo superior θ',
      symbolTex: '\\theta',
      default: 5,
      min: 0.5,
      max: 10,
      step: 0.1,
      isValid: (v) => v > 0,
    },
  ],
  support: ({ theta }) => ({ type: 'interval', lower: 0, upper: theta }),
  density: ({ theta }, x) => (x >= 0 && x <= theta ? 1 / theta : 0),
  // Transformada inversa: θ·U con U ~ U[0, 1).
  sampleOne: ({ theta }, rng) => theta * rng(),
  texSymbolic: 'X \\sim \\mathcal{U}(0,\\, \\theta)',
  texWithValues: ({ theta }) => `X \\sim \\mathcal{U}(0,\\, ${texNumber(theta)})`,
  suggestedRange: ({ theta }) => [0, theta],
}

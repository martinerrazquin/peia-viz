import { texNumber } from '../format/number'
import { normalPdf } from '../statistics/densities'
import type { DistributionDefinition } from './types'

export type NormalParams = {
  mu: number
  sigma: number
}

/**
 * Normal estándar por Box–Muller. Usa 1 − u ∈ (0, 1] para evitar log(0).
 * Consume exactamente dos uniformes por observación (la segunda normal del
 * par se descarta) para que el consumo de la fuente sea predecible.
 */
export function standardNormal(rng: () => number): number {
  const u1 = 1 - rng()
  const u2 = rng()
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
}

export const normal: DistributionDefinition<NormalParams> = {
  id: 'normal',
  name: 'Normal',
  measure: 'pdf',
  parameters: [
    {
      id: 'mu',
      label: 'Media μ',
      symbolTex: '\\mu',
      default: 0,
      min: -10,
      max: 10,
      step: 0.1,
      isValid: (v) => Number.isFinite(v),
    },
    {
      id: 'sigma',
      label: 'Desvío estándar σ',
      symbolTex: '\\sigma',
      default: 2,
      min: 0.1,
      max: 5,
      step: 0.1,
      isValid: (v) => v > 0,
    },
  ],
  support: () => ({ type: 'interval', lower: -Infinity, upper: Infinity }),
  density: ({ mu, sigma }, x) => normalPdf(x, mu, sigma * sigma),
  sampleOne: ({ mu, sigma }, rng) => mu + sigma * standardNormal(rng),
  texSymbolic: 'X \\sim \\mathcal{N}(\\mu,\\, \\sigma^2)',
  texWithValues: ({ mu, sigma }) =>
    `X \\sim \\mathcal{N}(${texNumber(mu)},\\, ${texNumber(sigma * sigma)})`,
  suggestedRange: ({ mu, sigma }) => [mu - 4 * sigma, mu + 4 * sigma],
}

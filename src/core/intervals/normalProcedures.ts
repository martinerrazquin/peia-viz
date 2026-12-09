/**
 * Intervalos para una población normal N(μ, σ²). Los tres tienen cobertura
 * exacta 1 − α porque se construyen invirtiendo un pivote con distribución
 * conocida:
 *
 * - μ con σ conocida:  (X̄ − μ)/(σ/√n) ~ N(0, 1)
 * - μ con σ desconocida: (X̄ − μ)/(S/√n) ~ t_{n−1}
 * - σ²: (n − 1)S²/σ² ~ χ²_{n−1}
 */
import { centeredSumOfSquares, mean } from '../estimators/statistics'
import { chiSquareQuantile, chiSquareUpperQuantile } from '../statistics/chiSquare'
import { standardNormalUpperQuantile } from '../statistics/normalDistribution'
import { studentTUpperQuantile } from '../statistics/studentT'
import { type IntervalProcedure, requirePreparation } from './types'

/** Estadísticos suficientes de una muestra normal. */
export interface NormalSummary {
  /** x̄ */
  readonly mean: number
  /** s² = Σ(xᵢ − x̄)²/(n − 1); NaN si n = 1. */
  readonly variance: number
}

export function summarizeNormal(sample: readonly number[]): NormalSummary {
  const n = sample.length
  return {
    mean: mean(sample),
    variance: n >= 2 ? centeredSumOfSquares(sample) / (n - 1) : NaN,
  }
}

type NormalProcedure = IntervalProcedure<'normal', NormalSummary>

/** x̄ ± z_{1−α/2}·σ/√n */
export const zMeanKnownSigma: NormalProcedure = {
  id: 'z-mean',
  family: 'normal',
  target: 'mu',
  label: 'Media μ con σ conocida (z)',
  minN: 1,
  exactCoverage: true,
  summarize: summarizeNormal,
  estimate: (stats) => stats.mean,
  estimateSymbol: 'x̄',
  prepare(params, n, alpha) {
    requirePreparation(zMeanKnownSigma, n, alpha)
    const z = standardNormalUpperQuantile(alpha / 2)
    const margin = (z * params.sigma) / Math.sqrt(n)
    return {
      alpha,
      n,
      critical: { kind: 'z', z },
      fixedWidth: 2 * margin,
      compute: (stats) => ({ lower: stats.mean - margin, upper: stats.mean + margin }),
    }
  },
}

/** x̄ ± t_{n−1; 1−α/2}·s/√n */
export const tMeanUnknownSigma: NormalProcedure = {
  id: 't-mean',
  family: 'normal',
  target: 'mu',
  label: 'Media μ con σ desconocida (t)',
  minN: 2,
  exactCoverage: true,
  summarize: summarizeNormal,
  estimate: (stats) => stats.mean,
  estimateSymbol: 'x̄',
  prepare(_params, n, alpha) {
    requirePreparation(tMeanUnknownSigma, n, alpha)
    const df = n - 1
    const t = studentTUpperQuantile(alpha / 2, df)
    const factor = t / Math.sqrt(n)
    return {
      alpha,
      n,
      critical: { kind: 't', t, df },
      fixedWidth: null,
      compute: (stats) => {
        const margin = factor * Math.sqrt(stats.variance)
        return { lower: stats.mean - margin, upper: stats.mean + margin }
      },
    }
  },
}

/** [(n − 1)s²/χ²_{n−1; 1−α/2},  (n − 1)s²/χ²_{n−1; α/2}] */
export const chiSquareVariance: NormalProcedure = {
  id: 'chi2-variance',
  family: 'normal',
  target: 'sigma2',
  label: 'Varianza σ² (χ²)',
  minN: 2,
  exactCoverage: true,
  summarize: summarizeNormal,
  estimate: (stats) => stats.variance,
  estimateSymbol: 's²',
  prepare(_params, n, alpha) {
    requirePreparation(chiSquareVariance, n, alpha)
    const df = n - 1
    const lower = chiSquareQuantile(alpha / 2, df)
    const upper = chiSquareUpperQuantile(alpha / 2, df)
    return {
      alpha,
      n,
      critical: { kind: 'chi2', lower, upper, df },
      fixedWidth: null,
      compute: (stats) => {
        const sumOfSquares = df * stats.variance
        return { lower: sumOfSquares / upper, upper: sumOfSquares / lower }
      },
    }
  },
}

export const normalProcedures: readonly NormalProcedure[] = [zMeanKnownSigma, tMeanUnknownSigma, chiSquareVariance]

/**
 * Tests para una población normal N(μ, σ²). Los tres tienen nivel exacto α:
 *
 * - z para μ con σ conocida: Z = (X̄ − μ₀)/(σ/√n) ~ N(0, 1) bajo H₀.
 * - t para μ: T = (X̄ − μ₀)/(S/√n) ~ t_{n−1} bajo H₀.
 * - χ² para σ²: X² = (n − 1)S²/σ₀² ~ χ²_{n−1} bajo H₀.
 *
 * Probabilidad exacta de rechazar con los parámetros verdaderos (potencia):
 * - z: Z ~ N(δ, 1) con δ = (μ − μ₀)√n/σ, forma cerrada.
 * - t: T = (Z + δ)/√(W/k), W ~ χ²_k (t no central); se integra sobre W.
 * - χ²: X² = (σ²/σ₀²)·χ²_k, forma cerrada.
 */
import type { NormalParams } from '../distributions/normal'
import { type NormalSummary, summarizeNormal } from '../intervals/normalProcedures'
import { chiSquareCdf, chiSquareQuantile, chiSquareUpperTail } from '../statistics/chiSquare'
import { chiSquareExpectation } from '../statistics/expectations'
import { standardNormalCdf, standardNormalUpperQuantile, standardNormalUpperTail } from '../statistics/normalDistribution'
import { studentTUpperQuantile, studentTUpperTail } from '../statistics/studentT'
import {
  type Alternative,
  inRegion,
  type RejectionRegion,
  requireTestPreparation,
  type TestProcedure,
} from './types'

/** Región simétrica para un estadístico con distribución simétrica bajo H₀ (z, t). */
export function symmetricRegion(alternative: Alternative, upperQuantile: (q: number) => number, alpha: number): RejectionRegion {
  switch (alternative) {
    case 'two-sided': {
      const c = upperQuantile(alpha / 2)
      return { lower: -c, upper: c }
    }
    case 'greater':
      return { lower: null, upper: upperQuantile(alpha) }
    case 'less':
      return { lower: -upperQuantile(alpha), upper: null }
  }
}

/** p-valor con una distribución simétrica bajo H₀, dada su cola superior. */
export function symmetricPValue(alternative: Alternative, statistic: number, upperTail: (x: number) => number): number {
  switch (alternative) {
    case 'two-sided':
      return Math.min(1, 2 * upperTail(Math.abs(statistic)))
    case 'greater':
      return upperTail(statistic)
    case 'less':
      return upperTail(-statistic)
  }
}

/** P(rechazar) si el estadístico es N(δ, 1) (z, test score con n grande). */
export function normalRejectionProbability(region: RejectionRegion, delta: number): number {
  const below = region.lower === null ? 0 : standardNormalCdf(region.lower - delta)
  const above = region.upper === null ? 0 : standardNormalUpperTail(region.upper - delta)
  return below + above
}

type NormalTest = TestProcedure<'normal', NormalSummary>

function asNormal(truth: unknown): NormalParams {
  return truth as NormalParams
}

export const zTestMean: NormalTest = {
  id: 'z-test',
  family: 'normal',
  target: 'mu',
  label: 'Media μ con σ conocida (z)',
  minN: 1,
  levelKind: 'exact',
  statisticTex: 'Z',
  summarize: summarizeNormal,
  prepare(params, n, alpha, alternative, nullValue) {
    requireTestPreparation(zTestMean, n, alpha, nullValue)
    const se = params.sigma / Math.sqrt(n)
    const region = symmetricRegion(alternative, standardNormalUpperQuantile, alpha)
    const statistic = (stats: NormalSummary) => (stats.mean - nullValue) / se
    return {
      alpha,
      n,
      alternative,
      nullValue,
      nullDistribution: { kind: 'normal' },
      region,
      statistic,
      pValue: (stats) => symmetricPValue(alternative, statistic(stats), standardNormalUpperTail),
      rejects: (stats) => inRegion(region, statistic(stats)),
      rejectionProbability(truth) {
        const { mu, sigma } = asNormal(truth)
        return normalRejectionProbability(region, ((mu - nullValue) * Math.sqrt(n)) / sigma)
      },
    }
  },
}

/** Potencia del test t: E_W[P(Z + δ fuera de la región escalada por √(W/k))]. */
export function tRejectionProbability(region: RejectionRegion, k: number, delta: number): number {
  return chiSquareExpectation(k, (w) => {
    const scale = Math.sqrt(w / k)
    const below = region.lower === null ? 0 : standardNormalCdf(region.lower * scale - delta)
    const above = region.upper === null ? 0 : standardNormalUpperTail(region.upper * scale - delta)
    return below + above
  })
}

export const tTestMean: NormalTest = {
  id: 't-test',
  family: 'normal',
  target: 'mu',
  label: 'Media μ con σ desconocida (t)',
  minN: 2,
  levelKind: 'exact',
  statisticTex: 'T',
  summarize: summarizeNormal,
  prepare(_params, n, alpha, alternative, nullValue) {
    requireTestPreparation(tTestMean, n, alpha, nullValue)
    const df = n - 1
    const region = symmetricRegion(alternative, (q) => studentTUpperQuantile(q, df), alpha)
    const statistic = (stats: NormalSummary) => (stats.mean - nullValue) / Math.sqrt(stats.variance / n)
    return {
      alpha,
      n,
      alternative,
      nullValue,
      nullDistribution: { kind: 't', df },
      region,
      statistic,
      pValue: (stats) => symmetricPValue(alternative, statistic(stats), (x) => studentTUpperTail(x, df)),
      rejects: (stats) => inRegion(region, statistic(stats)),
      rejectionProbability(truth) {
        const { mu, sigma } = asNormal(truth)
        return tRejectionProbability(region, df, ((mu - nullValue) * Math.sqrt(n)) / sigma)
      },
    }
  },
}

export const chiSquareTestVariance: NormalTest = {
  id: 'chi2-test',
  family: 'normal',
  target: 'sigma2',
  label: 'Varianza σ² (χ²)',
  minN: 2,
  levelKind: 'exact',
  statisticTex: 'X^2',
  summarize: summarizeNormal,
  prepare(_params, n, alpha, alternative, nullValue) {
    requireTestPreparation(chiSquareTestVariance, n, alpha, nullValue)
    if (!(nullValue > 0)) throw new RangeError(`σ₀² debe ser positiva: ${nullValue}`)
    const df = n - 1
    const region: RejectionRegion =
      alternative === 'two-sided'
        ? { lower: chiSquareQuantile(alpha / 2, df), upper: chiSquareQuantile(1 - alpha / 2, df) }
        : alternative === 'greater'
          ? { lower: null, upper: chiSquareQuantile(1 - alpha, df) }
          : { lower: chiSquareQuantile(alpha, df), upper: null }
    const statistic = (stats: NormalSummary) => (df * stats.variance) / nullValue
    return {
      alpha,
      n,
      alternative,
      nullValue,
      nullDistribution: { kind: 'chi2', df },
      region,
      statistic,
      pValue(stats) {
        const x = statistic(stats)
        const lower = chiSquareCdf(x, df)
        const upper = chiSquareUpperTail(x, df)
        if (alternative === 'greater') return upper
        if (alternative === 'less') return lower
        return Math.min(1, 2 * Math.min(lower, upper))
      },
      rejects: (stats) => inRegion(region, statistic(stats)),
      rejectionProbability(truth) {
        // X² = (σ²/σ₀²)·χ²_k  ⇒  P(X² < c) = F(c·σ₀²/σ²).
        const { sigma } = asNormal(truth)
        const ratio = nullValue / (sigma * sigma)
        const below = region.lower === null ? 0 : chiSquareCdf(region.lower * ratio, df)
        const above = region.upper === null ? 0 : chiSquareUpperTail(region.upper * ratio, df)
        return below + above
      },
    }
  },
}

export const normalTests: readonly NormalTest[] = [zTestMean, tTestMean, chiSquareTestVariance]

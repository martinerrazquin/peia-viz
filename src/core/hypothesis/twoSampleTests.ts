/**
 * Tests para dos poblaciones independientes (VIS-05).
 *
 * - Welch para μ₁ − μ₂: T = (X̄₁ − X̄₂ − Δ₀)/√(S₁²/n₁ + S₂²/n₂), comparado con
 *   la t de Satterthwaite con ν̂ de la propia muestra (sin redondear). Su nivel
 *   es aproximado. Como el crítico depende de cada muestra, la región que se
 *   dibuja usa ν* (gl con las σ verdaderas) y es aproximada; las decisiones
 *   usan siempre el ν̂ de cada muestra.
 * - z combinado para p₁ − p₂ (H₀: p₁ = p₂): Z = (p̂₁ − p̂₂)/√(p̄(1 − p̄)(1/n₁ + 1/n₂)),
 *   con p̄ = (k₁ + k₂)/(n₁ + n₂). Nivel asintótico. Si p̄ ∈ {0, 1}, Z = 0.
 *
 * Probabilidad exacta de rechazar, sin simular:
 * - Welch: con Sᵢ² = σᵢ²Wᵢ/kᵢ, Wᵢ ~ χ²_{kᵢ} y Z ~ N(0, 1) independientes,
 *   T = (Z + d)·SE/ŜE con d = (Δ − Δ₀)/SE; se integra sobre (W₁, W₂).
 * - z combinado: suma doble sobre las dos binomiales.
 */
import type { BernoulliParams } from '../distributions/bernoulli'
import type { NormalParams } from '../distributions/normal'
import {
  chiSquarePairExpectation,
  satterthwaiteDegrees,
  summarizeTwoNormal,
  summarizeTwoProportion,
  type TwoNormalSummary,
  type TwoProportionSummary,
  welchStandardError,
} from '../intervals/twoSampleProcedures'
import type { LevelKind } from '../intervals/levels'
import { binomialPmf } from '../statistics/densities'
import { standardNormalCdf, standardNormalUpperQuantile, standardNormalUpperTail } from '../statistics/normalDistribution'
import { studentTUpperQuantileFunction, studentTUpperTail } from '../statistics/studentT'
import { symmetricPValue, symmetricRegion } from './normalTests'
import { type Alternative, inRegion, type NullDistribution, type RejectionRegion } from './types'

export type TwoSampleTestFamily = 'normal' | 'bernoulli'

interface ParamsOf {
  normal: NormalParams
  bernoulli: BernoulliParams
}

export interface PreparedTwoSampleTest<S> {
  readonly alpha: number
  readonly n1: number
  readonly n2: number
  readonly alternative: Alternative
  /** Δ₀ (0 en el combinado, que sólo admite H₀: p₁ = p₂). */
  readonly nullValue: number
  /** Distribución (aproximada) del estadístico bajo H₀, para dibujarla. */
  readonly nullDistribution: NullDistribution
  /** Región que se dibuja; si es aproximada, las decisiones no salen de ella. */
  readonly region: RejectionRegion
  readonly regionIsApproximate: boolean
  statistic(stats: S): number
  pValue(stats: S): number
  rejects(stats: S): boolean
  /** Probabilidad exacta de rechazar con los parámetros verdaderos: potencia, o tamaño real si H₀ es verdadera. */
  rejectionProbability(truth1: unknown, truth2: unknown): number
}

export interface TwoSampleTestProcedure<F extends TwoSampleTestFamily, S> {
  readonly id: string
  readonly family: F
  readonly label: string
  readonly minN: number
  readonly levelKind: LevelKind
  readonly statisticTex: string
  /** ¿H₀ admite un valor Δ₀ distinto de 0? */
  readonly hasNullValue: boolean
  summarize(sample1: readonly number[], sample2: readonly number[]): S
  trueDifference(params1: ParamsOf[F], params2: ParamsOf[F]): number
  /** `params1`, `params2`: parámetros verdaderos (Welch los usa para la región dibujada). */
  prepare(
    params1: ParamsOf[F],
    params2: ParamsOf[F],
    n1: number,
    n2: number,
    alpha: number,
    alternative: Alternative,
    nullValue: number,
  ): PreparedTwoSampleTest<S>
}

function requirePreparation(minN: number, n1: number, n2: number, alpha: number, nullValue: number): void {
  if (!Number.isInteger(n1) || !Number.isInteger(n2) || n1 < minN || n2 < minN)
    throw new RangeError(`n₁ y n₂ deben ser enteros ≥ ${minN}: ${n1}, ${n2}`)
  if (!(alpha > 0 && alpha < 1)) throw new RangeError(`α fuera de (0, 1): ${alpha}`)
  if (!Number.isFinite(nullValue)) throw new RangeError(`Δ₀ no finito: ${nullValue}`)
}

/** ¿Se rechaza con el estadístico t y el crítico de ν̂? */
function welchRejects(alternative: Alternative, t: number, nu: number, alpha: number): boolean {
  switch (alternative) {
    case 'two-sided':
      return Math.abs(t) > studentTUpperQuantileFunction(alpha / 2)(nu)
    case 'greater':
      return t > studentTUpperQuantileFunction(alpha)(nu)
    case 'less':
      return t < -studentTUpperQuantileFunction(alpha)(nu)
  }
}

/** P(Z + d cae en la región ±c·r), con Z ~ N(0, 1). */
function shiftedNormalRejection(alternative: Alternative, c: number, d: number): number {
  switch (alternative) {
    case 'two-sided':
      return standardNormalCdf(-c - d) + standardNormalUpperTail(c - d)
    case 'greater':
      return standardNormalUpperTail(c - d)
    case 'less':
      return standardNormalCdf(-c - d)
  }
}

/** Probabilidad exacta de rechazar del test de Welch (integral doble sobre las χ² de S₁² y S₂²). */
export function welchRejectionProbability(
  sigma1: number,
  n1: number,
  sigma2: number,
  n2: number,
  delta: number,
  alpha: number,
  alternative: Alternative,
): number {
  const k1 = n1 - 1
  const k2 = n2 - 1
  const se = Math.sqrt((sigma1 * sigma1) / n1 + (sigma2 * sigma2) / n2)
  const d = delta / se
  const critical = studentTUpperQuantileFunction(alternative === 'two-sided' ? alpha / 2 : alpha)
  return chiSquarePairExpectation(k1, k2, (w1, w2) => {
    const v1 = (sigma1 * sigma1 * w1) / k1
    const v2 = (sigma2 * sigma2 * w2) / k2
    const ratio = Math.sqrt(v1 / n1 + v2 / n2) / se
    return shiftedNormalRejection(alternative, critical(satterthwaiteDegrees(v1, n1, v2, n2)) * ratio, d)
  })
}

export const welchTest: TwoSampleTestProcedure<'normal', TwoNormalSummary> = {
  id: 'welch-test',
  family: 'normal',
  label: 'Diferencia de medias μ₁ − μ₂ (Welch)',
  minN: 2,
  levelKind: 'approximate',
  statisticTex: 'T',
  hasNullValue: true,
  summarize: summarizeTwoNormal,
  trueDifference: (p1, p2) => p1.mu - p2.mu,
  prepare(params1, params2, n1, n2, alpha, alternative, nullValue) {
    requirePreparation(welchTest.minN, n1, n2, alpha, nullValue)
    const nuStar = satterthwaiteDegrees(params1.sigma ** 2, n1, params2.sigma ** 2, n2)
    const statistic = (s: TwoNormalSummary) => (s.mean1 - s.mean2 - nullValue) / welchStandardError(s, n1, n2)
    const degrees = (s: TwoNormalSummary) => satterthwaiteDegrees(s.variance1, n1, s.variance2, n2)
    return {
      alpha,
      n1,
      n2,
      alternative,
      nullValue,
      nullDistribution: { kind: 't', df: nuStar },
      region: symmetricRegion(alternative, (q) => studentTUpperQuantileFunction(q)(nuStar), alpha),
      regionIsApproximate: true,
      statistic,
      pValue: (s) => symmetricPValue(alternative, statistic(s), (x) => studentTUpperTail(x, degrees(s))),
      rejects: (s) => welchRejects(alternative, statistic(s), degrees(s), alpha),
      rejectionProbability(truth1, truth2) {
        const t1 = truth1 as NormalParams
        const t2 = truth2 as NormalParams
        return welchRejectionProbability(t1.sigma, n1, t2.sigma, n2, t1.mu - t2.mu - nullValue, alpha, alternative)
      },
    }
  },
}

/** Estadístico z combinado; 0 si p̄ ∈ {0, 1} (no hay variabilidad para comparar). */
export function pooledZ(k1: number, n1: number, k2: number, n2: number): number {
  const pooled = (k1 + k2) / (n1 + n2)
  const variance = pooled * (1 - pooled) * (1 / n1 + 1 / n2)
  return variance > 0 ? (k1 / n1 - k2 / n2) / Math.sqrt(variance) : 0
}

export const pooledProportionTest: TwoSampleTestProcedure<'bernoulli', TwoProportionSummary> = {
  id: 'pooled-z-test',
  family: 'bernoulli',
  label: 'Diferencia de proporciones p₁ − p₂ (z combinado)',
  minN: 1,
  levelKind: 'asymptotic',
  statisticTex: 'Z',
  hasNullValue: false,
  summarize: summarizeTwoProportion,
  trueDifference: (p1, p2) => p1.p - p2.p,
  prepare(_params1, _params2, n1, n2, alpha, alternative, nullValue) {
    requirePreparation(pooledProportionTest.minN, n1, n2, alpha, nullValue)
    if (nullValue !== 0) throw new RangeError(`El test combinado sólo admite H₀: p₁ = p₂ (Δ₀ = 0): ${nullValue}`)
    const region = symmetricRegion(alternative, standardNormalUpperQuantile, alpha)
    const statistic = (s: TwoProportionSummary) => pooledZ(s.successes1, n1, s.successes2, n2)
    return {
      alpha,
      n1,
      n2,
      alternative,
      nullValue,
      nullDistribution: { kind: 'normal' },
      region,
      regionIsApproximate: false,
      statistic,
      pValue: (s) => symmetricPValue(alternative, statistic(s), standardNormalUpperTail),
      rejects: (s) => inRegion(region, statistic(s)),
      rejectionProbability(truth1, truth2) {
        const p1 = (truth1 as BernoulliParams).p
        const p2 = (truth2 as BernoulliParams).p
        const pmf2 = Array.from({ length: n2 + 1 }, (_, k) => binomialPmf(k, n2, p2))
        let total = 0
        for (let k1 = 0; k1 <= n1; k1++) {
          const w1 = binomialPmf(k1, n1, p1)
          if (w1 < 1e-300) continue
          let inner = 0
          for (let k2 = 0; k2 <= n2; k2++) if (inRegion(region, pooledZ(k1, n1, k2, n2))) inner += pmf2[k2] as number
          total += w1 * inner
        }
        return Math.min(1, total)
      },
    }
  },
}

export const twoSampleTestFamilies: readonly TwoSampleTestFamily[] = ['normal', 'bernoulli']

export type AnyTwoSampleTest =
  | TwoSampleTestProcedure<'normal', TwoNormalSummary>
  | TwoSampleTestProcedure<'bernoulli', TwoProportionSummary>

/** El test de cada familia (uno por familia en VIS-05). */
export function twoSampleTestFor(family: TwoSampleTestFamily): AnyTwoSampleTest {
  return family === 'normal' ? welchTest : pooledProportionTest
}

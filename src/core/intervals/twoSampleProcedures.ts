/**
 * Intervalos para la diferencia de parámetros de dos poblaciones independientes.
 *
 * - Dos normales, μ₁ − μ₂: Welch. (X̄₁ − X̄₂ − Δ)/√(S₁²/n₁ + S₂²/n₂) se aproxima
 *   por una t con los gl de Satterthwaite ν̂, sin redondear. El nivel es
 *   aproximado (no sale del TCL): la cobertura real depende de σ₁/σ₂ y de los n.
 * - Dos Bernoulli, p₁ − p₂: Wald con error estándar no combinado y
 *   Agresti–Caffo (Wald tras sumar un éxito y un fracaso a cada muestra). El
 *   nivel es asintótico; como el intervalo depende sólo de (k₁, k₂), la
 *   cobertura real se calcula exactamente con las dos binomiales.
 */
import { centeredSumOfSquares, mean } from '../estimators/statistics'
import { chiSquareQuantile } from '../statistics/chiSquare'
import { binomialPmf } from '../statistics/densities'
import { standardNormalCdf, standardNormalUpperQuantile } from '../statistics/normalDistribution'
import { gaussLegendre01 } from '../statistics/quadrature'
import { studentTUpperQuantileFunction } from '../statistics/studentT'
import { contains } from './coverage'
import { type Interval, type PreparedTwoSample, requireTwoSamplePreparation, type TwoSampleProcedure } from './types'

// ---------- Welch ----------

/** Estadísticos suficientes de dos muestras normales. */
export interface TwoNormalSummary {
  readonly mean1: number
  /** s₁² con divisor n₁ − 1 */
  readonly variance1: number
  readonly mean2: number
  readonly variance2: number
}

export function summarizeTwoNormal(sample1: readonly number[], sample2: readonly number[]): TwoNormalSummary {
  return {
    mean1: mean(sample1),
    variance1: centeredSumOfSquares(sample1) / (sample1.length - 1),
    mean2: mean(sample2),
    variance2: centeredSumOfSquares(sample2) / (sample2.length - 1),
  }
}

/**
 * Gl de Satterthwaite sin redondear:
 * ν̂ = (a + c)² / (a²/(n₁ − 1) + c²/(n₂ − 1)), con a = s₁²/n₁ y c = s₂²/n₂.
 * Queda entre min(n₁, n₂) − 1 y n₁ + n₂ − 2.
 */
export function satterthwaiteDegrees(variance1: number, n1: number, variance2: number, n2: number): number {
  const a = variance1 / n1
  const c = variance2 / n2
  return (a + c) ** 2 / ((a * a) / (n1 - 1) + (c * c) / (n2 - 1))
}

/** Error estándar estimado √(s₁²/n₁ + s₂²/n₂). */
export function welchStandardError(stats: TwoNormalSummary, n1: number, n2: number): number {
  return Math.sqrt(stats.variance1 / n1 + stats.variance2 / n2)
}

/** Nodos por eje de la cuadratura del nivel exacto de Welch (validado contra Monte Carlo y el t agrupado). */
const WELCH_QUADRATURE_NODES = 48

/**
 * Esperanza de g(W₁, W₂) con Wᵢ ~ χ²_{kᵢ} independientes, por cuadratura de
 * Gauss–Legendre en escala de probabilidad: Wᵢ = F⁻¹(uᵢ), uᵢ ∈ (0, 1).
 */
export function chiSquarePairExpectation(
  k1: number,
  k2: number,
  g: (w1: number, w2: number) => number,
  nodes = WELCH_QUADRATURE_NODES,
): number {
  const { nodes: u, weights } = gaussLegendre01(nodes)
  const w1 = Array.from(u, (p) => chiSquareQuantile(p, k1))
  const w2 = Array.from(u, (p) => chiSquareQuantile(p, k2))
  let total = 0
  for (let i = 0; i < nodes; i++) {
    let inner = 0
    for (let j = 0; j < nodes; j++) inner += (weights[j] as number) * g(w1[i] as number, w2[j] as number)
    total += (weights[i] as number) * inner
  }
  return total
}

/**
 * Cobertura real de Welch. Con Sᵢ² = σᵢ²Wᵢ/(nᵢ − 1), Wᵢ ~ χ²_{nᵢ−1}, y
 * X̄₁ − X̄₂ − Δ ~ N(0, SE²) independiente de las varianzas muestrales:
 * C = E[2Φ(t_{ν̂; 1−α/2}·ŜE/SE) − 1].
 */
export function welchCoverage(
  sigma1: number,
  n1: number,
  sigma2: number,
  n2: number,
  tFor: (nu: number) => number,
  nodes = WELCH_QUADRATURE_NODES,
): number {
  const k1 = n1 - 1
  const k2 = n2 - 1
  const se = Math.sqrt((sigma1 * sigma1) / n1 + (sigma2 * sigma2) / n2)
  return chiSquarePairExpectation(
    k1,
    k2,
    (w1, w2) => {
      const v1 = (sigma1 * sigma1 * w1) / k1
      const v2 = (sigma2 * sigma2 * w2) / k2
      const estimatedSe = Math.sqrt(v1 / n1 + v2 / n2)
      const t = tFor(satterthwaiteDegrees(v1, n1, v2, n2))
      return 2 * standardNormalCdf((t * estimatedSe) / se) - 1
    },
    nodes,
  )
}

function memo(compute: () => number): () => number {
  let value: number | null = null
  return () => (value ??= compute())
}

export const welchDifference: TwoSampleProcedure<'normal', TwoNormalSummary> = {
  id: 'welch',
  family: 'normal',
  label: 'Diferencia de medias μ₁ − μ₂ (Welch)',
  minN: 2,
  levelKind: 'approximate',
  differenceSymbol: 'μ₁ − μ₂',
  differenceTex: '\\mu_1 - \\mu_2',
  estimateSymbol: 'x̄₁ − x̄₂',
  trueDifference: (a, b) => a.mu - b.mu,
  summarize: summarizeTwoNormal,
  estimate: (stats) => stats.mean1 - stats.mean2,
  prepare(params1, params2, n1, n2, alpha) {
    requireTwoSamplePreparation(welchDifference, n1, n2, alpha)
    const tFor = studentTUpperQuantileFunction(alpha / 2)
    return {
      alpha,
      n1,
      n2,
      critical: { kind: 'welch', tFor },
      compute(stats) {
        const center = stats.mean1 - stats.mean2
        const margin = tFor(satterthwaiteDegrees(stats.variance1, n1, stats.variance2, n2)) * welchStandardError(stats, n1, n2)
        return { lower: center - margin, upper: center + margin }
      },
      exactLevel: memo(() => welchCoverage(params1.sigma, n1, params2.sigma, n2, tFor)),
    }
  },
}

// ---------- Diferencia de proporciones ----------

/** Estadísticos suficientes de dos muestras Bernoulli: los éxitos de cada una. */
export interface TwoProportionSummary {
  readonly successes1: number
  readonly n1: number
  readonly successes2: number
  readonly n2: number
}

export function summarizeTwoProportion(sample1: readonly number[], sample2: readonly number[]): TwoProportionSummary {
  let successes1 = 0
  let successes2 = 0
  for (const x of sample1) if (x === 1) successes1 += 1
  for (const x of sample2) if (x === 1) successes2 += 1
  return { successes1, n1: sample1.length, successes2, n2: sample2.length }
}

/** Wald para p₁ − p₂: (p̂₁ − p̂₂) ± z·√(p̂₁(1 − p̂₁)/n₁ + p̂₂(1 − p̂₂)/n₂). */
export function waldDifferenceInterval(k1: number, n1: number, k2: number, n2: number, z: number): Interval {
  const p1 = k1 / n1
  const p2 = k2 / n2
  const margin = z * Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2)
  return { lower: p1 - p2 - margin, upper: p1 - p2 + margin }
}

/** Agresti–Caffo: Wald con p̃ᵢ = (kᵢ + 1)/(nᵢ + 2) y ñᵢ = nᵢ + 2. */
export function agrestiCaffoInterval(k1: number, n1: number, k2: number, n2: number, z: number): Interval {
  return waldDifferenceInterval(k1 + 1, n1 + 2, k2 + 1, n2 + 2, z)
}

type DifferenceRule = (k1: number, n1: number, k2: number, n2: number, z: number) => Interval

/**
 * Cobertura exacta: Σ_{k₁,k₂} P(K₁ = k₁)·P(K₂ = k₂)·𝟙{p₁ − p₂ ∈ IC(k₁, k₂)}.
 * `intervalFor` recibe (k₁, k₂).
 */
export function twoBinomialCoverage(
  intervalFor: (k1: number, k2: number) => Interval,
  n1: number,
  p1: number,
  n2: number,
  p2: number,
): number {
  const pmf2 = Array.from({ length: n2 + 1 }, (_, k) => binomialPmf(k, n2, p2))
  const difference = p1 - p2
  let total = 0
  for (let k1 = 0; k1 <= n1; k1++) {
    const weight = binomialPmf(k1, n1, p1)
    if (weight === 0) continue
    let inner = 0
    for (let k2 = 0; k2 <= n2; k2++) {
      if (contains(intervalFor(k1, k2), difference)) inner += pmf2[k2] as number
    }
    total += weight * inner
  }
  return Math.min(1, total)
}

function prepareDifference(
  rule: DifferenceRule,
  p1: number,
  p2: number,
  n1: number,
  n2: number,
  alpha: number,
): PreparedTwoSample<TwoProportionSummary> {
  const z = standardNormalUpperQuantile(alpha / 2)
  // Los (n₁ + 1)(n₂ + 1) intervalos posibles se calculan una vez: cada réplica sólo los consulta.
  const stride = n2 + 1
  const lower = new Float64Array((n1 + 1) * stride)
  const upper = new Float64Array((n1 + 1) * stride)
  for (let k1 = 0; k1 <= n1; k1++) {
    for (let k2 = 0; k2 <= n2; k2++) {
      const interval = rule(k1, n1, k2, n2, z)
      lower[k1 * stride + k2] = interval.lower
      upper[k1 * stride + k2] = interval.upper
    }
  }
  const lookup = (k1: number, k2: number): Interval => {
    const i = k1 * stride + k2
    return { lower: lower[i] as number, upper: upper[i] as number }
  }
  return {
    alpha,
    n1,
    n2,
    critical: { kind: 'z', z },
    compute: (stats) => lookup(stats.successes1, stats.successes2),
    exactLevel: memo(() => twoBinomialCoverage(lookup, n1, p1, n2, p2)),
  }
}

function proportionDifference(
  id: string,
  label: string,
  rule: DifferenceRule,
): TwoSampleProcedure<'bernoulli', TwoProportionSummary> {
  const procedure: TwoSampleProcedure<'bernoulli', TwoProportionSummary> = {
    id,
    family: 'bernoulli',
    label,
    minN: 1,
    levelKind: 'asymptotic',
    differenceSymbol: 'p₁ − p₂',
    differenceTex: 'p_1 - p_2',
    estimateSymbol: 'p̂₁ − p̂₂',
    trueDifference: (a, b) => a.p - b.p,
    summarize: summarizeTwoProportion,
    // Estimación puntual p̂₁ − p̂₂ también en Agresti–Caffo (su intervalo se centra en p̃₁ − p̃₂).
    estimate: (stats) => stats.successes1 / stats.n1 - stats.successes2 / stats.n2,
    prepare(params1, params2, n1, n2, alpha) {
      requireTwoSamplePreparation(procedure, n1, n2, alpha)
      return prepareDifference(rule, params1.p, params2.p, n1, n2, alpha)
    },
  }
  return procedure
}

export const waldProportionDifference = proportionDifference(
  'wald-difference',
  'Diferencia de proporciones p₁ − p₂ (Wald)',
  waldDifferenceInterval,
)

export const agrestiCaffoDifference = proportionDifference(
  'agresti-caffo',
  'Diferencia de proporciones p₁ − p₂ (Agresti–Caffo)',
  agrestiCaffoInterval,
)

// ---------- Catálogo ----------

export interface TwoSampleCatalog {
  normal: readonly TwoSampleProcedure<'normal', TwoNormalSummary>[]
  bernoulli: readonly TwoSampleProcedure<'bernoulli', TwoProportionSummary>[]
}

export type TwoSampleFamily = keyof TwoSampleCatalog

export const twoSampleCatalog: TwoSampleCatalog = {
  normal: [welchDifference],
  bernoulli: [waldProportionDifference, agrestiCaffoDifference],
}

export const twoSampleFamilies: readonly TwoSampleFamily[] = ['normal', 'bernoulli']

/** Procedimiento sin el tipo de sus estadísticos (para los controladores). */
export type AnyTwoSampleProcedure = TwoSampleProcedure<TwoSampleFamily, unknown>

export function twoSampleProceduresFor<F extends TwoSampleFamily>(family: F): TwoSampleCatalog[F] {
  return twoSampleCatalog[family]
}

export function findTwoSampleProcedure<F extends TwoSampleFamily>(family: F, id: string): TwoSampleCatalog[F][number] {
  const found = twoSampleProceduresFor(family).find((procedure) => procedure.id === id)
  if (!found) throw new RangeError(`No hay procedimiento de dos muestras «${id}» para la familia ${family}`)
  return found
}

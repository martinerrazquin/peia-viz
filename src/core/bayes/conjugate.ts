/**
 * Los tres modelos conjugados de VIS-06:
 *
 * | Modelo             | Prior        | Posterior                     | MLE    |
 * |--------------------|--------------|-------------------------------|--------|
 * | Beta–Bernoulli     | Beta(a, b)   | Beta(a + k, b + n − k)        | k/n    |
 * | Normal–Normal (σ)  | N(m₀, s₀²)   | precisión 1/s₀² + n/σ²        | x̄      |
 * | Gamma–Exponencial  | Gamma(α, β)  | Gamma(α + n, β + Σxᵢ)         | n/Σxᵢ  |
 *
 * Todo depende de la muestra sólo a través de (n, Σxᵢ): en la Bernoulli Σxᵢ = k.
 */
import { binomialCoverage } from '../intervals/proportionProcedures'
import type { Interval } from '../intervals/types'
import { gammaQuantile } from '../statistics/betaGamma'
import { regularizedGamma } from '../statistics/gamma'
import { standardNormalCdf, standardNormalUpperQuantile } from '../statistics/normalDistribution'
import {
  type BetaDistribution,
  betaDistribution,
  equalTailInterval,
  type GammaDistribution,
  gammaDistribution,
  type NormalDistribution,
  normalDistribution,
  type ParameterDistribution,
} from './distribution'

export type BayesFamily = 'bernoulli' | 'normal' | 'exponential'

/**
 * Modelo conjugado: la prior y, en la Normal, el desvío σ conocido de la
 * población (es el mismo σ con que se generan las observaciones).
 */
export type ConjugateModel =
  | { readonly family: 'bernoulli'; readonly prior: BetaDistribution }
  | { readonly family: 'normal'; readonly prior: NormalDistribution; readonly sigma: number }
  | { readonly family: 'exponential'; readonly prior: GammaDistribution }

/** Estadísticos suficientes de la muestra acumulada. */
export interface SampleSummary {
  readonly n: number
  readonly sum: number
}

export const EMPTY_SUMMARY: SampleSummary = { n: 0, sum: 0 }

export function summarize(sample: readonly number[]): SampleSummary {
  let sum = 0
  for (const x of sample) sum += x
  return { n: sample.length, sum }
}

export function addObservation(summary: SampleSummary, x: number): SampleSummary {
  return { n: summary.n + 1, sum: summary.sum + x }
}

/** Posterior dada la muestra; con n = 0 es la prior. */
export function posteriorOf(model: ConjugateModel, data: SampleSummary): ParameterDistribution {
  switch (model.family) {
    case 'bernoulli':
      return betaDistribution(model.prior.a + data.sum, model.prior.b + data.n - data.sum)
    case 'normal': {
      const { mean, sd } = model.prior
      const priorPrecision = 1 / (sd * sd)
      const dataPrecision = data.n / (model.sigma * model.sigma)
      const precision = priorPrecision + dataPrecision
      const posteriorMean = (mean * priorPrecision + data.sum / (model.sigma * model.sigma)) / precision
      return normalDistribution(posteriorMean, 1 / Math.sqrt(precision))
    }
    case 'exponential':
      return gammaDistribution(model.prior.shape + data.n, model.prior.rate + data.sum)
  }
}

/**
 * Verosimilitud normalizada para que su área sea 1, como distribución sobre
 * el parámetro (es la posterior que daría una prior plana):
 * - Bernoulli: p^k(1 − p)^(n−k) ∝ Beta(k + 1, n − k + 1);
 * - Normal: ∝ N(x̄, σ²/n);
 * - Exponencial: λⁿe^(−λΣx) ∝ Gamma(n + 1, Σx).
 * null sin observaciones (la verosimilitud es constante y no se puede normalizar).
 */
export function normalizedLikelihood(model: ConjugateModel, data: SampleSummary): ParameterDistribution | null {
  if (data.n === 0) return null
  switch (model.family) {
    case 'bernoulli':
      return betaDistribution(data.sum + 1, data.n - data.sum + 1)
    case 'normal':
      return normalDistribution(data.sum / data.n, model.sigma / Math.sqrt(data.n))
    case 'exponential':
      return data.sum > 0 ? gammaDistribution(data.n + 1, data.sum) : null
  }
}

/** Estimador de máxima verosimilitud: k/n, x̄ o n/Σx; null sin observaciones. */
export function maximumLikelihood(family: BayesFamily, data: SampleSummary): number | null {
  if (data.n === 0) return null
  switch (family) {
    case 'bernoulli':
    case 'normal':
      return data.sum / data.n
    case 'exponential':
      return data.sum > 0 ? data.n / data.sum : null
  }
}

/**
 * Tamaño muestral equivalente de la prior: cuántas observaciones «vale».
 * - Beta(a, b): a + b (a éxitos y b fracasos previos);
 * - N(m₀, s₀²): σ²/s₀² (s₀² es la varianza de una media de σ²/s₀² observaciones);
 * - Gamma(α, β): α (α observaciones previas que suman β).
 */
export function priorSampleSize(model: ConjugateModel): number {
  switch (model.family) {
    case 'bernoulli':
      return model.prior.a + model.prior.b
    case 'normal':
      return (model.sigma * model.sigma) / (model.prior.sd * model.prior.sd)
    case 'exponential':
      return model.prior.shape
  }
}

/**
 * Intervalos de credibilidad de colas iguales para muchas muestras de tamaño n
 * (modo repetición). Lo que no depende de la muestra se calcula una vez:
 * - Bernoulli: los n + 1 intervalos posibles, a medida que aparecen;
 * - Normal: el ancho, que es fijo;
 * - Exponencial: los cuantiles de Gamma(α + n, 1), que se dividen por β + Σx.
 */
export interface PreparedCredible {
  readonly n: number
  readonly alpha: number
  compute(data: SampleSummary): Interval
  /**
   * Cobertura frecuentista exacta: probabilidad de que el intervalo contenga
   * al valor verdadero θ cuando las muestras se generan con ese θ.
   */
  coverage(theta: number): number
}

export function prepareCredible(model: ConjugateModel, n: number, alpha: number): PreparedCredible {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`prepareCredible requiere n entero ≥ 0: ${n}`)
  if (!(alpha > 0 && alpha < 1)) throw new RangeError(`α debe cumplir 0 < α < 1: ${alpha}`)
  switch (model.family) {
    case 'bernoulli':
      return prepareBernoulli(model, n, alpha)
    case 'normal':
      return prepareNormal(model, n, alpha)
    case 'exponential':
      return prepareExponential(model, n, alpha)
  }
}

function prepareBernoulli(model: ConjugateModel & { family: 'bernoulli' }, n: number, alpha: number): PreparedCredible {
  const table = new Map<number, Interval>()
  const intervalFor = (k: number): Interval => {
    let interval = table.get(k)
    if (!interval) {
      interval = equalTailInterval(posteriorOf(model, { n, sum: k }), alpha)
      table.set(k, interval)
    }
    return interval
  }
  return {
    n,
    alpha,
    compute: (data) => intervalFor(data.sum),
    coverage: (p) => binomialCoverage(intervalFor, n, p),
  }
}

/**
 * Normal: el centro del intervalo es m = w·x̄ + (1 − w)·m₀, con
 * w = (n/σ²)/(1/s₀² + n/σ²), y el semiancho h = z·s_post es fijo. Como
 * x̄ ~ N(μ, σ²/n), m − μ ~ N((1 − w)(m₀ − μ), (wσ/√n)²) y
 * C(μ) = Φ((h − d)/s) − Φ((−h − d)/s), con d = (1 − w)(m₀ − μ) y s = wσ/√n.
 */
function prepareNormal(model: ConjugateModel & { family: 'normal' }, n: number, alpha: number): PreparedCredible {
  const z = standardNormalUpperQuantile(alpha / 2)
  const priorPrecision = 1 / (model.prior.sd * model.prior.sd)
  const dataPrecision = n / (model.sigma * model.sigma)
  const precision = priorPrecision + dataPrecision
  const w = dataPrecision / precision
  const half = z / Math.sqrt(precision)
  const centerSd = n === 0 ? 0 : (w * model.sigma) / Math.sqrt(n)
  return {
    n,
    alpha,
    compute: (data) => {
      const center = (model.prior.mean * priorPrecision + data.sum / (model.sigma * model.sigma)) / precision
      return { lower: center - half, upper: center + half }
    },
    coverage: (mu) => {
      const d = (1 - w) * (model.prior.mean - mu)
      if (centerSd === 0) return Math.abs(d) <= half ? 1 : 0
      return standardNormalCdf((half - d) / centerSd) - standardNormalCdf((-half - d) / centerSd)
    },
  }
}

/**
 * Exponencial: el intervalo es [g_lo, g_hi]/(β + S), con g los cuantiles
 * α/2 y 1 − α/2 de Gamma(α₀ + n, 1). Contiene a λ si
 * g_lo − λβ ≤ λS ≤ g_hi − λβ, y λS ~ Gamma(n, 1): la cobertura es una
 * diferencia de gammas incompletas, sin integrar.
 */
function prepareExponential(
  model: ConjugateModel & { family: 'exponential' },
  n: number,
  alpha: number,
): PreparedCredible {
  const shape = model.prior.shape + n
  const low = gammaQuantile(alpha / 2, shape, 1)
  const high = gammaQuantile(1 - alpha / 2, shape, 1)
  const rate = model.prior.rate
  return {
    n,
    alpha,
    compute: (data) => ({ lower: low / (rate + data.sum), upper: high / (rate + data.sum) }),
    coverage: (lambda) => {
      const from = Math.max(0, low - lambda * rate)
      const to = high - lambda * rate
      if (to <= from) return 0
      if (n === 0) return from === 0 ? 1 : 0
      const tails = (x: number) => (x <= 0 ? { lower: 0, upper: 1 } : regularizedGamma(n, x))
      // Si el intervalo queda en la cola derecha se restan colas superiores, que ahí son las chicas.
      const probability =
        from >= n ? tails(from).upper - tails(to).upper : tails(to).lower - tails(from).lower
      return Math.max(0, Math.min(1, probability))
    },
  }
}

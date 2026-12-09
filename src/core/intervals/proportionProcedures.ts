/**
 * Intervalos para la proporción p de una Bernoulli. Los dos se basan en la
 * aproximación normal de p̂ (TCL): su nivel es asintótico. La cobertura real
 * se calcula exactamente con la Binomial, porque el intervalo depende sólo de
 * k = número de éxitos:
 *
 *   C(p) = Σ_{k=0}^{n} P(K = k)·𝟙{p ∈ IC(k)},  K ~ Binomial(n, p).
 */
import { binomialPmf } from '../statistics/densities'
import { standardNormalUpperQuantile } from '../statistics/normalDistribution'
import { contains } from './coverage'
import { type Interval, type IntervalProcedure, type PreparedInterval, requirePreparation } from './types'

/** Estadístico suficiente de una muestra Bernoulli. */
export interface ProportionSummary {
  /** k = número de éxitos */
  readonly successes: number
  readonly n: number
}

export function summarizeProportion(sample: readonly number[]): ProportionSummary {
  let successes = 0
  for (const x of sample) if (x === 1) successes += 1
  return { successes, n: sample.length }
}

type ProportionProcedure = IntervalProcedure<'bernoulli', ProportionSummary>

/** Probabilidad de cobertura exacta de un intervalo que depende sólo de k. */
export function binomialCoverage(intervalFor: (k: number) => Interval, n: number, p: number): number {
  let total = 0
  for (let k = 0; k <= n; k++) {
    if (contains(intervalFor(k), p)) total += binomialPmf(k, n, p)
  }
  return Math.min(1, total)
}

function prepareProportion(
  n: number,
  alpha: number,
  intervalFor: (k: number, z: number) => Interval,
): PreparedInterval<ProportionSummary> {
  const z = standardNormalUpperQuantile(alpha / 2)
  // Los n + 1 intervalos posibles se calculan una vez: cada réplica sólo los consulta.
  const table = Array.from({ length: n + 1 }, (_, k) => intervalFor(k, z))
  const lookup = (k: number) => table[k] as Interval
  return {
    alpha,
    n,
    critical: { kind: 'z', z },
    fixedWidth: null,
    compute: (stats) => lookup(stats.successes),
    coverageProbability: (p) => binomialCoverage(lookup, n, p),
  }
}

/** Wald: p̂ ± z·√(p̂(1 − p̂)/n). Con k = 0 o k = n el intervalo tiene ancho 0. */
export function waldInterval(k: number, n: number, z: number): Interval {
  const p = k / n
  const margin = z * Math.sqrt((p * (1 - p)) / n)
  return { lower: p - margin, upper: p + margin }
}

/**
 * Wilson (invierte la prueba score):
 * [p̂ + z²/(2n) ± z·√(p̂(1 − p̂)/n + z²/(4n²))] / (1 + z²/n).
 * Con k = 0 el extremo inferior es exactamente 0 y con k = n el superior es
 * exactamente 1; se fijan así para que el redondeo no los corra.
 */
export function wilsonInterval(k: number, n: number, z: number): Interval {
  const p = k / n
  const z2 = z * z
  const denominator = 1 + z2 / n
  const center = (p + z2 / (2 * n)) / denominator
  const half = (z / denominator) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))
  return {
    lower: k === 0 ? 0 : center - half,
    upper: k === n ? 1 : center + half,
  }
}

export const waldProportion: ProportionProcedure = {
  id: 'wald',
  family: 'bernoulli',
  target: 'p',
  label: 'Proporción p (Wald)',
  minN: 1,
  levelKind: 'asymptotic',
  summarize: summarizeProportion,
  estimate: (stats) => stats.successes / stats.n,
  estimateSymbol: 'p̂',
  prepare(_params, n, alpha) {
    requirePreparation(waldProportion, n, alpha)
    return prepareProportion(n, alpha, (k, z) => waldInterval(k, n, z))
  },
}

export const wilsonProportion: ProportionProcedure = {
  id: 'wilson',
  family: 'bernoulli',
  target: 'p',
  label: 'Proporción p (Wilson)',
  minN: 1,
  levelKind: 'asymptotic',
  summarize: summarizeProportion,
  estimate: (stats) => stats.successes / stats.n,
  estimateSymbol: 'p̂',
  prepare(_params, n, alpha) {
    requirePreparation(wilsonProportion, n, alpha)
    return prepareProportion(n, alpha, (k, z) => wilsonInterval(k, n, z))
  },
}

export const proportionProcedures: readonly ProportionProcedure[] = [waldProportion, wilsonProportion]

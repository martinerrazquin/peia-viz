/**
 * Distribuciones Beta(a, b) y Gamma(forma α, tasa β) con parámetros reales:
 * densidad, función de distribución y cuantiles. Las usa la estadística
 * bayesiana (VIS-06) como priors y posteriors conjugadas.
 */
import { logBeta, regularizedBeta } from './beta'
import { chiSquareQuantile } from './chiSquare'
import { logGamma, regularizedGamma } from './gamma'
import { requireProbability } from './normalDistribution'
import { solveMonotone } from './rootFinding'

function requirePositive(name: string, value: number): void {
  if (!(value > 0) || !Number.isFinite(value)) throw new RangeError(`requiere ${name} > 0 finito: ${value}`)
}

// ---------- Beta ----------

/** Densidad Beta(a, b); en los bordes vale Infinity si el exponente es negativo. */
export function betaPdf(x: number, a: number, b: number): number {
  requirePositive('a', a)
  requirePositive('b', b)
  if (x < 0 || x > 1) return 0
  if (x === 0) return a < 1 ? Infinity : a === 1 ? Math.exp(-logBeta(1, b)) : 0
  if (x === 1) return b < 1 ? Infinity : b === 1 ? Math.exp(-logBeta(a, 1)) : 0
  return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x) - logBeta(a, b))
}

/** P(X ≤ x) con X ~ Beta(a, b). */
export function betaCdf(x: number, a: number, b: number): number {
  requirePositive('a', a)
  requirePositive('b', b)
  if (x <= 0) return 0
  if (x >= 1) return 1
  return regularizedBeta(x, a, b).lower
}

/**
 * Cuantil x_p de Beta(a, b): P(X ≤ x_p) = p. Se resuelve sobre la cola chica
 * (la inferior si p ≤ 1/2, la superior si no) para conservar precisión.
 */
export function betaQuantile(p: number, a: number, b: number): number {
  requireProbability(p)
  requirePositive('a', a)
  requirePositive('b', b)
  if (a === 1 && b === 1) return p
  const tail = p <= 0.5 ? 'lower' : 'upper'
  const prob = tail === 'lower' ? p : 1 - p
  const sign = tail === 'lower' ? 1 : -1
  return solveMonotone(
    (x) => regularizedBeta(x, a, b)[tail] - prob,
    (x) => sign * betaPdf(x, a, b),
    0,
    1,
    a / (a + b),
  )
}

// ---------- Gamma (tasa) ----------

/** Densidad Gamma(α, β) = βᵅ x^(α−1) e^(−βx) / Γ(α); en x = 0 vale Infinity si α < 1. */
export function gammaPdf(x: number, shape: number, rate: number): number {
  requirePositive('α', shape)
  requirePositive('β', rate)
  if (x < 0) return 0
  if (x === 0) return shape < 1 ? Infinity : shape === 1 ? rate : 0
  return Math.exp(shape * Math.log(rate) + (shape - 1) * Math.log(x) - rate * x - logGamma(shape))
}

/** P(X ≤ x) con X ~ Gamma(α, β) = P(α, βx). */
export function gammaCdf(x: number, shape: number, rate: number): number {
  requirePositive('α', shape)
  requirePositive('β', rate)
  if (x <= 0) return 0
  return regularizedGamma(shape, rate * x).lower
}

/** P(X > x) con X ~ Gamma(α, β), sin cancelación en la cola derecha. */
export function gammaUpperTail(x: number, shape: number, rate: number): number {
  requirePositive('α', shape)
  requirePositive('β', rate)
  if (x <= 0) return 1
  return regularizedGamma(shape, rate * x).upper
}

/** Cuantil de Gamma(α, β): como 2βX ~ χ²_{2α}, x_p = χ²_{2α; p}/(2β). */
export function gammaQuantile(p: number, shape: number, rate: number): number {
  requirePositive('α', shape)
  requirePositive('β', rate)
  return chiSquareQuantile(p, 2 * shape) / (2 * rate)
}

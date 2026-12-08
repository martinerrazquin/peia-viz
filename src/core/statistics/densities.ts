/**
 * Densidades y masas de probabilidad usadas como referencias teóricas.
 * Todas son funciones puras evaluadas de forma estable (log-espacio cuando
 * hace falta). Devuelven el valor matemático: en una singularidad real
 * devuelven Infinity; los gráficos evalúan puntos interiores.
 */
import { logBinomialCoefficient, logGammaHalfInteger } from './special'

const LOG_2PI = Math.log(2 * Math.PI)

/** Densidad N(mean, variance). */
export function normalPdf(x: number, mean: number, variance: number): number {
  if (!(variance > 0)) throw new RangeError(`normalPdf requiere varianza > 0: ${variance}`)
  const z2 = (x - mean) ** 2 / variance
  return Math.exp(-0.5 * (LOG_2PI + Math.log(variance) + z2))
}

/** Densidad χ²_ν con ν entero ≥ 1. */
export function chiSquarePdf(x: number, nu: number): number {
  if (!Number.isInteger(nu) || nu < 1) throw new RangeError(`chiSquarePdf requiere ν entero ≥ 1: ${nu}`)
  if (x < 0) return 0
  if (x === 0) {
    if (nu === 1) return Infinity // densidad no acotada en 0
    if (nu === 2) return 0.5
    return 0
  }
  const halfNu = nu / 2
  const logDensity =
    (halfNu - 1) * Math.log(x) - x / 2 - halfNu * Math.LN2 - logGammaHalfInteger(halfNu)
  return Math.exp(logDensity)
}

/** Densidad de Y = a·χ²_ν, a > 0:  f_Y(y) = f_χ²(y/a)/a. */
export function scaledChiSquarePdf(y: number, scale: number, nu: number): number {
  if (!(scale > 0)) throw new RangeError(`scaledChiSquarePdf requiere escala > 0: ${scale}`)
  return chiSquarePdf(y / scale, nu) / scale
}

/** P(K = k) para K ~ Binomial(n, p). p = 0 y p = 1 se tratan como masas puntuales. */
export function binomialPmf(k: number, n: number, p: number): number {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`binomialPmf requiere n entero ≥ 0: ${n}`)
  if (!(p >= 0 && p <= 1)) throw new RangeError(`binomialPmf requiere 0 ≤ p ≤ 1: ${p}`)
  if (!Number.isInteger(k) || k < 0 || k > n) return 0
  if (p === 0) return k === 0 ? 1 : 0
  if (p === 1) return k === n ? 1 : 0
  const logP = logBinomialCoefficient(n, k) + k * Math.log(p) + (n - k) * Math.log1p(-p)
  return Math.exp(logP)
}

/**
 * Densidad de T = c·B con B ~ Beta(n, 1), c > 0:
 * f(t) = (n/c)(t/c)^(n−1) en (0, c), 0 fuera. Para n = 1 es uniforme en (0, c).
 * Es la distribución del máximo de n uniformes en (0, c).
 */
export function scaledBetaN1Pdf(t: number, n: number, c: number): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`scaledBetaN1Pdf requiere n entero ≥ 1: ${n}`)
  if (!(c > 0)) throw new RangeError(`scaledBetaN1Pdf requiere c > 0: ${c}`)
  if (t < 0 || t > c) return 0
  if (n === 1) return 1 / c
  if (t === 0) return 0
  return Math.exp(Math.log(n) - Math.log(c) + (n - 1) * Math.log(t / c))
}

/** F(t) = (t/c)^n para 0 ≤ t ≤ c. */
export function scaledBetaN1Cdf(t: number, n: number, c: number): number {
  if (t <= 0) return 0
  if (t >= c) return 1
  return Math.exp(n * Math.log(t / c))
}

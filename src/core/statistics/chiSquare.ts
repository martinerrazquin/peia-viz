/**
 * χ² con ν > 0 grados de libertad reales: P(χ²_ν ≤ x) = P(ν/2, x/2).
 */
import { logGamma, regularizedGamma } from './gamma'
import { requireProbability, standardNormalQuantile } from './normalDistribution'
import { solveMonotone } from './rootFinding'

function requireDegrees(nu: number): void {
  if (!(nu > 0) || !Number.isFinite(nu)) throw new RangeError(`requiere grados de libertad ν > 0: ${nu}`)
}

/** Densidad para ν real (devuelve Infinity en x = 0 si ν < 2). */
export function chiSquareDensity(x: number, nu: number): number {
  requireDegrees(nu)
  if (x < 0) return 0
  if (x === 0) return nu < 2 ? Infinity : nu === 2 ? 0.5 : 0
  const half = nu / 2
  return Math.exp((half - 1) * Math.log(x) - x / 2 - half * Math.LN2 - logGamma(half))
}

/** P(χ²_ν ≤ x). */
export function chiSquareCdf(x: number, nu: number): number {
  requireDegrees(nu)
  if (x <= 0) return 0
  return regularizedGamma(nu / 2, x / 2).lower
}

/** P(χ²_ν > x). */
export function chiSquareUpperTail(x: number, nu: number): number {
  requireDegrees(nu)
  if (x <= 0) return 1
  return regularizedGamma(nu / 2, x / 2).upper
}

/** Cuantil χ²_{ν; p}: P(χ²_ν ≤ x) = p. */
export function chiSquareQuantile(p: number, nu: number): number {
  requireProbability(p)
  requireDegrees(nu)
  return p <= 0.5 ? solve(p, nu, 'lower') : solve(1 - p, nu, 'upper')
}

/** x con P(χ²_ν > x) = q. Con q = α/2 da χ²_{ν; 1−α/2}. */
export function chiSquareUpperQuantile(q: number, nu: number): number {
  requireProbability(q)
  requireDegrees(nu)
  return q <= 0.5 ? solve(q, nu, 'upper') : solve(1 - q, nu, 'lower')
}

/** Resuelve sobre la cola pedida, que es la pequeña (prob ≤ 1/2). */
function solve(prob: number, nu: number, tail: 'lower' | 'upper'): number {
  const lowerProb = tail === 'lower' ? prob : 1 - prob
  const initial = initialGuess(lowerProb, prob, nu, tail)
  let upper = Math.max(2 * initial, nu + 10)
  const tailAt = (x: number) => regularizedGamma(nu / 2, x / 2)[tail]
  // La cola inferior crece con x y la superior decrece: se agranda hasta pasar prob.
  while (tail === 'lower' ? tailAt(upper) < prob : tailAt(upper) > prob) upper *= 2
  const sign = tail === 'lower' ? 1 : -1
  return solveMonotone(
    (x) => tailAt(x) - prob,
    (x) => sign * chiSquareDensity(x, nu),
    0,
    upper,
    initial,
  )
}

/**
 * Wilson–Hilferty: (χ²/ν)^(1/3) ≈ Normal(1 − 2/(9ν), 2/(9ν)). En la cola
 * izquierda con ν chico puede dar ≤ 0; ahí se usa el primer término de la serie,
 * P(χ²_ν ≤ x) ≈ (x/2)^(ν/2) / Γ(ν/2 + 1).
 */
function initialGuess(lowerProb: number, prob: number, nu: number, tail: 'lower' | 'upper'): number {
  const v = 2 / (9 * nu)
  const z = tail === 'lower' ? standardNormalQuantile(prob) : -standardNormalQuantile(prob)
  const wilsonHilferty = nu * (1 - v + z * Math.sqrt(v)) ** 3
  if (wilsonHilferty > 0 && Number.isFinite(wilsonHilferty)) return wilsonHilferty
  const logSmall = (Math.log(lowerProb) + logGamma(nu / 2 + 1)) / (nu / 2)
  return 2 * Math.exp(logSmall)
}

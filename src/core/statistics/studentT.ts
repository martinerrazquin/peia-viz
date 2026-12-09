/**
 * t de Student con ν > 0 grados de libertad reales (Welch usa ν no entero).
 */
import { regularizedBeta, logBeta } from './beta'
import { requireProbability, standardNormalUpperQuantile } from './normalDistribution'
import { solveMonotone } from './rootFinding'

function requireDegrees(nu: number): void {
  if (!(nu > 0) || !Number.isFinite(nu)) throw new RangeError(`requiere grados de libertad ν > 0: ${nu}`)
}

/** Densidad f(t) = (1 + t²/ν)^(−(ν+1)/2) / (√ν · B(ν/2, 1/2)). */
export function studentTPdf(t: number, nu: number): number {
  requireDegrees(nu)
  const logDensity = -0.5 * (nu + 1) * Math.log1p((t * t) / nu) - 0.5 * Math.log(nu) - logBeta(nu / 2, 0.5)
  return Math.exp(logDensity)
}

/**
 * P(T > t) para t ≥ 0. Con t² < ν usa P(|T| ≤ t) = I_{t²/(ν+t²)}(1/2, ν/2);
 * si no, P(|T| > t) = I_{ν/(ν+t²)}(ν/2, 1/2). Ambas cuentas evitan restar números cercanos.
 */
function upperTailNonNegative(t: number, nu: number): number {
  if (t === Infinity) return 0
  const t2 = t * t
  const denominator = nu + t2
  if (t2 < nu) return 0.5 * regularizedBeta(t2 / denominator, 0.5, nu / 2, nu / denominator).upper
  return 0.5 * regularizedBeta(nu / denominator, nu / 2, 0.5, t2 / denominator).lower
}

/** P(T > t). */
export function studentTUpperTail(t: number, nu: number): number {
  requireDegrees(nu)
  if (Number.isNaN(t)) return NaN
  return t >= 0 ? upperTailNonNegative(t, nu) : 1 - upperTailNonNegative(-t, nu)
}

/** P(T ≤ t). */
export function studentTCdf(t: number, nu: number): number {
  requireDegrees(nu)
  if (Number.isNaN(t)) return NaN
  return t <= 0 ? upperTailNonNegative(-t, nu) : 1 - upperTailNonNegative(t, nu)
}

/** Valor crítico t con P(T > t) = q. Con q = α/2 da t_{ν; 1−α/2}. */
export function studentTUpperQuantile(q: number, nu: number): number {
  requireProbability(q)
  requireDegrees(nu)
  if (q === 0.5) return 0
  if (q > 0.5) return -positiveQuantile(1 - q, nu)
  return positiveQuantile(q, nu)
}

/** Cuantil t_p: P(T ≤ t_p) = p. */
export function studentTQuantile(p: number, nu: number): number {
  requireProbability(p)
  requireDegrees(nu)
  if (p === 0.5) return 0
  if (p < 0.5) return -positiveQuantile(p, nu)
  return positiveQuantile(1 - p, nu)
}

/** t > 0 con P(T > t) = q, para 0 < q < 1/2. */
function positiveQuantile(q: number, nu: number): number {
  // Punto de partida: expansión de Cornish–Fisher alrededor del cuantil normal.
  const z = standardNormalUpperQuantile(q)
  const z3 = z * z * z
  const initial = z + (z3 + z) / (4 * nu) + (5 * z3 * z * z + 16 * z3 + 3 * z) / (96 * nu * nu)
  let upper = Math.max(2 * initial, 1)
  while (upperTailNonNegative(upper, nu) > q) upper *= 2
  return solveMonotone(
    (t) => upperTailNonNegative(t, nu) - q,
    (t) => -studentTPdf(t, nu),
    0,
    upper,
    initial,
  )
}

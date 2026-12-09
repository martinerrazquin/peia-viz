/**
 * Normal estándar: función de distribución y cuantiles con precisión de doble.
 *
 * Φ(z) se obtiene de la gamma incompleta: para z < 0, Φ(z) = Q(1/2, z²/2)/2
 * (equivale a erfc(−z/√2)/2). Las colas conservan precisión relativa.
 */
import { regularizedGamma } from './gamma'
import { solveMonotone } from './rootFinding'

const INV_SQRT_2PI = 1 / Math.sqrt(2 * Math.PI)

/** Densidad φ(z). */
export function standardNormalPdf(z: number): number {
  return INV_SQRT_2PI * Math.exp(-0.5 * z * z)
}

/** Φ(z) = P(Z ≤ z). */
export function standardNormalCdf(z: number): number {
  if (Number.isNaN(z)) return NaN
  if (z === 0) return 0.5
  const tails = regularizedGamma(0.5, 0.5 * z * z)
  // Para z < 0, Φ(z) es la mitad de la cola superior de la gamma.
  return z < 0 ? 0.5 * tails.upper : 0.5 + 0.5 * tails.lower
}

/** 1 − Φ(z) = P(Z > z), sin cancelación en la cola derecha. */
export function standardNormalUpperTail(z: number): number {
  return standardNormalCdf(-z)
}

/**
 * Cuantil z_p: Φ(z_p) = p.
 *
 * Arranca con la aproximación racional de Abramowitz–Stegun 26.2.23
 * (error < 4,5·10⁻⁴) y refina con Newton sobre Φ; la precisión final es la de Φ.
 * Para p > 1/2 usa la simetría z_p = −z_{1−p}.
 */
export function standardNormalQuantile(p: number): number {
  requireProbability(p)
  if (p === 0.5) return 0
  if (p > 0.5) return -lowerTailQuantile(1 - p)
  return lowerTailQuantile(p)
}

/**
 * Valor crítico z con P(Z > z) = q. Con q = α/2 da z_{1−α/2} sin calcular 1 − α/2.
 */
export function standardNormalUpperQuantile(q: number): number {
  requireProbability(q)
  if (q === 0.5) return 0
  if (q > 0.5) return lowerTailQuantile(1 - q)
  return -lowerTailQuantile(q)
}

/** Cuantil para p < 1/2 (resultado negativo). */
function lowerTailQuantile(p: number): number {
  const t = Math.sqrt(-2 * Math.log(p))
  const initial =
    -(t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t))
  return solveMonotone(
    (z) => standardNormalCdf(z) - p,
    standardNormalPdf,
    -40,
    0,
    initial,
  )
}

export function requireProbability(p: number): void {
  if (!(p > 0 && p < 1)) throw new RangeError(`requiere una probabilidad 0 < p < 1: ${p}`)
}

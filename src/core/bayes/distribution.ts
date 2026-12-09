/**
 * Distribuciones sobre el parámetro (prior, verosimilitud normalizada y
 * posterior) de los tres modelos conjugados de VIS-06, con sus resúmenes:
 * media, desvío, moda (MAP) e intervalo de credibilidad de colas iguales.
 */
import type { Interval } from '../intervals/types'
import { betaCdf, betaPdf, betaQuantile, gammaCdf, gammaPdf, gammaQuantile } from '../statistics/betaGamma'
import { normalPdf } from '../statistics/densities'
import { standardNormalCdf, standardNormalQuantile } from '../statistics/normalDistribution'

export interface BetaDistribution {
  readonly kind: 'beta'
  readonly a: number
  readonly b: number
}

export interface NormalDistribution {
  readonly kind: 'normal'
  readonly mean: number
  readonly sd: number
}

/** Gamma parametrizada por forma y tasa: media forma/tasa. */
export interface GammaDistribution {
  readonly kind: 'gamma'
  readonly shape: number
  readonly rate: number
}

export type ParameterDistribution = BetaDistribution | NormalDistribution | GammaDistribution

export function betaDistribution(a: number, b: number): BetaDistribution {
  return { kind: 'beta', a, b }
}

export function normalDistribution(mean: number, sd: number): NormalDistribution {
  return { kind: 'normal', mean, sd }
}

export function gammaDistribution(shape: number, rate: number): GammaDistribution {
  return { kind: 'gamma', shape, rate }
}

/** Densidad en x (Infinity en un borde donde la densidad no está acotada). */
export function densityAt(d: ParameterDistribution, x: number): number {
  switch (d.kind) {
    case 'beta':
      return betaPdf(x, d.a, d.b)
    case 'normal':
      return normalPdf(x, d.mean, d.sd * d.sd)
    case 'gamma':
      return gammaPdf(x, d.shape, d.rate)
  }
}

export function cdfAt(d: ParameterDistribution, x: number): number {
  switch (d.kind) {
    case 'beta':
      return betaCdf(x, d.a, d.b)
    case 'normal':
      return standardNormalCdf((x - d.mean) / d.sd)
    case 'gamma':
      return gammaCdf(x, d.shape, d.rate)
  }
}

/** Cuantil de orden p, 0 < p < 1. */
export function quantileOf(d: ParameterDistribution, p: number): number {
  switch (d.kind) {
    case 'beta':
      return betaQuantile(p, d.a, d.b)
    case 'normal':
      return d.mean + d.sd * standardNormalQuantile(p)
    case 'gamma':
      return gammaQuantile(p, d.shape, d.rate)
  }
}

export function meanOf(d: ParameterDistribution): number {
  switch (d.kind) {
    case 'beta':
      return d.a / (d.a + d.b)
    case 'normal':
      return d.mean
    case 'gamma':
      return d.shape / d.rate
  }
}

export function sdOf(d: ParameterDistribution): number {
  switch (d.kind) {
    case 'beta': {
      const s = d.a + d.b
      return Math.sqrt((d.a * d.b) / (s * s * (s + 1)))
    }
    case 'normal':
      return d.sd
    case 'gamma':
      return Math.sqrt(d.shape) / d.rate
  }
}

/**
 * Moda (MAP cuando d es el posterior); null si no es única.
 *
 * Beta(a, b):
 * - con a, b > 1 es (a − 1)/(a + b − 2);
 * - queda en 0 si a < 1 ≤ b o a = 1 < b, y en 1 en los casos simétricos;
 * - con a = b = 1 (uniforme) o a, b < 1 (en forma de U) no hay moda única.
 *
 * Gamma(α, β): (α − 1)/β si α ≥ 1; en 0 si α < 1.
 */
export function modeOf(d: ParameterDistribution): number | null {
  switch (d.kind) {
    case 'beta': {
      const { a, b } = d
      if (a > 1 && b > 1) return (a - 1) / (a + b - 2)
      if ((a === 1 && b === 1) || (a < 1 && b < 1)) return null
      return a < 1 || (a === 1 && b > 1) ? 0 : 1
    }
    case 'normal':
      return d.mean
    case 'gamma':
      return d.shape >= 1 ? (d.shape - 1) / d.rate : 0
  }
}

/** Intervalo de credibilidad de colas iguales: deja α/2 de probabilidad a cada lado. */
export function equalTailInterval(d: ParameterDistribution, alpha: number): Interval {
  return { lower: quantileOf(d, alpha / 2), upper: quantileOf(d, 1 - alpha / 2) }
}

/** Soporte del parámetro: p ∈ [0, 1], μ ∈ ℝ, λ ∈ [0, ∞). */
export function supportOf(d: ParameterDistribution): readonly [number, number] {
  switch (d.kind) {
    case 'beta':
      return [0, 1]
    case 'normal':
      return [-Infinity, Infinity]
    case 'gamma':
      return [0, Infinity]
  }
}

/** Borde del soporte donde la densidad no está acotada (Beta con a o b < 1, Gamma con α < 1). */
export function unboundedEdges(d: ParameterDistribution): number[] {
  switch (d.kind) {
    case 'beta':
      return [...(d.a < 1 ? [0] : []), ...(d.b < 1 ? [1] : [])]
    case 'normal':
      return []
    case 'gamma':
      return d.shape < 1 ? [0] : []
  }
}

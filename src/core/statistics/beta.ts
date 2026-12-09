/**
 * Beta incompleta regularizada I_x(a, b) para a, b > 0 reales.
 */
import { LENTZ_TINY, logGamma, SERIES_EPS, type TailPair } from './gamma'

const MAX_ITERATIONS = 10_000

/** log B(a, b) = log Γ(a) + log Γ(b) − log Γ(a + b). */
export function logBeta(a: number, b: number): number {
  return logGamma(a) + logGamma(b) - logGamma(a + b)
}

/**
 * I_x(a, b) y su complemento 1 − I_x(a, b) = I_{1−x}(b, a).
 *
 * Se evalúa la fracción continua de DLMF 8.17.22 con el método de Lentz, del
 * lado en que converge rápido: directamente si x < (a + 1)/(a + b + 2) y, si no,
 * por simetría con (1 − x, b, a). Se puede pasar `complement` = 1 − x calculado
 * aparte (por ejemplo t²/(ν + t²)) para no perder dígitos al restar.
 */
export function regularizedBeta(x: number, a: number, b: number, complement = 1 - x): TailPair {
  if (!(a > 0) || !(b > 0)) throw new RangeError(`regularizedBeta requiere a, b > 0: a=${a}, b=${b}`)
  if (!(x >= 0 && x <= 1)) throw new RangeError(`regularizedBeta requiere 0 ≤ x ≤ 1: ${x}`)
  if (x === 0) return { lower: 0, upper: 1 }
  if (complement === 0) return { lower: 1, upper: 0 }
  if (x < (a + 1) / (a + b + 2)) {
    const lower = betaTerm(x, complement, a, b)
    return { lower, upper: 1 - lower }
  }
  const upper = betaTerm(complement, x, b, a)
  return { lower: 1 - upper, upper }
}

/** xᵃ(1 − x)ᵇ / (a·B(a, b)) multiplicado por la fracción continua. */
function betaTerm(x: number, complement: number, a: number, b: number): number {
  const logPrefactor = a * Math.log(x) + b * Math.log(complement) - Math.log(a) - logBeta(a, b)
  return Math.exp(logPrefactor) * betaFraction(x, a, b)
}

/**
 * 1/(1 + d₁/(1 + d₂/(1 + …))) con
 * d₂ₘ₊₁ = −(a + m)(a + b + m)x / ((a + 2m)(a + 2m + 1)) y
 * d₂ₘ = m(b − m)x / ((a + 2m − 1)(a + 2m)).
 */
function betaFraction(x: number, a: number, b: number): number {
  let c = 1
  let d = 1 - ((a + b) * x) / (a + 1) // 1 + d₁
  if (Math.abs(d) < LENTZ_TINY) d = LENTZ_TINY
  d = 1 / d
  let result = d
  for (let m = 1; m < MAX_ITERATIONS; m++) {
    const even = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m))
    ;[c, d] = lentzStep(even, c, d)
    result *= d * c
    const odd = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))
    ;[c, d] = lentzStep(odd, c, d)
    const delta = d * c
    result *= delta
    if (Math.abs(delta - 1) < SERIES_EPS) return result
  }
  throw new Error(`La fracción continua de la beta incompleta no convergió (x=${x}, a=${a}, b=${b})`)
}

function lentzStep(coefficient: number, c: number, d: number): [number, number] {
  let nextD = 1 + coefficient * d
  if (Math.abs(nextD) < LENTZ_TINY) nextD = LENTZ_TINY
  let nextC = 1 + coefficient / c
  if (Math.abs(nextC) < LENTZ_TINY) nextC = LENTZ_TINY
  return [nextC, 1 / nextD]
}

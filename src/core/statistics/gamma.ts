/**
 * log Γ para argumentos reales y gamma incompleta regularizada.
 *
 * Los intervalos de confianza necesitan grados de libertad no enteros (Welch,
 * VIS-03), así que aquí Γ se evalúa en cualquier x > 0, a diferencia de
 * `special.ts`, que sólo cubre enteros y semienteros.
 */

const LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI)

/** Precisión relativa objetivo de series y fracciones continuas. */
export const SERIES_EPS = 1e-16
/** Valor mínimo para evitar divisiones por cero en el método de Lentz. */
export const LENTZ_TINY = 1e-300
const MAX_ITERATIONS = 10_000

/**
 * Coeficientes de la serie asintótica de Stirling:
 * B₂ₖ / (2k(2k − 1)) para k = 1, …, 7 (B₂ₖ: números de Bernoulli).
 */
const STIRLING = [1 / 12, -1 / 360, 1 / 1260, -1 / 1680, 1 / 1188, -691 / 360360, 1 / 156]

/** Desde aquí la serie de Stirling truncada tiene error < 1e-17. */
const STIRLING_FROM = 10

/**
 * log Γ(x) para x > 0.
 *
 * Para x < 10 se usa Γ(x) = Γ(x + k) / (x(x + 1)…(x + k − 1)) y luego la serie
 * de Stirling en x + k ≥ 10, cuyo primer término omitido (−3617/(122400·y¹⁵))
 * es menor que 3·10⁻¹⁷.
 */
export function logGamma(x: number): number {
  if (!(x > 0) || !Number.isFinite(x)) throw new RangeError(`logGamma requiere x > 0 finito: ${x}`)
  let y = x
  let product = 1
  while (y < STIRLING_FROM) {
    product *= y
    y += 1
  }
  const inverse = 1 / y
  const inverseSquared = inverse * inverse
  let correction = 0
  let power = inverse
  for (const coefficient of STIRLING) {
    correction += coefficient * power
    power *= inverseSquared
  }
  const stirling = (y - 0.5) * Math.log(y) - y + LOG_SQRT_2PI + correction
  return product === 1 ? stirling : stirling - Math.log(product)
}

/** Probabilidad y su complemento, cada una calculada sin cancelación cuando es la pequeña. */
export interface TailPair {
  /** Cola inferior (P o I_x). */
  lower: number
  /** Cola superior (Q o 1 − I_x). */
  upper: number
}

/**
 * Gamma incompleta regularizada P(a, x) = γ(a, x)/Γ(a) y Q(a, x) = 1 − P(a, x).
 *
 * Para x < a + 1 se suma la serie de P (DLMF 8.11.4); si no, se evalúa la
 * fracción continua de Q (DLMF 8.9.2) con el método de Lentz. La cola calculada
 * directamente es la pequeña, así que conserva precisión relativa.
 */
export function regularizedGamma(a: number, x: number): TailPair {
  if (!(a > 0) || !Number.isFinite(a)) throw new RangeError(`regularizedGamma requiere a > 0: ${a}`)
  if (Number.isNaN(x) || x < 0) throw new RangeError(`regularizedGamma requiere x ≥ 0: ${x}`)
  if (x === 0) return { lower: 0, upper: 1 }
  if (x === Infinity) return { lower: 1, upper: 0 }
  const logPrefactor = a * Math.log(x) - x - logGamma(a)
  if (x < a + 1) {
    const lower = Math.exp(logPrefactor) * lowerGammaSeries(a, x)
    return { lower, upper: 1 - lower }
  }
  const upper = Math.exp(logPrefactor) * upperGammaFraction(a, x)
  return { lower: 1 - upper, upper }
}

/** Σ_{k≥0} x^k / (a(a + 1)…(a + k)); multiplicada por xᵃe⁻ˣ/Γ(a) da P(a, x). */
function lowerGammaSeries(a: number, x: number): number {
  let term = 1 / a
  let total = term
  for (let k = 1; k < MAX_ITERATIONS; k++) {
    term *= x / (a + k)
    total += term
    if (Math.abs(term) < Math.abs(total) * SERIES_EPS) return total
  }
  throw new Error(`La serie de la gamma incompleta no convergió (a=${a}, x=${x})`)
}

/**
 * Fracción continua 1/(x + 1 − a − 1(1 − a)/(x + 3 − a − 2(2 − a)/(x + 5 − a − …)));
 * multiplicada por xᵃe⁻ˣ/Γ(a) da Q(a, x). Converge rápido para x > a + 1.
 */
function upperGammaFraction(a: number, x: number): number {
  let b = x + 1 - a
  let c = 1 / LENTZ_TINY
  let d = 1 / b
  let result = d
  for (let i = 1; i < MAX_ITERATIONS; i++) {
    const numerator = -i * (i - a)
    b += 2
    d = numerator * d + b
    if (Math.abs(d) < LENTZ_TINY) d = LENTZ_TINY
    c = b + numerator / c
    if (Math.abs(c) < LENTZ_TINY) c = LENTZ_TINY
    d = 1 / d
    const delta = d * c
    result *= delta
    if (Math.abs(delta - 1) < SERIES_EPS) return result
  }
  throw new Error(`La fracción continua de la gamma incompleta no convergió (a=${a}, x=${x})`)
}

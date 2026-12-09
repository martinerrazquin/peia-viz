/**
 * Funciones de distribución y cuantiles de la normal, la t y la χ².
 *
 * Los valores de referencia se calcularon aparte con 50 dígitos (bc), a partir
 * de las sumas finitas de Abramowitz–Stegun 26.4.4–5 y 26.7.3–4 y de la serie
 * de Φ, y se invirtieron por bisección. Esas mismas sumas finitas se repiten
 * abajo, en doble precisión, como verificación independiente de la beta y la
 * gamma incompletas.
 */
import { describe, expect, it } from 'vitest'
import { logGammaHalfInteger } from './special'
import { logGamma, regularizedGamma } from './gamma'
import { regularizedBeta } from './beta'
import {
  standardNormalCdf,
  standardNormalPdf,
  standardNormalQuantile,
  standardNormalUpperQuantile,
  standardNormalUpperTail,
} from './normalDistribution'
import { studentTCdf, studentTPdf, studentTQuantile, studentTUpperQuantile, studentTUpperTail } from './studentT'
import {
  chiSquareCdf,
  chiSquareDensity,
  chiSquareQuantile,
  chiSquareUpperQuantile,
  chiSquareUpperTail,
} from './chiSquare'

function expectRelative(actual: number, expected: number, tolerance: number): void {
  const error = Math.abs(actual - expected) / Math.max(Math.abs(expected), Number.MIN_VALUE)
  expect(error, `${actual} vs ${expected}`).toBeLessThan(tolerance)
}

/** Simpson compuesto (verificación independiente de las CDF con ν real). */
function simpson(f: (x: number) => number, a: number, b: number, intervals = 20_000): number {
  const h = (b - a) / intervals
  let total = f(a) + f(b)
  for (let i = 1; i < intervals; i++) total += (i % 2 === 1 ? 4 : 2) * f(a + i * h)
  return (total * h) / 3
}

// ---------------------------------------------------------------------------
// Sumas finitas exactas para ν entero (Abramowitz–Stegun)

/** P(T ≤ t), ν entero (26.7.3 y 26.7.4). */
function studentTCdfFinite(t: number, nu: number): number {
  const theta = Math.atan(t / Math.sqrt(nu))
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  let twoSided: number
  if (nu % 2 === 1) {
    let term = c
    let acc = nu > 1 ? c : 0
    for (let k = 1; k <= (nu - 3) / 2; k++) {
      term *= (c * c * (2 * k)) / (2 * k + 1)
      acc += term
    }
    twoSided = (2 / Math.PI) * (theta + s * acc)
  } else {
    let term = 1
    let acc = 1
    for (let k = 1; k <= (nu - 2) / 2; k++) {
      term *= (c * c * (2 * k - 1)) / (2 * k)
      acc += term
    }
    twoSided = s * acc
  }
  return 0.5 + 0.5 * twoSided
}

/** P(χ²_ν > x), ν par (26.4.5, cola de Poisson). */
function chiSquareUpperEven(x: number, nu: number): number {
  let term = 1
  let acc = 1
  for (let r = 1; r < nu / 2; r++) {
    term *= x / 2 / r
    acc += term
  }
  return Math.exp(-x / 2) * acc
}

// ---------------------------------------------------------------------------

describe('logGamma (real)', () => {
  it('coincide con la tabla exacta en enteros y semienteros', () => {
    for (const x of [0.5, 1, 1.5, 2, 3.5, 7, 9.5, 10, 10.5, 25, 60.5, 250]) {
      const exact = logGammaHalfInteger(x)
      expect(Math.abs(logGamma(x) - exact)).toBeLessThan(1e-13 * Math.max(1, Math.abs(exact)))
    }
  })
  it('cumple la recurrencia Γ(x + 1) = x·Γ(x) en no enteros', () => {
    for (const x of [0.1, 0.37, 2.718, 9.99, 10.01, 123.456]) {
      expect(Math.abs(logGamma(x + 1) - logGamma(x) - Math.log(x))).toBeLessThan(1e-13)
    }
  })
  it('Γ(1/3)·Γ(2/3) = 2π/√3 (reflexión)', () => {
    expectRelative(logGamma(1 / 3) + logGamma(2 / 3), Math.log((2 * Math.PI) / Math.sqrt(3)), 1e-14)
  })
  it('rechaza x ≤ 0', () => {
    expect(() => logGamma(0)).toThrow(RangeError)
    expect(() => logGamma(-1)).toThrow(RangeError)
  })
})

describe('gamma incompleta regularizada', () => {
  it('a = 1: P(1, x) = 1 − e⁻ˣ en ambos regímenes', () => {
    for (const x of [1e-8, 0.3, 1.9, 2.1, 10, 40]) {
      const { lower, upper } = regularizedGamma(1, x)
      expectRelative(upper, Math.exp(-x), 1e-14)
      expectRelative(lower, -Math.expm1(-x), 1e-14)
    }
  })
  it('bordes: x = 0 y x = ∞', () => {
    expect(regularizedGamma(2.5, 0)).toEqual({ lower: 0, upper: 1 })
    expect(regularizedGamma(2.5, Infinity)).toEqual({ lower: 1, upper: 0 })
  })
})

describe('beta incompleta regularizada', () => {
  it('b = 1: I_x(a, 1) = xᵃ', () => {
    for (const [x, a] of [
      [0.2, 3],
      [0.9, 0.5],
      [0.5, 7.3],
    ] as const) {
      expectRelative(regularizedBeta(x, a, 1).lower, x ** a, 1e-13)
    }
  })
  it('simetría I_x(a, b) = 1 − I_{1−x}(b, a)', () => {
    for (const [x, a, b] of [
      [0.3, 2.5, 4],
      [0.7, 0.5, 11.2],
      [0.01, 30, 0.5],
    ] as const) {
      const direct = regularizedBeta(x, a, b)
      const mirrored = regularizedBeta(1 - x, b, a)
      expect(Math.abs(direct.lower - mirrored.upper)).toBeLessThan(1e-14)
    }
  })
})

describe('normal estándar', () => {
  const references: readonly [number, number][] = [
    [0.95, 1.6448536269514726],
    [0.975, 1.9599639845400543],
    [0.9875, 2.2414027276049455],
    [0.995, 2.575829303548901],
  ]
  it('cuantiles de referencia (bc, 50 dígitos)', () => {
    for (const [p, z] of references) {
      expectRelative(standardNormalQuantile(p), z, 1e-14)
      expectRelative(standardNormalQuantile(1 - p), -z, 1e-14)
      expectRelative(standardNormalUpperQuantile(1 - p), z, 1e-14)
    }
  })
  it('Φ en valores clásicos y simetría', () => {
    expect(standardNormalCdf(0)).toBe(0.5)
    expectRelative(standardNormalCdf(1.959963984540054), 0.975, 1e-15)
    for (const z of [0.1, 1, 2.5, 6]) {
      expect(Math.abs(standardNormalCdf(z) + standardNormalCdf(-z) - 1)).toBeLessThan(2e-16)
    }
  })
  it('cola derecha con precisión relativa lejos del centro', () => {
    // P(Z > 10) = 7,619853024160527e-24 (referencia publicada; fuera del alcance de 1 − Φ).
    expectRelative(standardNormalUpperTail(10), 7.619853024160527e-24, 1e-12)
  })
  it('cuantil y Φ son inversos en todo el rango', () => {
    for (const p of [1e-12, 0.001, 0.1, 0.3, 0.5, 0.77, 0.999]) {
      const z = standardNormalQuantile(p)
      expectRelative(standardNormalCdf(z), p, 1e-13)
    }
    // Lejos en la cola el problema está mal condicionado: dΦ/Φ ≈ z²·(dz/z).
    expectRelative(standardNormalCdf(standardNormalQuantile(1e-300)), 1e-300, 1e-11)
  })
  it('la densidad integra la función de distribución', () => {
    expectRelative(simpson(standardNormalPdf, -1, 2), standardNormalCdf(2) - standardNormalCdf(-1), 1e-12)
  })
})

describe('t de Student', () => {
  const references: readonly [number, number, number][] = [
    [0.975, 9, 2.2621571627982053],
    [0.995, 9, 3.2498355415921263],
    [0.975, 29, 2.0452296421327043],
    [0.95, 4, 2.1318467863266504],
    [0.9875, 99, 2.276003474751273],
  ]
  it('cuantiles de referencia (bc, 50 dígitos)', () => {
    for (const [p, nu, t] of references) {
      expectRelative(studentTQuantile(p, nu), t, 1e-13)
      expectRelative(studentTUpperQuantile(1 - p, nu), t, 1e-13)
      expectRelative(studentTQuantile(1 - p, nu), -t, 1e-13)
    }
  })
  it('valores de tabla impresa (3 decimales)', () => {
    expect(studentTQuantile(0.975, 9)).toBeCloseTo(2.262, 3)
    expect(studentTQuantile(0.995, 9)).toBeCloseTo(3.25, 3)
    expect(studentTQuantile(0.95, 9)).toBeCloseTo(1.833, 3)
  })
  it('formas cerradas: ν = 1 (Cauchy) y ν = 2', () => {
    for (const t of [-30, -2, -0.1, 0.4, 3, 250]) {
      // Las formas cerradas restan números cercanos: se comparan en error absoluto.
      expect(Math.abs(studentTCdf(t, 1) - (0.5 + Math.atan(t) / Math.PI))).toBeLessThan(1e-15)
      expect(Math.abs(studentTCdf(t, 2) - (0.5 + t / (2 * Math.sqrt(2 + t * t))))).toBeLessThan(1e-15)
    }
    for (const p of [0.9, 0.95, 0.975, 0.995]) {
      expectRelative(studentTQuantile(p, 1), Math.tan(Math.PI * (p - 0.5)), 1e-13)
      expectRelative(studentTQuantile(p, 2), (2 * p - 1) / Math.sqrt(2 * p * (1 - p)), 1e-13)
    }
  })
  it('coincide con las sumas finitas para ν entero', () => {
    for (const nu of [1, 2, 3, 4, 5, 9, 10, 29, 30, 99, 100]) {
      for (const t of [-4, -1.3, -0.05, 0.05, 0.7, 2, 5]) {
        expect(Math.abs(studentTCdf(t, nu) - studentTCdfFinite(t, nu))).toBeLessThan(5e-14)
      }
    }
  })
  it('cola derecha con precisión relativa', () => {
    // ν = 1: P(T > t) = atan(1/t)/π, exacta.
    expectRelative(studentTUpperTail(1e6, 1), Math.atan(1e-6) / Math.PI, 1e-13)
    expectRelative(studentTUpperTail(3, 5), 1 - studentTCdfFinite(3, 5), 1e-12)
  })
  it('ν real (Welch): la CDF coincide con la integral numérica de la densidad', () => {
    for (const nu of [0.7, 2.5, 7.3, 18.64]) {
      for (const t of [0.5, 1.8, 3.2]) {
        const integral = simpson((x) => studentTPdf(x, nu), 0, t)
        expectRelative(studentTCdf(t, nu) - 0.5, integral, 1e-10)
      }
    }
  })
  it('ν real: el cuantil queda entre los de los enteros vecinos y es el inverso de la CDF', () => {
    const t73 = studentTQuantile(0.975, 7.3)
    expect(t73).toBeLessThan(studentTQuantile(0.975, 7))
    expect(t73).toBeGreaterThan(studentTQuantile(0.975, 8))
    for (const nu of [0.5, 1.5, 7.3, 42.42, 1000.5]) {
      for (const p of [0.6, 0.95, 0.995, 0.9999]) {
        expectRelative(studentTCdf(studentTQuantile(p, nu), nu), p, 1e-13)
      }
    }
  })
  it('tiende a la normal cuando ν crece', () => {
    expect(Math.abs(studentTQuantile(0.975, 1e6) - 1.9599639845400543)).toBeLessThan(1e-5)
  })
})

describe('χ²', () => {
  const references: readonly [number, number, number][] = [
    [0.025, 9, 2.700389499980358],
    [0.975, 9, 19.022767798641635],
    [0.005, 1, 0.0000392704222205159],
    [0.995, 29, 52.33561778593362],
    [0.005, 29, 13.121148887960398],
    [0.05, 4, 0.7107230213973241],
  ]
  it('cuantiles de referencia (bc, 50 dígitos)', () => {
    for (const [p, nu, x] of references) {
      expectRelative(chiSquareQuantile(p, nu), x, 1e-13)
      expectRelative(chiSquareUpperQuantile(1 - p, nu), x, 1e-12)
    }
  })
  it('valores de tabla impresa (3 decimales)', () => {
    expect(chiSquareQuantile(0.975, 9)).toBeCloseTo(19.023, 3)
    expect(chiSquareQuantile(0.025, 9)).toBeCloseTo(2.7, 3)
    expect(chiSquareQuantile(0.995, 9)).toBeCloseTo(23.589, 3)
    expect(chiSquareQuantile(0.005, 9)).toBeCloseTo(1.735, 3)
  })
  it('identidades exactas: χ²₁ = Z² y χ²₂ = Exp(1/2)', () => {
    for (const p of [0.005, 0.05, 0.5, 0.95, 0.995]) {
      const z = standardNormalQuantile((1 + p) / 2)
      expectRelative(chiSquareQuantile(p, 1), z * z, 1e-12)
      expectRelative(chiSquareQuantile(p, 2), -2 * Math.log1p(-p), 1e-13)
    }
  })
  it('coincide con la cola de Poisson para ν par', () => {
    for (const nu of [2, 4, 10, 28, 100]) {
      for (const x of [0.5, nu / 2, nu, 2 * nu + 3]) {
        expectRelative(chiSquareUpperTail(x, nu), chiSquareUpperEven(x, nu), 1e-13)
      }
    }
  })
  it('ν real: la CDF coincide con la integral numérica de la densidad', () => {
    for (const nu of [2.5, 7.3, 18.64]) {
      for (const x of [1, nu, 2 * nu]) {
        // y = u⁴ suaviza el comportamiento y^(ν/2−1) de la densidad junto a 0.
        const integral = simpson((u) => chiSquareDensity(u ** 4, nu) * 4 * u ** 3, 0, x ** 0.25)
        expectRelative(chiSquareCdf(x, nu), integral, 1e-10)
      }
    }
  })
  it('cuantil y CDF son inversos, también en colas extremas', () => {
    for (const nu of [1, 1.5, 3, 9, 99, 499]) {
      for (const p of [1e-10, 0.005, 0.025, 0.5, 0.975, 0.995]) {
        expectRelative(chiSquareCdf(chiSquareQuantile(p, nu), nu), p, 1e-12)
        expectRelative(chiSquareUpperTail(chiSquareUpperQuantile(p, nu), nu), p, 1e-12)
      }
    }
  })
})

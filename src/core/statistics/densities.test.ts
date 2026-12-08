import { describe, expect, it } from 'vitest'
import { simpson } from '../../test-utils/numeric'
import {
  binomialPmf,
  chiSquarePdf,
  normalPdf,
  scaledBetaN1Cdf,
  scaledBetaN1Pdf,
  scaledChiSquarePdf,
} from './densities'

describe('normalPdf', () => {
  it('N(0, 0,4) en 0 = 1/√(0,8π)', () => {
    expect(normalPdf(0, 0, 0.4)).toBeCloseTo(1 / Math.sqrt(0.8 * Math.PI), 14)
  })
  it('integra 1 para σ extremos', () => {
    for (const sigma of [0.1, 2, 5]) {
      expect(simpson((x) => normalPdf(x, 3, sigma ** 2), 3 - 12 * sigma, 3 + 12 * sigma)).toBeCloseTo(1, 9)
    }
  })
})

describe('chiSquarePdf', () => {
  it('fórmulas cerradas para ν = 1, 2, 4', () => {
    for (const x of [0.3, 1, 4.2]) {
      expect(chiSquarePdf(x, 1)).toBeCloseTo(Math.exp(-x / 2) / Math.sqrt(2 * Math.PI * x), 13)
      expect(chiSquarePdf(x, 2)).toBeCloseTo(0.5 * Math.exp(-x / 2), 13)
      expect(chiSquarePdf(x, 4)).toBeCloseTo((x * Math.exp(-x / 2)) / 4, 13)
    }
  })
  it('valores en 0: singularidad (ν=1), 1/2 (ν=2), 0 (ν>2)', () => {
    expect(chiSquarePdf(0, 1)).toBe(Infinity)
    expect(chiSquarePdf(0, 2)).toBe(0.5)
    expect(chiSquarePdf(0, 5)).toBe(0)
    expect(chiSquarePdf(-1, 3)).toBe(0)
  })
  it('estable y normalizada para ν grande (ν = 499)', () => {
    const nu = 499
    const total = simpson((x) => chiSquarePdf(x, nu), 0, nu + 20 * Math.sqrt(2 * nu))
    expect(total).toBeCloseTo(1, 9)
    expect(Number.isFinite(chiSquarePdf(nu, nu))).toBe(true)
  })
  it('ν = 1 integra 1 (cambio de variable x = u², la densidad es singular en 0)', () => {
    const total = simpson((u) => chiSquarePdf(u * u, 1) * 2 * u || 2 / Math.sqrt(2 * Math.PI), 0, 12)
    expect(total).toBeCloseTo(1, 9)
  })
})

describe('scaledChiSquarePdf', () => {
  it('f_Y(y) = f(y/a)/a e integra 1', () => {
    expect(scaledChiSquarePdf(1.6, 0.8, 4)).toBeCloseTo(chiSquarePdf(2, 4) / 0.8, 14)
    for (const [a, nu] of [
      [1, 4],
      [0.8, 4],
      [25, 9],
      [0.01 / 499, 499],
    ] as const) {
      const upper = a * (nu + 20 * Math.sqrt(2 * nu) + 20)
      expect(simpson((y) => scaledChiSquarePdf(y, a, nu), 0, upper)).toBeCloseTo(1, 8)
    }
  })
})

describe('binomialPmf', () => {
  it('Bernoulli p = 0,3, n = 10', () => {
    expect(binomialPmf(0, 10, 0.3)).toBeCloseTo(0.7 ** 10, 14)
    expect(binomialPmf(3, 10, 0.3)).toBeCloseTo(0.266827932, 9)
  })
  it('suma 1 y no negativa (tolerancia 1e−10)', () => {
    for (const n of [1, 2, 10, 75, 500]) {
      for (const p of [0.01, 0.3, 0.5, 0.99]) {
        let total = 0
        for (let k = 0; k <= n; k++) {
          const v = binomialPmf(k, n, p)
          expect(v).toBeGreaterThanOrEqual(0)
          total += v
        }
        expect(Math.abs(total - 1)).toBeLessThan(1e-10)
      }
    }
  })
  it('p = 0 y p = 1 son masas puntuales', () => {
    expect(binomialPmf(0, 20, 0)).toBe(1)
    expect(binomialPmf(1, 20, 0)).toBe(0)
    expect(binomialPmf(20, 20, 1)).toBe(1)
    expect(binomialPmf(19, 20, 1)).toBe(0)
  })
  it('fuera del soporte vale 0', () => {
    expect(binomialPmf(-1, 10, 0.3)).toBe(0)
    expect(binomialPmf(11, 10, 0.3)).toBe(0)
    expect(binomialPmf(2.5, 10, 0.3)).toBe(0)
  })
})

describe('scaledBetaN1', () => {
  it('máximo de 5 uniformes en (0, 1)', () => {
    expect(scaledBetaN1Cdf(0.5, 5, 1)).toBeCloseTo(1 / 32, 14)
    expect(scaledBetaN1Pdf(0.5, 5, 1)).toBeCloseTo(5 / 16, 14)
  })
  it('máximo corregido: soporte (0; 1,2)', () => {
    const c = (6 / 5) * 1
    expect(scaledBetaN1Pdf(1.1, 5, c)).toBeGreaterThan(0)
    expect(scaledBetaN1Pdf(1.2001, 5, c)).toBe(0)
    expect(simpson((t) => scaledBetaN1Pdf(t, 5, c), 0, c)).toBeCloseTo(1, 10)
  })
  it('n = 1 es uniforme y n = 500 está normalizada', () => {
    expect(scaledBetaN1Pdf(0.3, 1, 2)).toBe(0.5)
    expect(simpson((t) => scaledBetaN1Pdf(t, 500, 3), 0, 3, 200000)).toBeCloseTo(1, 6)
  })
})

import { describe, expect, it } from 'vitest'
import { logBinomialCoefficient, logFactorial, logGammaHalfInteger } from './special'

const LOG_SQRT_PI = 0.5 * Math.log(Math.PI)

describe('logFactorial', () => {
  it('valores conocidos', () => {
    expect(logFactorial(0)).toBe(0)
    expect(logFactorial(1)).toBe(0)
    expect(logFactorial(5)).toBeCloseTo(Math.log(120), 14)
    expect(logFactorial(99)).toBeCloseTo(359.1342053695754, 10)
  })
  it('rechaza argumentos inválidos', () => {
    expect(() => logFactorial(-1)).toThrow(RangeError)
    expect(() => logFactorial(1.5)).toThrow(RangeError)
  })
})

describe('logGammaHalfInteger', () => {
  it('semienteros conocidos', () => {
    expect(logGammaHalfInteger(0.5)).toBeCloseTo(LOG_SQRT_PI, 14)
    expect(logGammaHalfInteger(1.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI) / 2), 14)
    expect(logGammaHalfInteger(2.5)).toBeCloseTo(Math.log((3 * Math.sqrt(Math.PI)) / 4), 14)
  })
  it('enteros: Γ(k) = (k−1)!', () => {
    expect(logGammaHalfInteger(1)).toBe(0)
    expect(logGammaHalfInteger(6)).toBeCloseTo(Math.log(120), 14)
  })
  it('fórmula de duplicación de Legendre hasta ν/2 = 250', () => {
    for (const k of [1, 2, 7, 50, 125, 250]) {
      const lhs = logGammaHalfInteger(k) + logGammaHalfInteger(k + 0.5)
      const rhs = (1 - 2 * k) * Math.LN2 + LOG_SQRT_PI + logGammaHalfInteger(2 * k)
      expect(Math.abs(lhs - rhs) / Math.abs(rhs || 1)).toBeLessThan(1e-13)
    }
  })
  it('rechaza argumentos no semienteros', () => {
    expect(() => logGammaHalfInteger(0)).toThrow(RangeError)
    expect(() => logGammaHalfInteger(1.3)).toThrow(RangeError)
  })
})

describe('logBinomialCoefficient', () => {
  it('C(10, 3) = 120', () => {
    expect(Math.exp(logBinomialCoefficient(10, 3))).toBeCloseTo(120, 9)
    expect(logBinomialCoefficient(500, 0)).toBe(0)
  })
})

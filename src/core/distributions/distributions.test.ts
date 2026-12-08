import { describe, expect, it } from 'vitest'
import { countingRandom, createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { sampleMean, sampleVariance, simpson } from '../../test-utils/numeric'
import { bernoulli } from './bernoulli'
import { normal, standardNormal } from './normal'
import { distributions, familyOrder } from './registry'
import { areParamsValid, defaultParams } from './types'
import { uniform } from './uniform'

describe('registro de distribuciones', () => {
  it('defaults válidos y dentro del rango del slider', () => {
    for (const family of familyOrder) {
      const def = distributions[family]
      const params = defaultParams(def as never) as Record<string, number>
      expect(areParamsValid(def as never, params as never)).toBe(true)
      for (const spec of def.parameters) {
        const v = params[spec.id] as number
        expect(v).toBeGreaterThanOrEqual(spec.min)
        expect(v).toBeLessThanOrEqual(spec.max)
      }
    }
    expect(defaultParams(normal)).toEqual({ mu: 0, sigma: 2 })
    expect(defaultParams(bernoulli)).toEqual({ p: 0.3 })
    expect(defaultParams(uniform)).toEqual({ theta: 5 })
  })

  it('validación del dominio matemático', () => {
    expect(areParamsValid(normal, { mu: 0, sigma: 0 })).toBe(false)
    expect(areParamsValid(bernoulli, { p: 1.01 })).toBe(false)
    expect(areParamsValid(bernoulli, { p: 0 })).toBe(true)
    expect(areParamsValid(uniform, { theta: -1 })).toBe(false)
  })
})

describe('densidades poblacionales', () => {
  it('normal según la fórmula de la spec', () => {
    const [mu, sigma, x] = [1, 2, 2.5]
    const expected = Math.exp(-0.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI))
    expect(normal.density({ mu, sigma }, x)).toBeCloseTo(expected, 14)
  })
  it('uniforme integra 1 para θ extremos', () => {
    for (const theta of [0.5, 10]) {
      expect(uniform.density({ theta }, theta / 2)).toBe(1 / theta)
      expect(uniform.density({ theta }, theta + 0.01)).toBe(0)
      expect(simpson((x) => uniform.density({ theta }, x), 0, theta)).toBeCloseTo(1, 10)
    }
  })
  it('Bernoulli sin potencias ambiguas en p = 0 y p = 1', () => {
    expect(bernoulli.density({ p: 0 }, 0)).toBe(1)
    expect(bernoulli.density({ p: 0 }, 1)).toBe(0)
    expect(bernoulli.density({ p: 1 }, 1)).toBe(1)
    expect(bernoulli.density({ p: 0.3 }, 0) + bernoulli.density({ p: 0.3 }, 1)).toBe(1)
  })
})

describe('muestreo', () => {
  it('Box–Muller es finito aun con u = 0 y consume 2 uniformes por observación', () => {
    expect(Number.isFinite(standardNormal(() => 0))).toBe(true)
    const { rng, calls } = countingRandom(createSeededRandom(3))
    sampleIID({ family: 'normal', params: { mu: 0, sigma: 1 } }, 7, rng)
    expect(calls()).toBe(14)
  })

  it('genera exactamente n observaciones', () => {
    const rng = createSeededRandom(1)
    expect(sampleIID({ family: 'uniform', params: { theta: 2 } }, 500, rng)).toHaveLength(500)
    expect(() => sampleIID({ family: 'uniform', params: { theta: 2 } }, 0, rng)).toThrow(RangeError)
  })

  it('normal: momentos de 20 000 observaciones', () => {
    const x = sampleIID({ family: 'normal', params: { mu: 3, sigma: 2 } }, 20000, createSeededRandom(11))
    // Error estándar de la media: 2/√20000 ≈ 0,014
    expect(Math.abs(sampleMean(x) - 3)).toBeLessThan(0.06)
    expect(Math.abs(sampleVariance(x) / 4 - 1)).toBeLessThan(0.05)
  })

  it('Bernoulli: sólo 0/1 y degenerada en p = 0 y p = 1', () => {
    const rng = createSeededRandom(5)
    const x = sampleIID({ family: 'bernoulli', params: { p: 0.3 } }, 20000, rng)
    expect(x.every((v) => v === 0 || v === 1)).toBe(true)
    expect(Math.abs(sampleMean(x) - 0.3)).toBeLessThan(0.015)
    expect(sampleIID({ family: 'bernoulli', params: { p: 0 } }, 100, rng).every((v) => v === 0)).toBe(true)
    expect(sampleIID({ family: 'bernoulli', params: { p: 1 } }, 100, rng).every((v) => v === 1)).toBe(true)
  })

  it('uniforme: dentro de [0, θ)', () => {
    const x = sampleIID({ family: 'uniform', params: { theta: 0.5 } }, 20000, createSeededRandom(9))
    expect(x.every((v) => v >= 0 && v < 0.5)).toBe(true)
    expect(Math.abs(sampleMean(x) - 0.25)).toBeLessThan(0.006)
  })
})

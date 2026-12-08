import { describe, expect, it } from 'vitest'
import { countingRandom, createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { sampleMean, sampleVariance, simpson } from '../../test-utils/numeric'
import { exponential } from './exponential'
import { defaultParams } from './types'

describe('Exponencial(λ), parametrización por tasa', () => {
  it('default λ = 1 y densidad λe^(−λx)', () => {
    expect(defaultParams(exponential)).toEqual({ lambda: 1 })
    expect(exponential.density({ lambda: 2 }, 0)).toBe(2)
    expect(exponential.density({ lambda: 2 }, 1.5)).toBeCloseTo(2 * Math.exp(-3), 14)
    expect(exponential.density({ lambda: 2 }, -0.1)).toBe(0)
  })

  it('integra 1 para λ extremos', () => {
    for (const lambda of [0.1, 1, 5]) {
      expect(simpson((x) => exponential.density({ lambda }, x), 0, 50 / lambda)).toBeCloseTo(1, 9)
    }
  })

  it('ventana visible sugerida [0, q₀,₉₉₉] sin truncar el soporte', () => {
    const [lo, hi] = exponential.suggestedRange({ lambda: 1 })
    expect(lo).toBe(0)
    expect(1 - Math.exp(-hi)).toBeCloseTo(0.999, 12)
    expect(exponential.support({ lambda: 1 })).toEqual({ type: 'interval', lower: 0, upper: Infinity })
  })

  it('muestreo: finito con u→1, no negativo, una uniforme por observación, momentos', () => {
    expect(Number.isFinite(exponential.sampleOne({ lambda: 1 }, () => 1 - Number.EPSILON / 2))).toBe(true)
    expect(exponential.sampleOne({ lambda: 1 }, () => 0)).toBe(0)
    const { rng, calls } = countingRandom(createSeededRandom(8))
    const x = sampleIID({ family: 'exponential', params: { lambda: 2 } }, 20000, rng)
    expect(calls()).toBe(20000)
    expect(x.every((v) => v >= 0)).toBe(true)
    // Media 1/λ = 0,5; varianza 1/λ² = 0,25
    expect(Math.abs(sampleMean(x) - 0.5)).toBeLessThan(4 * Math.sqrt(0.25 / 20000))
    expect(Math.abs(sampleVariance(x) / 0.25 - 1)).toBeLessThan(0.06)
  })
})

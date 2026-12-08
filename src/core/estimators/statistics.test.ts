import { describe, expect, it } from 'vitest'
import {
  maximum,
  maximumCorrected,
  mean,
  median,
  twiceMean,
  varianceCorrected,
  varianceMle,
} from './statistics'

describe('estadísticos (§9.1)', () => {
  it('x = [−2, 1, 3, 0, 2]', () => {
    const x = [-2, 1, 3, 0, 2]
    expect(mean(x)).toBeCloseTo(0.8, 14)
    expect(median(x)).toBe(1)
    expect(varianceCorrected(x)).toBeCloseTo(3.7, 14)
    expect(varianceMle(x)).toBeCloseTo(2.96, 14)
  })

  it('x = [0, 1, 1, 0, 1]', () => {
    expect(mean([0, 1, 1, 0, 1])).toBeCloseTo(0.6, 14)
  })

  it('x = [0.5, 1, 3, 4, 4.5]', () => {
    const x = [0.5, 1, 3, 4, 4.5]
    expect(maximum(x)).toBe(4.5)
    expect(maximumCorrected(x)).toBeCloseTo(5.4, 14)
    expect(twiceMean(x)).toBeCloseTo(5.2, 14)
  })

  it('mediana con n par: promedio de los centrales ordenados', () => {
    expect(median([4, -1, 10, 2])).toBe(3)
    expect(median([7])).toBe(7)
  })

  it('varianzas de datos idénticos valen 0 (nunca negativas)', () => {
    const x = Array.from({ length: 50 }, () => 1e8 + 0.1)
    expect(varianceCorrected(x)).toBe(0)
    expect(varianceMle(x)).toBe(0)
  })

  it('varianza estable con un desplazamiento grande', () => {
    const shifted = [-2, 1, 3, 0, 2].map((v) => v + 1e9)
    expect(varianceCorrected(shifted)).toBeCloseTo(3.7, 6)
  })

  it('exige el tamaño mínimo', () => {
    expect(() => varianceCorrected([1])).toThrow(RangeError)
    expect(() => varianceMle([1])).toThrow(RangeError)
    expect(() => mean([])).toThrow(RangeError)
  })

  it('no modifica la muestra', () => {
    const x = [3, 1, 2]
    median(x)
    expect(x).toEqual([3, 1, 2])
  })
})

describe('inversa de la media (MV de λ)', () => {
  it('x = [0.5, 1, 1.5, 2, 5]: x̄ = 2, λ̂ = 0,5', async () => {
    const { reciprocalMean } = await import('./statistics')
    expect(reciprocalMean([0.5, 1, 1.5, 2, 5])).toBeCloseTo(0.5, 14)
    expect(reciprocalMean([0.25])).toBe(4)
    expect(() => reciprocalMean([0, 0])).toThrow(RangeError)
  })

  it('corregida: λ̃ = (n − 1)/Σxᵢ, n ≥ 2', async () => {
    const { reciprocalMeanCorrected } = await import('./statistics')
    expect(reciprocalMeanCorrected([0.5, 1, 1.5, 2, 5])).toBeCloseTo(0.4, 14)
    expect(() => reciprocalMeanCorrected([3])).toThrow(RangeError)
  })
})

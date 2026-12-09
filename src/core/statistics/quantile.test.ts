import { describe, expect, it } from 'vitest'
import { chiSquarePdf, normalPdf } from './densities'
import { numericQuantile } from './quantile'

describe('numericQuantile (sólo para escalas)', () => {
  it('cuantiles 0,99 de χ² conocidos', () => {
    expect(numericQuantile((x) => chiSquarePdf(x, 1), 0, 5, 0.99)).toBeCloseTo(6.6349, 1)
    expect(numericQuantile((x) => chiSquarePdf(x, 4), 0, 5, 0.99)).toBeCloseTo(13.2767, 1)
    expect(numericQuantile((x) => chiSquarePdf(x, 9), 0, 5, 0.99)).toBeCloseTo(21.666, 1)
  })
  it('extiende el límite superior si hace falta', () => {
    expect(numericQuantile((x) => normalPdf(x, 0, 1), -10, -5, 0.975)).toBeCloseTo(1.96, 1)
  })
})

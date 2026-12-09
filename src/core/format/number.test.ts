import { describe, expect, it } from 'vitest'
import { formatInteger, formatPercent, formatNumber, texNumber } from './number'

describe('formatNumber', () => {
  it('usa coma decimal', () => {
    expect(formatNumber(0.8)).toBe('0,8')
    expect(formatNumber(2.96)).toBe('2,96')
    expect(formatNumber(-1.25)).toBe('−1,25')
  })

  it('limita cifras significativas sin redondear la parte entera', () => {
    expect(formatNumber(0.266827932)).toBe('0,2668')
    expect(formatNumber(12345.678)).toBe('12.346')
  })

  it('no muestra como 0 un valor positivo pequeño', () => {
    expect(formatNumber(1.234e-7)).toBe('1,234 × 10⁻⁷')
    expect(formatNumber(0.7 ** 10)).toBe('0,02825')
  })

  it('maneja casos especiales', () => {
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(Number.NaN)).toBe('—')
    expect(formatNumber(Infinity)).toBe('∞')
  })

  it('corrige el redondeo de la mantisa', () => {
    expect(formatNumber(9.99999e-5)).toBe('1 × 10⁻⁴')
  })
})

describe('formatInteger', () => {
  it('agrupa miles', () => {
    expect(formatInteger(20000)).toBe('20.000')
    expect(formatInteger(1000)).toBe('1.000')
    expect(formatInteger(0)).toBe('0')
  })
})

describe('texNumber', () => {
  it('protege separadores para KaTeX', () => {
    expect(texNumber(0.8)).toBe('0{,}8')
    expect(texNumber(12345.6)).toBe('12{.}346')
    expect(texNumber(1.5e-6)).toBe('1{,}5 \\times 10^{-6}')
  })
})

describe('signo menos', () => {
  it('usa U+2212 en texto y «-» en TeX', () => {
    expect(formatNumber(-0.1853)).toBe('−0,1853')
    expect(texNumber(-0.1853)).toBe('-0{,}1853')
    expect(formatNumber(-2.5e-6)).toBe('−2,5 × 10⁻⁶')
  })
})

describe('formatPercent', () => {
  it('coma decimal, espacio duro y sin ceros finales', () => {
    expect(formatPercent(0.942)).toBe('94,2 %')
    expect(formatPercent(0.95)).toBe('95 %')
    expect(formatPercent(0.975)).toBe('97,5 %')
    expect(formatPercent(1)).toBe('100 %')
    expect(formatPercent(0)).toBe('0 %')
  })
  it('no redondea a 100 % ni a 0 % lo que no lo es', () => {
    expect(formatPercent(19_999 / 20_000)).toBe('99,9 %')
    expect(formatPercent(1 / 20_000)).toBe('0,1 %')
  })
})

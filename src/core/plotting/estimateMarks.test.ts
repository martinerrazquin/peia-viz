import { describe, expect, it } from 'vitest'
import { buildEstimateMarks } from './estimateMarks'

const bins = { origin: 0, width: 1 }

describe('buildEstimateMarks', () => {
  it('B = 0: vacío', () => {
    expect(buildEstimateMarks({ values: [], domain: [0, 10], bins, lattice: null, quantitative: false }).kind).toBe('empty')
  })

  it('puntos apilados por bin en orden de llegada; la última es la de arriba de su pila', () => {
    const m = buildEstimateMarks({ values: [2.2, 2.7, 5.1, 2.9], domain: [0, 10], bins, lattice: null, quantitative: false })
    if (m.kind !== 'dots') throw new Error()
    expect(m.dots.map((d) => [d.x, d.level, d.isLast])).toEqual([
      [2.5, 0, false],
      [2.5, 1, false],
      [5.5, 0, false],
      [2.5, 2, true],
    ])
    expect(m.unit).toBe(1)
    expect(m.top).toBe(3)
  })

  it('escala de densidad: cada punto mide 1/(BΔ) y el tope de la pila es c/(BΔ)', () => {
    const m = buildEstimateMarks({
      values: [2.2, 2.7, 5.1, 2.9],
      domain: [0, 10],
      bins: { origin: 0, width: 0.5 },
      lattice: null,
      quantitative: true,
    })
    if (m.kind !== 'dots') throw new Error()
    expect(m.unit).toBe(1 / (4 * 0.5))
    expect(m.top).toBe(2 / (4 * 0.5)) // 2,7 y 2,9 comparten el bin [2,5; 3)
  })

  it('B ≥ 100: histograma de densidad que integra 1 sin perder realizaciones', () => {
    const values = Array.from({ length: 150 }, (_, i) => (i % 10) + 0.5)
    const m = buildEstimateMarks({ values, domain: [0, 10], bins, lattice: null, quantitative: false })
    if (m.kind !== 'bars') throw new Error()
    expect(m.bars.reduce((s, b) => s + b.count, 0)).toBe(150)
    expect(m.bars.reduce((s, b) => s + b.height * (b.x1 - b.x0), 0)).toBeCloseTo(1, 12)
  })

  it('retícula: puntos en k/n y luego frecuencias relativas c_k/B', () => {
    const keys = [3, 3, 5]
    const dots = buildEstimateMarks({
      values: keys.map((k) => k / 10),
      domain: [0, 1],
      bins: null,
      lattice: { keys, n: 10 },
      quantitative: true,
    })
    if (dots.kind !== 'dots') throw new Error()
    expect(dots.dots.map((d) => d.x)).toEqual([0.3, 0.3, 0.5])
    expect(dots.unit).toBeCloseTo(1 / 3, 14)

    const many = Array.from({ length: 200 }, (_, i) => (i < 50 ? 2 : 4))
    const bars = buildEstimateMarks({
      values: many.map((k) => k / 10),
      domain: [0, 1],
      bins: null,
      lattice: { keys: many, n: 10 },
      quantitative: false,
    })
    if (bars.kind !== 'bars') throw new Error()
    expect(bars.bars.map((b) => [b.count, b.height])).toEqual([
      [50, 0.25],
      [150, 0.75],
    ])
    expect(bars.bars[1]?.containsLast).toBe(true)
  })

  it('valores fuera del eje: no se dibujan pero cuentan en B', () => {
    const values = [...Array.from({ length: 99 }, () => 1.5), 50]
    const m = buildEstimateMarks({ values, domain: [0, 10], bins, lattice: null, quantitative: false })
    if (m.kind !== 'bars') throw new Error()
    expect(m.bars).toHaveLength(1)
    expect(m.bars[0]?.height).toBeCloseTo(99 / 100, 14)
  })
})

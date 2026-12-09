import { scaleLinear } from 'd3-scale'
import { describe, expect, it } from 'vitest'
import { MAX_STACK_ROWS, newestFirst, rowCenter, rowGeometry, segmentGeometry } from './stackLayout'

describe('pila de intervalos: geometría', () => {
  it('filas de alto fijo según el máximo, no según cuántas hay', () => {
    const g = rowGeometry(412, MAX_STACK_ROWS) // 12 px reservados arriba
    expect(g.pitch).toBe(4)
    expect(g.thickness).toBeCloseTo(2.48, 10)
    expect(g.thickness).toBeLessThan(g.pitch) // queda hueco entre filas
    expect(g.newestThickness).toBeGreaterThan(g.thickness)
    expect(rowGeometry(72, 100).thickness).toBe(1) // grosor mínimo legible
    expect(rowCenter(0, g)).toBe(14)
    expect(rowCenter(99, g)).toBe(410)
  })

  it('el más nuevo arriba y sólo los últimos maxRows', () => {
    const items = Array.from({ length: 105 }, (_, i) => i + 1)
    const rows = newestFirst(items, 100)
    expect(rows).toHaveLength(100)
    expect(rows[0]).toBe(105)
    expect(rows.at(-1)).toBe(6)
    expect(newestFirst([1, 2, 3], 100)).toEqual([3, 2, 1])
    expect(items).toHaveLength(105) // no modifica la entrada
  })

  it('recorta al eje visible y marca los lados recortados', () => {
    const x = scaleLinear().domain([-4, 4]).range([0, 800])
    const range = [0, 800] as const
    expect(segmentGeometry({ lower: -1, upper: 1 }, x, range)).toEqual({
      x0: 300,
      x1: 500,
      clippedLeft: false,
      clippedRight: false,
    })
    expect(segmentGeometry({ lower: -9, upper: 2 }, x, range)).toMatchObject({ x0: 0, clippedLeft: true, clippedRight: false })
    expect(segmentGeometry({ lower: 3, upper: 1e6 }, x, range)).toMatchObject({ x1: 800, clippedRight: true })
    // Totalmente fuera: ancho 0 pero se marca el recorte (no se descarta).
    expect(segmentGeometry({ lower: 5, upper: 6 }, x, range)).toEqual({
      x0: 800,
      x1: 800,
      clippedLeft: false,
      clippedRight: true,
    })
  })
})

/**
 * Geometría (en unidades de datos) de la distribución empírica de las
 * estimaciones. Puro y testeable: el componente sólo traduce a píxeles.
 *
 * - B < umbral: un punto por estimación, apilado en su bin (continuas) o en su
 *   posición k/n (retícula). Si `quantitative`, la pila de cada bin mide
 *   c_j/(B·Δ_j) (densidad) o c_k/B (frecuencia relativa), en la misma escala
 *   que la referencia teórica; si no, la altura es sólo un conteo visual.
 * - B ≥ umbral: histograma de densidad c_j/(B·Δ) (continuas) o barras de
 *   frecuencia relativa c_k/B (retícula).
 *
 * Todas las realizaciones cuentan en B (también las que quedan fuera del eje).
 */
import { type BinSpec, binCenter, binIndex, binLeft } from './binning'
import type { Domain } from './domains'

export interface DotMark {
  /** Centro horizontal de la columna (centro del bin o k/n). */
  x: number
  /** Posición en la pila (0 = base), en orden de llegada. */
  level: number
  isLast: boolean
  /** Índice de la estimación en `values`. */
  index: number
}

export interface BarMark {
  x0: number
  x1: number
  /** Densidad (continuas) o frecuencia relativa (retícula). */
  height: number
  count: number
  containsLast: boolean
}

export type EstimateMarks =
  | { kind: 'empty' }
  | {
      kind: 'dots'
      dots: DotMark[]
      /** Altura de un punto en unidades del eje: 1/(BΔ), 1/B, o 1 (conteo no cuantitativo). */
      unit: number
      quantitative: boolean
      /** Ancho de la columna en unidades de datos (bin o paso de la retícula). */
      columnWidth: number
      maxCount: number
      top: number
    }
  | { kind: 'bars'; bars: BarMark[]; top: number; lattice: boolean }

export interface EstimateMarksInput {
  values: readonly number[]
  domain: Domain
  /** Bins para estimadores continuos. */
  bins: BinSpec | null
  /** Retícula: claves enteras k (alineadas con `values`) y n (coordenada k/n). */
  lattice: { keys: readonly number[]; n: number } | null
  /** ¿Escala cuantitativa común con una referencia teórica? */
  quantitative: boolean
  /** Umbral de B para pasar de puntos a barras (100 por defecto). */
  aggregateThreshold?: number
}

export function buildEstimateMarks({
  values,
  domain,
  bins,
  lattice,
  quantitative,
  aggregateThreshold = 100,
}: EstimateMarksInput): EstimateMarks {
  const total = values.length
  if (total === 0) return { kind: 'empty' }
  const lastIndex = total - 1

  // Columna de cada estimación: índice de bin o clave k.
  let columnOf: (i: number) => number
  let columnX0: (c: number) => number
  let columnX1: (c: number) => number
  let columnCenter: (c: number) => number
  let columnWidth: number
  if (lattice) {
    const step = 1 / lattice.n
    columnOf = (i) => lattice.keys[i] as number
    columnCenter = (k) => k / lattice.n
    columnX0 = (k) => k / lattice.n - step / 2
    columnX1 = (k) => k / lattice.n + step / 2
    columnWidth = step
  } else {
    if (!bins) throw new Error('Se requieren bins para estimadores continuos')
    columnOf = (i) => binIndex(bins, values[i] as number)
    columnCenter = (j) => binCenter(bins, j)
    columnX0 = (j) => binLeft(bins, j)
    columnX1 = (j) => binLeft(bins, j + 1)
    columnWidth = bins.width
  }

  const visible = (i: number) => {
    const v = values[i] as number
    return v >= domain[0] && v <= domain[1]
  }

  const counts = new Map<number, number>()
  const visibleColumns = new Set<number>()
  const levels: { column: number; level: number; index: number }[] = []
  for (let i = 0; i < total; i++) {
    const column = columnOf(i)
    const level = counts.get(column) ?? 0
    counts.set(column, level + 1)
    if (visible(i)) {
      visibleColumns.add(column)
      levels.push({ column, level, index: i })
    }
  }
  const lastColumn = columnOf(lastIndex)
  let maxCount = 0
  for (const column of visibleColumns) maxCount = Math.max(maxCount, counts.get(column) ?? 0)

  if (total < aggregateThreshold) {
    const unit = !quantitative ? 1 : lattice ? 1 / total : 1 / (total * columnWidth)
    return {
      kind: 'dots',
      dots: levels.map((l) => ({ x: columnCenter(l.column), level: l.level, isLast: l.index === lastIndex, index: l.index })),
      unit,
      quantitative,
      columnWidth,
      maxCount,
      top: maxCount * unit,
    }
  }

  const bars: BarMark[] = []
  let top = 0
  for (const [column, count] of counts) {
    const center = columnCenter(column)
    if (center < domain[0] || center > domain[1]) continue
    const height = lattice ? count / total : count / (total * columnWidth)
    top = Math.max(top, height)
    bars.push({ x0: columnX0(column), x1: columnX1(column), height, count, containsLast: column === lastColumn })
  }
  bars.sort((a, b) => a.x0 - b.x0)
  return { kind: 'bars', bars, top, lattice: lattice !== null }
}

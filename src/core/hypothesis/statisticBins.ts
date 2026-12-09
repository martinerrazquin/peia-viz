import type { BinSpec } from '../plotting/binning'
import type { RejectionRegion } from './types'

/**
 * Alinea los bins con los valores críticos: un borde en cada uno (en los dos,
 * si hay dos colas, ajustando apenas el ancho). Así ninguna barra del
 * histograma queda partida entre «rechaza» y «no rechaza».
 */
export function alignBins(spec: BinSpec, region: RejectionRegion): BinSpec {
  const { lower, upper } = region
  if (lower !== null && upper !== null) {
    const span = upper - lower
    const count = Math.max(1, Math.round(span / spec.width))
    return { origin: lower, width: span / count }
  }
  const edge = lower ?? upper
  return edge === null ? spec : { origin: edge, width: spec.width }
}

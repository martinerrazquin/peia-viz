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

/**
 * Bins del estadístico score de p: uno por valor posible, centrado en
 * z_k = (k/n − p₀)/se. Su ancho es el paso de la retícula, 1/(n·se), así que
 * la altura c_k/(B·ancho) es comparable con la densidad normal bajo H₀.
 * Cada barra corresponde a un único k y por lo tanto a una única decisión.
 */
export function scoreLatticeBins(n: number, nullValue: number): BinSpec {
  const se = Math.sqrt((nullValue * (1 - nullValue)) / n)
  const width = 1 / (n * se)
  return { origin: -nullValue / se - width / 2, width }
}

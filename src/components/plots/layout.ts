import { scaleLinear, type ScaleLinear } from 'd3-scale'
import type { Domain } from '../../core/plotting/domains'

/** Márgenes comunes: todos los gráficos de una vista alinean su área útil. */
export const PLOT_MARGIN = { top: 14, right: 18, bottom: 30, left: 52 } as const

export interface PlotLayout {
  width: number
  height: number
  innerWidth: number
  innerHeight: number
  x: ScaleLinear<number, number>
}

export function makeLayout(width: number, height: number, domain: Domain): PlotLayout {
  const innerWidth = Math.max(10, width - PLOT_MARGIN.left - PLOT_MARGIN.right)
  const innerHeight = Math.max(10, height - PLOT_MARGIN.top - PLOT_MARGIN.bottom)
  const x = scaleLinear().domain([domain[0], domain[1]]).range([0, innerWidth])
  return { width, height, innerWidth, innerHeight, x }
}

/** Cantidad de ticks según el ancho (≈ uno cada 80 px). */
export function tickCount(pixels: number, spacing = 80): number {
  return Math.max(2, Math.floor(pixels / spacing))
}

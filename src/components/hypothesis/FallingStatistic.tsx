/**
 * Animación del estadístico nuevo: nace bajo la fórmula que lo calculó y cae
 * a su lugar en el eje del gráfico del estadístico (VIS-04, VIS-05).
 */
import { easeCubicInOut } from 'd3-ease'
import { makeLayout, PLOT_MARGIN } from '../plots/layout'
import type { Domain } from '../../core/plotting/domains'

export interface FallingGeometry {
  width: number
  plotTop: number
  plotHeight: number
  formulaBottom: number
}

interface FallingStatisticProps {
  progress: number
  value: number
  rejects: boolean
  geometry: FallingGeometry
  domain: Domain
}

export function FallingStatistic({ progress, value, rejects, geometry: g, domain }: FallingStatisticProps) {
  const plot = makeLayout(g.width, g.plotHeight, domain)
  const px = PLOT_MARGIN.left + Math.min(plot.innerWidth, Math.max(0, plot.x(value)))
  const startY = g.formulaBottom + 10
  const endY = g.plotTop + PLOT_MARGIN.top + plot.innerHeight - 5
  const y = startY + (endY - startY) * easeCubicInOut(progress)
  return <circle className={`moving-statistic${rejects ? ' is-rejects' : ''}`} cx={px} cy={y} r={6} />
}

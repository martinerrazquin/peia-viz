/**
 * Capa de animación de VIS-04: partículas de muestreo (compartidas) y el
 * estadístico nuevo, que nace bajo la fórmula y cae a su lugar en el eje del
 * gráfico del estadístico.
 */
import { easeCubicInOut } from 'd3-ease'
import type { PopulationGeometry } from '../../components/experiment/geometry'
import { type SamplingGeometry, SamplingParticles } from '../../components/experiment/SamplingParticles'
import { useRunnerFrame } from '../../components/experiment/useRunnerFrame'
import { makeLayout, PLOT_MARGIN } from '../../components/plots/layout'
import type { Domain } from '../../core/plotting/domains'
import type { TestsController } from './controller'
import type { TestsState } from './state'

export interface OverlayGeometry extends SamplingGeometry {
  plotTop: number
  plotHeight: number
  formulaBottom: number
}

interface AnimationOverlayProps {
  controller: TestsController
  pending: TestsState['pending']
  /** Estadístico de la réplica en curso (con los ajustes vigentes). */
  pendingStatistic: number | null
  rejects: boolean
  geometry: OverlayGeometry | null
  populationDomain: Domain
  statisticDomain: Domain
  population: PopulationGeometry
  discrete: boolean
  reducedMotion: boolean
}

export function AnimationOverlay(props: AnimationOverlayProps) {
  const { controller, pending, pendingStatistic, geometry: g, reducedMotion } = props
  const frame = useRunnerFrame(controller)
  if (!frame || !pending || !g || reducedMotion) return null
  const svg = (children: React.ReactNode) => (
    <svg className="animation-overlay" width={g.width} height={g.plotTop + g.plotHeight} aria-hidden="true">
      {children}
    </svg>
  )
  if (frame.phase === 'sampling') {
    return svg(
      <SamplingParticles
        progress={frame.progress}
        observations={pending.observations}
        geometry={g}
        domain={props.populationDomain}
        population={props.population}
        discrete={props.discrete}
      />,
    )
  }
  if (frame.phase === 'accumulating' && pendingStatistic !== null) {
    const plot = makeLayout(g.width, g.plotHeight, props.statisticDomain)
    const px = PLOT_MARGIN.left + Math.min(plot.innerWidth, Math.max(0, plot.x(pendingStatistic)))
    const startY = g.formulaBottom + 10
    const endY = g.plotTop + PLOT_MARGIN.top + plot.innerHeight - 5
    const y = startY + (endY - startY) * easeCubicInOut(frame.progress)
    return svg(<circle className={`moving-statistic${props.rejects ? ' is-rejects' : ''}`} cx={px} cy={y} r={6} />)
  }
  return null
}

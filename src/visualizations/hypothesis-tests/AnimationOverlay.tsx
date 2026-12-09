/**
 * Capa de animación de VIS-04: partículas de muestreo (compartidas) y el
 * estadístico nuevo, que nace bajo la fórmula y cae a su lugar en el eje del
 * gráfico del estadístico.
 */
import type { PopulationGeometry } from '../../components/experiment/geometry'
import { type SamplingGeometry, SamplingParticles } from '../../components/experiment/SamplingParticles'
import { useRunnerFrame } from '../../components/experiment/useRunnerFrame'
import { type FallingGeometry, FallingStatistic } from '../../components/hypothesis/FallingStatistic'
import type { Domain } from '../../core/plotting/domains'
import type { TestsController } from './controller'
import type { TestsState } from './state'

export interface OverlayGeometry extends SamplingGeometry, FallingGeometry {}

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
    return svg(
      <FallingStatistic
        progress={frame.progress}
        value={pendingStatistic}
        rejects={props.rejects}
        geometry={g}
        domain={props.statisticDomain}
      />,
    )
  }
  return null
}

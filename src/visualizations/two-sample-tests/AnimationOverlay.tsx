/**
 * Capa de animación de VIS-05: partículas de cada población a su muestra, en
 * simultáneo, y el estadístico nuevo, que cae de la fórmula al gráfico.
 */
import type { PopulationGeometry } from '../../components/experiment/geometry'
import { type ColumnGeometry, TwoSamplingParticles } from '../../components/experiment/TwoSamplingParticles'
import { useRunnerFrame } from '../../components/experiment/useRunnerFrame'
import { type FallingGeometry, FallingStatistic } from '../../components/hypothesis/FallingStatistic'
import type { Domain } from '../../core/plotting/domains'
import type { TwoSampleTestsController } from './controller'
import type { TwoSampleTestsState } from './state'

export interface OverlayGeometry extends FallingGeometry {
  columns: readonly [ColumnGeometry, ColumnGeometry]
}

interface AnimationOverlayProps {
  controller: TwoSampleTestsController
  pending: TwoSampleTestsState['pending']
  pendingStatistic: number | null
  rejects: boolean
  geometry: OverlayGeometry | null
  populationDomain: Domain
  statisticDomain: Domain
  populations: readonly [PopulationGeometry, PopulationGeometry]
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
      <TwoSamplingParticles
        progress={frame.progress}
        observations={pending.observations}
        columns={g.columns}
        domain={props.populationDomain}
        populations={props.populations}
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

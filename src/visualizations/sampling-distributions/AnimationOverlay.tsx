/**
 * Capa de animación de VIS-01 sobre la columna de gráficos: las partículas de
 * muestreo (compartidas) y la estimación como un objeto nuevo que viaja al
 * gráfico inferior.
 */
import { easeCubicInOut } from 'd3-ease'
import type { PopulationGeometry } from '../../components/experiment/geometry'
import { type SamplingGeometry, SamplingParticles } from '../../components/experiment/SamplingParticles'
import { useRunnerFrame } from '../../components/experiment/useRunnerFrame'
import { makeLayout, PLOT_MARGIN } from '../../components/plots/layout'
import type { Domain } from '../../core/plotting/domains'
import type { SamplingController } from './controller'
import type { SamplingState } from './state'

export interface OverlayGeometry extends SamplingGeometry {
  distributionTop: number
  /** Centro vertical del valor junto a la fórmula. */
  formulaY: number
  distributionHeight: number
}

interface AnimationOverlayProps {
  controller: SamplingController
  pending: SamplingState['pending']
  geometry: OverlayGeometry | null
  populationDomain: Domain
  estimatorDomain: Domain
  population: PopulationGeometry
  discrete: boolean
  sameUnits: boolean
  reducedMotion: boolean
}

export function AnimationOverlay({
  controller,
  pending,
  geometry,
  populationDomain,
  estimatorDomain,
  population,
  discrete,
  sameUnits,
  reducedMotion,
}: AnimationOverlayProps) {
  const frame = useRunnerFrame(controller)
  if (!frame || !pending || !geometry || reducedMotion) return null
  const g = geometry
  const svg = (children: React.ReactNode) => (
    <svg className="animation-overlay" width={g.width} height={g.distributionTop + g.distributionHeight} aria-hidden="true">
      {children}
    </svg>
  )

  if (frame.phase === 'sampling') {
    return svg(
      <SamplingParticles
        progress={frame.progress}
        observations={pending.observations}
        geometry={g}
        domain={populationDomain}
        population={population}
        discrete={discrete}
      />,
    )
  }

  if (frame.phase === 'accumulating') {
    const popLayout = makeLayout(g.width, g.populationHeight, populationDomain)
    const distLayout = makeLayout(g.width, g.distributionHeight, estimatorDomain)
    const clampX = (px: number, range: number) => Math.min(range, Math.max(0, px))
    const endX = PLOT_MARGIN.left + clampX(distLayout.x(pending.estimate), distLayout.innerWidth)
    const endY = g.distributionTop + PLOT_MARGIN.top + distLayout.innerHeight - 4
    // Mismas unidades: parte del eje de la muestra en su x. Otras unidades (σ², λ): parte del
    // valor calculado junto a la fórmula, sin fingir continuidad de coordenadas.
    const startX = sameUnits ? PLOT_MARGIN.left + clampX(popLayout.x(pending.estimate), popLayout.innerWidth) : endX
    const startY = sameUnits ? g.sampleTop + PLOT_MARGIN.top + makeLayout(g.width, g.sampleHeight, populationDomain).innerHeight : g.formulaY
    const t = easeCubicInOut(frame.progress)
    return svg(<circle className="moving-estimate" cx={startX + (endX - startX) * t} cy={startY + (endY - startY) * t} r={5} />)
  }
  return null
}

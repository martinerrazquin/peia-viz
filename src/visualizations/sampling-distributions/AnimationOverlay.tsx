/**
 * Capa de animación sobre la columna de gráficos. Dibuja sólo observaciones
 * reales de la réplica en curso (nunca puntos tomados de la curva) y la
 * estimación como un objeto nuevo que viaja al gráfico inferior.
 */
import { scaleLinear } from 'd3-scale'
import { easeCubicInOut } from 'd3-ease'
import { makeLayout, PLOT_MARGIN } from '../../components/plots/layout'
import { formatInteger } from '../../core/format/number'
import type { Domain } from '../../core/plotting/domains'
import { MAX_ANIMATED_OBSERVATIONS } from './config'
import type { SamplingController } from './controller'
import { type PopulationGeometry, sampleLayoutFor } from './plots/geometry'
import type { PendingReplica } from './state'
import { useFrame } from './useSamplingController'

export interface OverlayGeometry {
  width: number
  /** Desplazamiento vertical (px) de cada gráfico dentro de la columna. */
  populationTop: number
  sampleTop: number
  distributionTop: number
  /** Centro vertical del valor junto a la fórmula. */
  formulaY: number
  populationHeight: number
  sampleHeight: number
  distributionHeight: number
}

interface AnimationOverlayProps {
  controller: SamplingController
  pending: PendingReplica | null
  geometry: OverlayGeometry | null
  populationDomain: Domain
  estimatorDomain: Domain
  population: PopulationGeometry
  discrete: boolean
  sameUnits: boolean
  reducedMotion: boolean
}

/** Índices animados: todos si n ≤ 40; si no, 40 observaciones reales repartidas en la muestra. */
function animatedIndices(n: number): number[] {
  if (n <= MAX_ANIMATED_OBSERVATIONS) return Array.from({ length: n }, (_, i) => i)
  return Array.from({ length: MAX_ANIMATED_OBSERVATIONS }, (_, j) => Math.floor((j * n) / MAX_ANIMATED_OBSERVATIONS))
}

const STAGGER = 0.45
const TRAVEL = 0.55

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
  const frame = useFrame(controller)
  if (!frame || !pending || !geometry || reducedMotion) return null
  const g = geometry
  const popLayout = makeLayout(g.width, g.populationHeight, populationDomain)
  const yPop = scaleLinear().domain([0, population.yTop]).range([popLayout.innerHeight, 0])
  const n = pending.observations.length

  if (frame.phase === 'sampling') {
    const sample = sampleLayoutFor(populationDomain, pending.observations, discrete, g.width, g.sampleHeight)
    const radius = sample.mode === 'dots' ? sample.radius : 3
    const indices = animatedIndices(n)
    const m = indices.length
    return (
      <svg className="animation-overlay" width={g.width} height={g.distributionTop + g.distributionHeight} aria-hidden="true">
        {indices.map((i, j) => {
          const end = sample.positions[i]
          if (!end) return null // fuera del eje: se cuenta en la marca de desborde
          const t = Math.min(1, Math.max(0, (frame.progress - (STAGGER * j) / m) / TRAVEL))
          if (t <= 0) return null
          const v = pending.observations[i] as number
          const height = population.isPmf ? population.density(v) : Math.min(population.density(v), population.yTop)
          const startY = g.populationTop + PLOT_MARGIN.top + yPop(height)
          const endY = g.sampleTop + PLOT_MARGIN.top + end.cy
          const cx = PLOT_MARGIN.left + end.cx // x se conserva: misma escala en población y muestra
          const cy = startY + (endY - startY) * easeCubicInOut(t)
          return <circle key={i} className="particle" cx={cx} cy={cy} r={radius} />
        })}
        {n > MAX_ANIMATED_OBSERVATIONS && (
          <text className="overlay-note" x={PLOT_MARGIN.left} y={g.sampleTop + 10}>
            {`n = ${formatInteger(n)}: se animan ${MAX_ANIMATED_OBSERVATIONS} observaciones; el resto se incorpora sin animar`}
          </text>
        )}
      </svg>
    )
  }

  if (frame.phase === 'accumulating') {
    const distLayout = makeLayout(g.width, g.distributionHeight, estimatorDomain)
    const clampX = (px: number, range: number) => Math.min(range, Math.max(0, px))
    const endX = PLOT_MARGIN.left + clampX(distLayout.x(pending.estimate), distLayout.innerWidth)
    const endY = g.distributionTop + PLOT_MARGIN.top + distLayout.innerHeight - 4
    // Mismas unidades: parte del eje de la muestra en su x. Otras unidades (σ², λ): parte del
    // valor calculado junto a la fórmula, sin fingir continuidad de coordenadas.
    const startX = sameUnits ? PLOT_MARGIN.left + clampX(popLayout.x(pending.estimate), popLayout.innerWidth) : endX
    const startY = sameUnits ? g.sampleTop + PLOT_MARGIN.top + makeLayout(g.width, g.sampleHeight, populationDomain).innerHeight : g.formulaY
    const t = easeCubicInOut(frame.progress)
    return (
      <svg className="animation-overlay" width={g.width} height={g.distributionTop + g.distributionHeight} aria-hidden="true">
        <circle className="moving-estimate" cx={startX + (endX - startX) * t} cy={startY + (endY - startY) * t} r={5} />
      </svg>
    )
  }
  return null
}

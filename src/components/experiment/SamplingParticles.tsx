/**
 * Partículas de la fase de muestreo: cada observación REAL de la réplica en
 * curso parte de la curva poblacional (a la altura de su densidad, misma x) y
 * cae a su lugar en el gráfico de la muestra. Nunca se dibujan puntos
 * tomados de la curva. Con n > MAX_ANIMATED_OBSERVATIONS se animan 40
 * observaciones reales repartidas en la muestra.
 */
import { scaleLinear } from 'd3-scale'
import { easeCubicInOut } from 'd3-ease'
import { makeLayout, PLOT_MARGIN } from '../plots/layout'
import type { Domain } from '../../core/plotting/domains'
import { animatedIndices, type PopulationGeometry, sampleLayoutFor } from './geometry'

/** Posición (px) de los gráficos de población y muestra dentro de la columna animada. */
export interface SamplingGeometry {
  width: number
  populationTop: number
  sampleTop: number
  populationHeight: number
  sampleHeight: number
}

interface SamplingParticlesProps {
  /** Progreso 0–1 de la fase de muestreo. */
  progress: number
  observations: readonly number[]
  geometry: SamplingGeometry
  domain: Domain
  population: PopulationGeometry
  discrete: boolean
}

const STAGGER = 0.45
const TRAVEL = 0.55

export function SamplingParticles({ progress, observations, geometry: g, domain, population, discrete }: SamplingParticlesProps) {
  const popLayout = makeLayout(g.width, g.populationHeight, domain)
  const yPop = scaleLinear().domain([0, population.yTop]).range([popLayout.innerHeight, 0])
  const sample = sampleLayoutFor(domain, observations, discrete, g.width, g.sampleHeight)
  const radius = sample.mode === 'dots' ? sample.radius : 3
  const indices = animatedIndices(observations.length)
  const m = indices.length
  return (
    <g>
      {indices.map((i, j) => {
        const end = sample.positions[i]
        if (!end) return null // fuera del eje: se cuenta en la marca de desborde
        const t = Math.min(1, Math.max(0, (progress - (STAGGER * j) / m) / TRAVEL))
        if (t <= 0) return null
        const v = observations[i] as number
        const height = population.isPmf ? population.density(v) : Math.min(population.density(v), population.yTop)
        const startY = g.populationTop + PLOT_MARGIN.top + yPop(height)
        const endY = g.sampleTop + PLOT_MARGIN.top + end.cy
        const cx = PLOT_MARGIN.left + end.cx // x se conserva: misma escala en población y muestra
        const cy = startY + (endY - startY) * easeCubicInOut(t)
        return <circle key={i} className="particle" cx={cx} cy={cy} r={radius} />
      })}
    </g>
  )
}

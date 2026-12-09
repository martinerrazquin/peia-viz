/**
 * Capa de animación del modo repetición: partículas de muestreo (compartidas)
 * y el intervalo de credibilidad nuevo, que nace en la media a posteriori
 * debajo de la fórmula, se abre hasta sus extremos y baja a la primera fila
 * de la pila. (El eje del parámetro no es el de la población, así que no
 * parte de la muestra.)
 */
import { easeCubicInOut } from 'd3-ease'
import type { PopulationGeometry } from '../../components/experiment/geometry'
import { type SamplingGeometry, SamplingParticles } from '../../components/experiment/SamplingParticles'
import { useRunnerFrame } from '../../components/experiment/useRunnerFrame'
import { rowCenter, rowGeometry } from '../../components/intervals/stackLayout'
import { makeLayout, PLOT_MARGIN } from '../../components/plots/layout'
import type { Interval } from '../../core/intervals/types'
import type { Domain } from '../../core/plotting/domains'
import { type RepetitionController, type RepetitionState, STACK_ROWS } from './repetition'

export interface RepetitionGeometry extends SamplingGeometry {
  stackTop: number
  stackHeight: number
  /** Borde inferior de la fila del intervalo (fórmula con números). */
  formulaBottom: number
}

interface RepetitionOverlayProps {
  controller: RepetitionController
  pending: RepetitionState['pending']
  pendingInterval: Interval | null
  geometry: RepetitionGeometry | null
  populationDomain: Domain
  parameterDomain: Domain
  population: PopulationGeometry
  discrete: boolean
  reducedMotion: boolean
}

export function RepetitionOverlay(props: RepetitionOverlayProps) {
  const { controller, pending, pendingInterval, geometry: g, reducedMotion } = props
  const frame = useRunnerFrame(controller)
  if (!frame || !pending || !g || reducedMotion) return null
  const svg = (children: React.ReactNode) => (
    <svg className="animation-overlay" width={g.width} height={g.stackTop + g.stackHeight} aria-hidden="true">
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
  if (frame.phase === 'accumulating' && pendingInterval) {
    const stack = makeLayout(g.width, g.stackHeight, props.parameterDomain)
    const rows = rowGeometry(stack.innerHeight, STACK_ROWS)
    const clamp = (px: number) => PLOT_MARGIN.left + Math.min(stack.innerWidth, Math.max(0, px))
    const endLeft = clamp(stack.x(pendingInterval.lower))
    const endRight = clamp(stack.x(pendingInterval.upper))
    const endY = g.stackTop + PLOT_MARGIN.top + rowCenter(0, rows)
    const center = clamp(stack.x(pending.estimate))
    const startY = g.formulaBottom + 10
    // Primera mitad: se abre en su lugar; segunda mitad: baja a la pila.
    const open = easeCubicInOut(Math.min(1, frame.progress * 2))
    const move = easeCubicInOut(Math.max(0, frame.progress * 2 - 1))
    const left = center + (endLeft - center) * open
    const right = center + (endRight - center) * open
    const y = startY + (endY - startY) * move
    return svg(<rect className="moving-interval" x={left} y={y - 3} width={Math.max(2, right - left)} height={6} rx={3} />)
  }
  return null
}

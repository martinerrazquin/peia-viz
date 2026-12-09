/**
 * Capa de animación de VIS-02: partículas de muestreo (compartidas) y el
 * intervalo nuevo, que nace en la estimación de la muestra, se abre hasta sus
 * extremos y baja a la primera fila de la pila.
 */
import { easeCubicInOut } from 'd3-ease'
import type { PopulationGeometry } from '../../components/experiment/geometry'
import { type SamplingGeometry, SamplingParticles } from '../../components/experiment/SamplingParticles'
import { useRunnerFrame } from '../../components/experiment/useRunnerFrame'
import { rowCenter, rowGeometry } from '../../components/intervals/stackLayout'
import { makeLayout, PLOT_MARGIN } from '../../components/plots/layout'
import type { Interval } from '../../core/intervals/types'
import type { Domain } from '../../core/plotting/domains'
import { STACK_ROWS } from './config'
import type { IntervalsController } from './controller'
import type { IntervalsState } from './state'

export interface OverlayGeometry extends SamplingGeometry {
  stackTop: number
  stackHeight: number
  /** Borde inferior de la fila del intervalo (fórmula con números). */
  formulaBottom: number
}

interface AnimationOverlayProps {
  controller: IntervalsController
  pending: IntervalsState['pending']
  /** Intervalo de la réplica en curso (calculado con el nivel vigente). */
  pendingInterval: Interval | null
  geometry: OverlayGeometry | null
  populationDomain: Domain
  intervalDomain: Domain
  population: PopulationGeometry
  discrete: boolean
  sameUnits: boolean
  reducedMotion: boolean
}

export function AnimationOverlay({
  controller,
  pending,
  pendingInterval,
  geometry,
  populationDomain,
  intervalDomain,
  population,
  discrete,
  sameUnits,
  reducedMotion,
}: AnimationOverlayProps) {
  const frame = useRunnerFrame(controller)
  if (!frame || !pending || !geometry || reducedMotion) return null
  const g = geometry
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
        domain={populationDomain}
        population={population}
        discrete={discrete}
      />,
    )
  }

  if (frame.phase === 'accumulating' && pendingInterval) {
    const stack = makeLayout(g.width, g.stackHeight, intervalDomain)
    const rows = rowGeometry(stack.innerHeight, STACK_ROWS)
    const clamp = (px: number) => PLOT_MARGIN.left + Math.min(stack.innerWidth, Math.max(0, px))
    const endLeft = clamp(stack.x(pendingInterval.lower))
    const endRight = clamp(stack.x(pendingInterval.upper))
    const endY = g.stackTop + PLOT_MARGIN.top + rowCenter(0, rows)
    // Mismas unidades: parte de la estimación sobre el eje de la muestra. Si no (σ²), parte de debajo
    // de la fórmula que lo calculó, ya en el eje de la pila (sin tapar la fórmula).
    const sampleAxisY = g.sampleTop + PLOT_MARGIN.top + makeLayout(g.width, g.sampleHeight, populationDomain).innerHeight
    // Se abre desde la estimación puntual (x̄ o s²), que no siempre es el centro (χ² es asimétrico).
    const center = clamp(stack.x(pending.estimate))
    const startY = sameUnits ? sampleAxisY : g.formulaBottom + 10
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

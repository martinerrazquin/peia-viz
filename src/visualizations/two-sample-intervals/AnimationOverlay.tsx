/**
 * Capa de animación de VIS-03: partículas de cada población a su muestra, en
 * simultáneo, y el intervalo nuevo, que nace bajo la fórmula, se abre desde
 * la estimación de la diferencia y baja a la primera fila de la pila.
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
import type { TwoSampleController } from './controller'
import type { TwoSampleState } from './state'

/** Una columna (población + muestra), con su desplazamiento horizontal dentro de la capa. */
export interface ColumnGeometry extends SamplingGeometry {
  offsetX: number
}

export interface OverlayGeometry {
  /** Ancho total (el de la pila). */
  width: number
  columns: readonly [ColumnGeometry, ColumnGeometry]
  stackTop: number
  stackHeight: number
  /** Borde inferior de la fila del intervalo (fórmula con números). */
  formulaBottom: number
}

interface AnimationOverlayProps {
  controller: TwoSampleController
  pending: TwoSampleState['pending']
  pendingInterval: Interval | null
  geometry: OverlayGeometry | null
  populationDomain: Domain
  differenceDomain: Domain
  populations: readonly [PopulationGeometry, PopulationGeometry]
  discrete: boolean
  reducedMotion: boolean
}

export function AnimationOverlay({
  controller,
  pending,
  pendingInterval,
  geometry: g,
  populationDomain,
  differenceDomain,
  populations,
  discrete,
  reducedMotion,
}: AnimationOverlayProps) {
  const frame = useRunnerFrame(controller)
  if (!frame || !pending || !g || reducedMotion) return null
  const svg = (children: React.ReactNode) => (
    <svg className="animation-overlay" width={g.width} height={g.stackTop + g.stackHeight} aria-hidden="true">
      {children}
    </svg>
  )

  if (frame.phase === 'sampling') {
    return svg(
      g.columns.map((column, i) => (
        <g key={i} transform={`translate(${column.offsetX},0)`}>
          <SamplingParticles
            progress={frame.progress}
            observations={pending.observations[i] as readonly number[]}
            geometry={column}
            domain={populationDomain}
            population={populations[i] as PopulationGeometry}
            discrete={discrete}
          />
        </g>
      )),
    )
  }

  if (frame.phase === 'accumulating' && pendingInterval) {
    const stack = makeLayout(g.width, g.stackHeight, differenceDomain)
    const rows = rowGeometry(stack.innerHeight, STACK_ROWS)
    const clamp = (px: number) => PLOT_MARGIN.left + Math.min(stack.innerWidth, Math.max(0, px))
    const endLeft = clamp(stack.x(pendingInterval.lower))
    const endRight = clamp(stack.x(pendingInterval.upper))
    const endY = g.stackTop + PLOT_MARGIN.top + rowCenter(0, rows)
    // Nace bajo la fórmula que lo calculó, en el eje de la diferencia, desde la estimación puntual.
    const center = clamp(stack.x(pending.estimate))
    const startY = g.formulaBottom + 10
    const open = easeCubicInOut(Math.min(1, frame.progress * 2))
    const move = easeCubicInOut(Math.max(0, frame.progress * 2 - 1))
    const left = center + (endLeft - center) * open
    const right = center + (endRight - center) * open
    const y = startY + (endY - startY) * move
    return svg(<rect className="moving-interval" x={left} y={y - 3} width={Math.max(2, right - left)} height={6} rx={3} />)
  }
  return null
}

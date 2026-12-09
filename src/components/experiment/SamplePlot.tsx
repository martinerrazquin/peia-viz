import { memo } from 'react'
import { XAxis } from '../plots/Axes'
import { makeLayout } from '../plots/layout'
import { OverflowMarker } from '../plots/Markers'
import { PlotFrame } from '../plots/PlotFrame'
import { SampleDots } from '../plots/SampleDots'
import { formatInteger, formatNumber } from '../../core/format/number'
import type { Domain } from '../../core/plotting/domains'
import { overflowOf } from '../../core/plotting/overflow'
import { sampleLayoutFor } from './geometry'

interface SamplePlotProps {
  domain: Domain
  observations: readonly number[]
  discrete: boolean
  width: number
  height: number
  /** Estimación marcada sobre el eje de la muestra (sólo si tiene las mismas unidades que X). */
  estimateMarker?: { value: number; label: string } | null
  /** Mensaje cuando no hay muestra. */
  emptyMessage?: string
  /** Título accesible (por defecto «Muestra actual»). */
  title?: string
}

/**
 * Muestra actual: n puntos sobre el mismo eje x que la población. Memorizado:
 * con n grande el apilamiento cuesta, y la vista puede redibujarse en cada
 * cuadro de una animación ajena a la muestra.
 */
export const SamplePlot = memo(function SamplePlot({
  domain,
  observations,
  discrete,
  width,
  height,
  estimateMarker,
  emptyMessage,
  title = 'Muestra actual',
}: SamplePlotProps) {
  const layout = makeLayout(width, height, domain)
  const { x, innerWidth, innerHeight } = layout
  const dots = sampleLayoutFor(domain, observations, discrete, width, height)
  const overflow = overflowOf(observations, domain)
  const description =
    observations.length === 0
      ? 'Todavía no hay muestra.'
      : `Muestra de ${formatInteger(observations.length)} observaciones.`
  const markerX = estimateMarker ? x(estimateMarker.value) : null
  return (
    <PlotFrame width={width} height={height} title={title} description={description}>
      <XAxis x={x} innerHeight={innerHeight} label="x" />
      {observations.length === 0 && emptyMessage && (
        <text className="plot-empty" x={innerWidth / 2} y={innerHeight / 2} textAnchor="middle">
          {emptyMessage}
        </text>
      )}
      <SampleDots layout={dots} innerWidth={innerWidth} />
      {estimateMarker && markerX !== null && markerX >= 0 && markerX <= innerWidth && (
        <g className="sample-estimate" aria-hidden="true">
          <line className="sample-estimate-line" x1={markerX} x2={markerX} y1={4} y2={innerHeight} />
          <text className="sample-estimate-label" x={markerX + 5} y={12}>
            {`${estimateMarker.label} = ${formatNumber(estimateMarker.value)}`}
          </text>
        </g>
      )}
      <OverflowMarker side="left" count={overflow.below} limit={domain[0]} innerWidth={innerWidth} innerHeight={innerHeight} noun={["obs.", "obs."]} />
      <OverflowMarker side="right" count={overflow.above} limit={domain[1]} innerWidth={innerWidth} innerHeight={innerHeight} noun={["obs.", "obs."]} />
    </PlotFrame>
  )
})

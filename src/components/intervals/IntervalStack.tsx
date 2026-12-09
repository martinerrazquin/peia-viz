import { type PointerEvent, useState } from 'react'
import { formatInteger, formatNumber } from '../../core/format/number'
import type { Domain } from '../../core/plotting/domains'
import { XAxis } from '../plots/Axes'
import { makeLayout, PLOT_MARGIN } from '../plots/layout'
import { Legend } from '../plots/Legend'
import { TrueValueLine } from '../plots/Markers'
import { PlotFrame } from '../plots/PlotFrame'
import {
  MAX_STACK_ROWS,
  newestFirst,
  rowCenter,
  rowGeometry,
  segmentGeometry,
  STACK_ROWS_TOP,
  type StackedInterval,
} from './stackLayout'
import './intervals.css'

interface IntervalStackProps {
  /** Intervalos del más viejo al más nuevo; se dibujan los últimos `maxRows`. */
  intervals: readonly StackedInterval[]
  /** Cantidad total de intervalos generados (B). */
  total: number
  domain: Domain
  /** Valor verdadero del parámetro (para el texto accesible y el detalle). */
  parameter: number
  /** Mostrar la línea del parámetro verdadero (toggle de la vista). */
  showParameter: boolean
  /** Símbolo en texto plano (μ, σ², p). */
  parameterSymbol: string
  width: number
  height: number
  axisLabel?: string
  maxRows?: number
  emptyMessage?: string
  /** Título accesible (por defecto «Intervalos de confianza»). */
  title?: string
}

const ARROW = 5

/**
 * Pila de intervalos de confianza: uno por fila, el más reciente arriba.
 * Los que no contienen al parámetro cambian de color, son más gruesos y llevan
 * una marca en el margen derecho: la identidad nunca depende sólo del color.
 */
export function IntervalStack({
  intervals,
  total,
  domain,
  parameter,
  showParameter,
  parameterSymbol,
  width,
  height,
  axisLabel,
  maxRows = MAX_STACK_ROWS,
  emptyMessage = 'Todavía no hay intervalos.',
  title = 'Intervalos de confianza',
}: IntervalStackProps) {
  const layout = makeLayout(width, height, domain)
  const { x, innerWidth, innerHeight } = layout
  const range = x.range() as [number, number]
  const rows = newestFirst(intervals, maxRows)
  const geometry = rowGeometry(innerHeight, maxRows)
  const rowY = (row: number) => STACK_ROWS_TOP + row * geometry.pitch
  const [hovered, setHovered] = useState<number | null>(null)

  const misses = rows.filter((r) => !r.covers).length
  const description =
    rows.length === 0
      ? emptyMessage
      : `${rows.length < total ? `Últimos ${formatInteger(rows.length)} de ${formatInteger(total)}` : `${formatInteger(rows.length)}`} intervalos, el más reciente arriba. ${formatInteger(rows.length - misses)} contienen a ${parameterSymbol}${showParameter ? ` = ${formatNumber(parameter)}` : ''} y ${formatInteger(misses)} no.`

  const onPointerMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const row = Math.floor((event.clientY - box.top - STACK_ROWS_TOP) / geometry.pitch)
    setHovered(row >= 0 && row < rows.length ? row : null)
  }

  const hoveredInterval = hovered === null ? null : rows[hovered]

  return (
    <div className="interval-stack">
      <div className="interval-stack-plot">
        <PlotFrame width={width} height={height} title={title} description={description}>
          {hoveredInterval && (
            <rect
              className="interval-hover-band"
              x={-4}
              y={rowY(hovered as number)}
              width={innerWidth + 8}
              height={geometry.pitch}
            />
          )}
          {rows.map((interval, row) => {
            const newest = row === 0
            const thickness = newest ? geometry.newestThickness : interval.covers ? geometry.thickness : geometry.thickness * 1.5
            const cy = rowCenter(row, geometry)
            const segment = visibleSegment(segmentGeometry(interval, x, range))
            const tone = interval.covers ? 'covers' : 'misses'
            return (
              <g key={interval.id} className={`interval-row is-${tone}${newest ? ' is-newest' : ''}`}>
                <rect
                  className="interval-segment"
                  x={segment.x0}
                  y={cy - thickness / 2}
                  width={Math.max(0, segment.x1 - segment.x0)}
                  height={thickness}
                  rx={Math.min(thickness / 2, 2)}
                />
                {segment.clippedLeft && (
                  <path className="interval-clip" d={`M ${range[0] - ARROW} ${cy} l ${ARROW} ${-ARROW * 0.7} v ${ARROW * 1.4} z`} />
                )}
                {segment.clippedRight && (
                  <path className="interval-clip" d={`M ${range[1] + ARROW} ${cy} l ${-ARROW} ${-ARROW * 0.7} v ${ARROW * 1.4} z`} />
                )}
                {!interval.covers && (
                  <rect className="interval-miss-mark" x={innerWidth + 8} y={cy - thickness / 2} width={7} height={thickness} />
                )}
              </g>
            )
          })}
          {rows[0] && <NewestMarker interval={rows[0]} x={x} range={range} cy={rowCenter(0, geometry)} thickness={geometry.newestThickness} />}
          {showParameter && <TrueValueLine x={x} value={parameter} innerHeight={innerHeight} symbol={parameterSymbol} />}
          {rows.length === 0 && (
            <g className="interval-empty">
              {/* Fondo aproximado (≈ 7 px por carácter) para que la línea del parámetro no cruce el texto. */}
              <rect
                x={innerWidth / 2 - (emptyMessage.length * 7 + 24) / 2}
                y={innerHeight / 2 - 22}
                width={emptyMessage.length * 7 + 24}
                height={36}
              />
              <text className="plot-empty" x={innerWidth / 2} y={innerHeight / 2} textAnchor="middle">
                {emptyMessage}
              </text>
            </g>
          )}
          <XAxis x={x} innerHeight={innerHeight} label={axisLabel} />
          {rows.length > 0 && (
            <rect
              className="interval-hit-area"
              width={innerWidth}
              height={innerHeight}
              onPointerMove={onPointerMove}
              onPointerLeave={() => setHovered(null)}
            />
          )}
        </PlotFrame>
        {hoveredInterval && (
          <IntervalTooltip
            interval={hoveredInterval}
            symbol={parameterSymbol}
            top={PLOT_MARGIN.top + rowY(hovered as number)}
            left={PLOT_MARGIN.left + tooltipAnchor(hoveredInterval, x, range)}
          />
        )}
      </div>
      <Legend
        items={[
          { swatch: 'bar', tone: 'covers', label: `Contiene a ${parameterSymbol}` },
          { swatch: 'miss', tone: 'misses', label: `No contiene a ${parameterSymbol}` },
          { swatch: 'newest', tone: 'observation', label: 'Más reciente' },
        ]}
      />
      {total > rows.length && rows.length > 0 && (
        <p className="plot-caption">
          Se muestran los últimos {formatInteger(rows.length)} de {formatInteger(total)} intervalos.
        </p>
      )}
    </div>
  )
}

interface NewestMarkerProps {
  interval: StackedInterval
  x: (value: number) => number
  range: readonly [number, number]
  cy: number
  thickness: number
}

/** Triángulo en el margen izquierdo y marca de la estimación puntual del intervalo más reciente. */
function NewestMarker({ interval, x, range, cy, thickness }: NewestMarkerProps) {
  const px = x(interval.estimate)
  return (
    <g className="interval-newest" aria-hidden="true">
      <path className="interval-newest-arrow" d={`M -10 ${cy} l -8 -5 v 10 z`} />
      {px >= range[0] && px <= range[1] && (
        <line className="interval-estimate-tick" x1={px} x2={px} y1={cy - thickness} y2={cy + thickness} />
      )}
    </g>
  )
}

/** Ancho mínimo dibujado: un intervalo de ancho 0 (Wald con k = 0) se ve como una marca corta. */
const MIN_SEGMENT = 2

function visibleSegment<T extends { x0: number; x1: number }>(segment: T): T {
  if (segment.x1 - segment.x0 >= MIN_SEGMENT) return segment
  const mid = (segment.x0 + segment.x1) / 2
  return { ...segment, x0: mid - MIN_SEGMENT / 2, x1: mid + MIN_SEGMENT / 2 }
}

/** Centro visible del intervalo, para ubicar el detalle encima de su fila. */
function tooltipAnchor(interval: StackedInterval, x: (value: number) => number, range: readonly [number, number]): number {
  const { x0, x1 } = segmentGeometry(interval, x, range)
  return Math.min(range[1] - 70, Math.max(range[0] + 70, (x0 + x1) / 2))
}

interface IntervalTooltipProps {
  interval: StackedInterval
  symbol: string
  top: number
  left: number
}

function IntervalTooltip({ interval, symbol, top, left }: IntervalTooltipProps) {
  return (
    <div className="interval-tooltip" style={{ top, left }} aria-hidden="true">
      <span className="interval-tooltip-title">Réplica {formatInteger(interval.id)}</span>
      <span>
        [{formatNumber(interval.lower)}; {formatNumber(interval.upper)}]
      </span>
      <span className={`interval-tooltip-status is-${interval.covers ? 'covers' : 'misses'}`}>
        {interval.covers ? `contiene a ${symbol}` : `no contiene a ${symbol}`}
      </span>
    </div>
  )
}

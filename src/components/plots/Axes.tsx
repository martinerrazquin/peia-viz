import type { ScaleLinear } from 'd3-scale'
import { formatNumber } from '../../core/format/number'
import { tickCount } from './layout'

interface XAxisProps {
  x: ScaleLinear<number, number>
  innerHeight: number
  label?: string
}

/** Eje horizontal con ticks en unidades reales (formato es-AR). */
export function XAxis({ x, innerHeight, label }: XAxisProps) {
  const [r0, r1] = x.range() as [number, number]
  const ticks = x.ticks(tickCount(r1 - r0))
  return (
    <g className="axis axis-x" transform={`translate(0,${innerHeight})`} aria-hidden="true">
      <line className="axis-line" x1={r0} x2={r1} />
      {ticks.map((t) => (
        <g key={t} transform={`translate(${x(t)},0)`}>
          <line className="axis-tick" y2={5} />
          <text className="axis-text" y={17} textAnchor="middle">
            {formatNumber(t)}
          </text>
        </g>
      ))}
      {label && (
        <text className="axis-label" x={r1} y={28} textAnchor="end">
          {label}
        </text>
      )}
    </g>
  )
}

interface YAxisProps {
  y: ScaleLinear<number, number>
  innerWidth: number
  label: string
}

/** Eje vertical con rejilla tenue y ticks reales (densidad, probabilidad, frecuencia). */
export function YAxis({ y, innerWidth, label }: YAxisProps) {
  const [r0, r1] = y.range() as [number, number]
  const ticks = y.ticks(Math.max(2, Math.min(5, Math.floor(Math.abs(r0 - r1) / 32))))
  return (
    <g className="axis axis-y" aria-hidden="true">
      {ticks.map((t) => (
        <g key={t} transform={`translate(0,${y(t)})`}>
          {t !== 0 && <line className="grid-line" x2={innerWidth} />}
          <text className="axis-text" x={-8} dy="0.32em" textAnchor="end">
            {formatNumber(t)}
          </text>
        </g>
      ))}
      <text className="axis-label" transform={`translate(-40,${Math.min(r0, r1)}) rotate(-90)`} textAnchor="end">
        {label}
      </text>
    </g>
  )
}

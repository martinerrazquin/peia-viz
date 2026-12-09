import type { ScaleLinear } from 'd3-scale'
import { formatInteger, formatNumber } from '../../core/format/number'

interface TrueValueLineProps {
  x: ScaleLinear<number, number>
  value: number
  innerHeight: number
  /** Símbolo en texto plano (μ, σ², p, θ, λ). */
  symbol: string
}

/** Parámetro verdadero: línea vertical oscura discontinua, con etiqueta. */
export function TrueValueLine({ x, value, innerHeight, symbol }: TrueValueLineProps) {
  const px = x(value)
  const [r0, r1] = x.range() as [number, number]
  if (px < r0 - 0.5 || px > r1 + 0.5) return null
  const anchor = px > r1 - 60 ? 'end' : 'start'
  return (
    <g className="true-value" aria-hidden="true">
      <line className="true-value-line" x1={px} x2={px} y1={-4} y2={innerHeight} />
      <text className="true-value-label" x={anchor === 'start' ? px + 5 : px - 5} y={4} textAnchor={anchor}>
        {`${symbol} = ${formatNumber(value)}`}
      </text>
    </g>
  )
}

interface ValueMarkerProps {
  x: ScaleLinear<number, number>
  value: number
  innerHeight: number
}

/** Marca de la última estimación en su x exacta, sobre el eje. */
export function LastEstimateMarker({ x, value, innerHeight }: ValueMarkerProps) {
  const px = x(value)
  const [r0, r1] = x.range() as [number, number]
  if (px < r0 || px > r1) return null
  return (
    <path
      className="last-estimate-marker"
      d={`M ${px} ${innerHeight - 1} l -5 9 h 10 z`}
      aria-hidden="true"
    />
  )
}

interface OverflowMarkerProps {
  side: 'left' | 'right'
  count: number
  /** Límite del eje en esa dirección. */
  limit: number
  innerWidth: number
  innerHeight: number
  /** Sustantivo en plural para el texto («estimaciones», «observaciones»). */
  /** Sustantivo en plural y en singular (p. ej. ["estimaciones", "estimación"]). */
  noun: readonly [plural: string, singular: string]
}

/** Señala valores fuera del eje visible: no se descartan, se cuentan. */
export function OverflowMarker({ side, count, limit, innerWidth, innerHeight, noun }: OverflowMarkerProps) {
  if (count <= 0) return null
  const right = side === 'right'
  const px = right ? innerWidth : 0
  const text = `${formatInteger(count)} ${count === 1 ? noun[1] : noun[0]} ${right ? '>' : '<'} ${formatNumber(limit)}`
  return (
    <g className="overflow-marker">
      <path
        className="overflow-arrow"
        d={right ? `M ${px - 1} ${innerHeight - 22} l 7 6 l -7 6 z` : `M ${px + 1} ${innerHeight - 22} l -7 6 l 7 6 z`}
      />
      <text
        className="overflow-text"
        x={right ? px - 4 : px + 4}
        y={innerHeight - 28}
        textAnchor={right ? 'end' : 'start'}
      >
        {text}
      </text>
    </g>
  )
}

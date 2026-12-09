import type { ScaleLinear } from 'd3-scale'
import { formatInteger } from '../../core/format/number'
import { fitStack } from '../../core/plotting/stacking'

interface SampleDotsProps {
  x: ScaleLinear<number, number>
  /** Observaciones dentro del dominio visible (las de afuera se señalan aparte). */
  observations: readonly number[]
  innerHeight: number
  /** Población discreta: si las pilas no entran, se muestran barras con su conteo. */
  discrete: boolean
}

const MAX_RADIUS = 4
const MIN_RADIUS = 1.5

/**
 * Observaciones de la muestra sobre el eje x. Cada punto conserva su x exacta;
 * las coincidencias o solapamientos se apilan verticalmente. El eje vertical
 * no representa ninguna variable de los datos.
 */
export function SampleDots({ x, observations, innerHeight, discrete }: SampleDotsProps) {
  const px = observations.map((v) => x(v))
  const available = innerHeight - 2
  const fit = fitStack(px, available, MAX_RADIUS, MIN_RADIUS)

  if (fit.overflow && discrete) {
    // Pilas demasiado altas (p. ej. Bernoulli con n grande): conteo explícito.
    const counts = new Map<number, number>()
    for (const v of observations) counts.set(v, (counts.get(v) ?? 0) + 1)
    const total = observations.length
    const maxBar = innerHeight - 16
    return (
      <g className="sample-dots sample-counts">
        {[...counts].map(([value, count]) => {
          const h = Math.max(2, (count / total) * maxBar)
          return (
            <g key={value}>
              <rect className="sample-count-bar" x={x(value) - 7} y={innerHeight - h} width={14} height={h} rx={2} />
              <text className="sample-count-text" x={x(value)} y={innerHeight - h - 4} textAnchor="middle">
                {`× ${formatInteger(count)}`}
              </text>
            </g>
          )
        })}
      </g>
    )
  }

  const r = fit.radius
  // Si ni con el radio mínimo entra, se comprimen los niveles (los puntos se tocan) pero se dibujan todos.
  const spacing = fit.overflow ? (available - 2 * r) / Math.max(1, fit.height - 1) : 2 * r
  return (
    <g className="sample-dots">
      {px.map((cx, i) => (
        <circle key={i} className="sample-dot" cx={cx} cy={innerHeight - r - (fit.levels[i] as number) * spacing} r={r} />
      ))}
    </g>
  )
}

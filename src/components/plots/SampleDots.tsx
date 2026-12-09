import { formatInteger } from '../../core/format/number'
import type { SampleLayout } from '../../core/plotting/sampleLayout'

interface SampleDotsProps {
  layout: SampleLayout
  /** Ancho interior: el conteo va al costado de la barra que mira al centro del gráfico. */
  innerWidth: number
}

/**
 * Observaciones de la muestra sobre el eje x. Cada punto conserva su x exacta;
 * las coincidencias o solapamientos se apilan verticalmente. El eje vertical
 * no representa ninguna variable de los datos.
 */
export function SampleDots({ layout, innerWidth }: SampleDotsProps) {
  if (layout.mode === 'counts') {
    return (
      <g className="sample-dots sample-counts">
        {layout.bars.map((b) => {
          // Conteo al costado (no encima): la parte superior queda libre para
          // la etiqueta de la estimación, que puede caer sobre la misma barra.
          const toLeft = b.cx > innerWidth / 2
          return (
            <g key={b.value}>
              <rect className="sample-count-bar" x={b.cx - 7} y={b.top} width={14} height={b.height} rx={2} />
              <text
                className="sample-count-text"
                x={toLeft ? b.cx - 11 : b.cx + 11}
                y={b.top + b.height / 2}
                dominantBaseline="central"
                textAnchor={toLeft ? 'end' : 'start'}
              >
                {`× ${formatInteger(b.count)}`}
              </text>
            </g>
          )
        })}
      </g>
    )
  }
  return (
    <g className="sample-dots">
      {layout.positions.map((p, i) =>
        p ? <circle key={i} className="sample-dot" cx={p.cx} cy={p.cy} r={layout.radius} /> : null,
      )}
    </g>
  )
}

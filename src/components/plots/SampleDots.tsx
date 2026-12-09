import { formatInteger } from '../../core/format/number'
import type { SampleLayout } from '../../core/plotting/sampleLayout'

interface SampleDotsProps {
  layout: SampleLayout
}

/**
 * Observaciones de la muestra sobre el eje x. Cada punto conserva su x exacta;
 * las coincidencias o solapamientos se apilan verticalmente. El eje vertical
 * no representa ninguna variable de los datos.
 */
export function SampleDots({ layout }: SampleDotsProps) {
  if (layout.mode === 'counts') {
    return (
      <g className="sample-dots sample-counts">
        {layout.bars.map((b) => (
          <g key={b.value}>
            <rect className="sample-count-bar" x={b.cx - 7} y={b.top} width={14} height={b.height} rx={2} />
            <text className="sample-count-text" x={b.cx} y={b.top - 4} textAnchor="middle">
              {`× ${formatInteger(b.count)}`}
            </text>
          </g>
        ))}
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

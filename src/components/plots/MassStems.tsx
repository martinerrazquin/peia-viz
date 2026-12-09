import type { ScaleLinear } from 'd3-scale'

interface MassStemsProps {
  x: ScaleLinear<number, number>
  y: ScaleLinear<number, number>
  masses: readonly { x: number; probability: number }[]
  variant: 'population' | 'reference'
  /** Radio de la cabeza del tallo (0 = sin cabeza). */
  headRadius?: number
  /** Tallos finos (retícula densa). */
  thin?: boolean
  /** Retícula muy densa: sólo marcadores pequeños en la altura de cada masa (sin tallos ni unir puntos). */
  markersOnly?: boolean
}

/** Masas de probabilidad como tallos con cabeza (nunca una curva suavizada). */
export function MassStems({ x, y, masses, variant, headRadius = 4, thin = false, markersOnly = false }: MassStemsProps) {
  if (markersOnly) {
    return (
      <g className={`stems stems-${variant} stems-markers`} aria-hidden="true">
        {masses.map((m) => (
          <circle key={m.x} className="stem-marker" cx={x(m.x)} cy={y(m.probability)} r={1.6} />
        ))}
      </g>
    )
  }
  return (
    <g className={`stems stems-${variant}${thin ? ' stems-thin' : ''}`} aria-hidden="true">
      {masses.map((m) => (
        <g key={m.x}>
          <line className="stem-line" x1={x(m.x)} x2={x(m.x)} y1={y(0)} y2={y(m.probability)} />
          {headRadius > 0 && <circle className="stem-head" cx={x(m.x)} cy={y(m.probability)} r={headRadius} />}
        </g>
      ))}
    </g>
  )
}

import type { ScaleLinear } from 'd3-scale'
import { area, line } from 'd3-shape'
import { useMemo } from 'react'
import { densityGrid } from '../../core/plotting/scales'

interface DensityCurveProps {
  x: ScaleLinear<number, number>
  y: ScaleLinear<number, number>
  density: (x: number) => number
  support: readonly [number, number]
  unboundedAt?: number
  /** Factor de escala (p. ej. 1/n para comparar una densidad con masas en k/n). */
  scale?: number
  variant: 'population' | 'reference' | 'approximation'
  /** Relleno tenue bajo la curva. */
  fill?: boolean
}

/**
 * Curva de densidad evaluada sobre el dominio visible, recortada al tope del
 * eje sólo si hay una singularidad real (que se señala aparte). Nunca escribe
 * Infinity en el SVG.
 */
export function DensityCurve({ x, y, density, support, unboundedAt, scale = 1, variant, fill = false }: DensityCurveProps) {
  const [d0, d1] = x.domain() as [number, number]
  const yTop = (y.domain() as [number, number])[1]
  const points = useMemo(() => {
    const xs = densityGrid([d0, d1], support, 400, unboundedAt)
    return xs.map((v) => {
      const raw = density(v) * scale
      return [v, Number.isFinite(raw) ? Math.min(raw, yTop) : yTop] as [number, number]
    })
  }, [d0, d1, support, unboundedAt, density, scale, yTop])

  const linePath = line<[number, number]>()
    .x((p) => x(p[0]))
    .y((p) => y(p[1]))(points)
  const areaPath = fill
    ? area<[number, number]>()
        .x((p) => x(p[0]))
        .y0(y(0))
        .y1((p) => y(p[1]))(points)
    : null

  return (
    <g className={`curve curve-${variant}`} aria-hidden="true">
      {areaPath && <path className="curve-area" d={areaPath} />}
      {linePath && <path className="curve-line" d={linePath} />}
    </g>
  )
}

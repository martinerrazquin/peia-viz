import { scaleLinear } from 'd3-scale'

/** Tope «redondo» para un eje de densidad/probabilidad que contiene `value`. */
export function niceUpper(value: number, headroom = 1.08): number {
  if (!(value > 0) || !Number.isFinite(value)) return 1
  const domain = scaleLinear().domain([0, value * headroom]).nice(5).domain()
  return domain[1] as number
}

/**
 * Malla de evaluación de una densidad sobre el dominio visible: puntos
 * uniformes más los bordes del soporte (para dibujar saltos verticales), sin
 * evaluar en una singularidad.
 */
export function densityGrid(
  domain: readonly [number, number],
  support: readonly [number, number],
  points = 400,
  unboundedAt?: number,
): number[] {
  const [d0, d1] = domain
  const step = (d1 - d0) / points
  const eps = step * 1e-3
  const xs: number[] = []
  for (let i = 0; i <= points; i++) xs.push(d0 + i * step)
  for (const edge of support) {
    if (Number.isFinite(edge) && edge > d0 && edge < d1) xs.push(edge - eps, edge, edge + eps)
  }
  if (unboundedAt !== undefined && unboundedAt >= d0 && unboundedAt < d1) {
    // Puntos cada vez más cercanos a la singularidad (sin evaluarla) para que la curva suba.
    for (const f of [0.5, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002, 0.001]) xs.push(unboundedAt + step * f)
  }
  xs.sort((a, b) => a - b)
  return xs.filter((x) => unboundedAt === undefined || x !== unboundedAt)
}

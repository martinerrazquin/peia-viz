/**
 * Apilamiento por colisión (beeswarm unidimensional) para las observaciones de
 * una muestra: la coordenada x de cada punto se conserva EXACTA; sólo se
 * elige un nivel vertical para que los puntos no se superpongan.
 */

export interface StackResult {
  /** Nivel (0 = base) de cada punto, en el orden de entrada. */
  levels: number[]
  /** Cantidad de niveles usados. */
  height: number
}

/**
 * Asigna niveles en forma voraz: recorriendo los puntos ordenados por x, cada
 * uno va al nivel más bajo cuyo último punto esté a distancia ≥ diámetro.
 */
export function stackByCollision(xs: readonly number[], diameter: number): StackResult {
  const order = xs.map((_, i) => i).sort((a, b) => (xs[a] as number) - (xs[b] as number))
  const lastX: number[] = []
  const levels = new Array<number>(xs.length).fill(0)
  for (const i of order) {
    const x = xs[i] as number
    let level = 0
    while (level < lastX.length && x - (lastX[level] as number) < diameter) level++
    lastX[level] = x
    levels[i] = level
  }
  return { levels, height: lastX.length }
}

export interface FittedStack extends StackResult {
  radius: number
  /** true si ni con el radio mínimo entra en la altura disponible. */
  overflow: boolean
}

/**
 * Busca el mayor radio (≤ maxRadius, ≥ minRadius) con el que la pila entra en
 * `availableHeight` píxeles. Las x deben estar en píxeles.
 */
export function fitStack(
  xsPx: readonly number[],
  availableHeight: number,
  maxRadius = 4,
  minRadius = 1.5,
): FittedStack {
  let radius = maxRadius
  for (let i = 0; i < 12; i++) {
    const result = stackByCollision(xsPx, 2 * radius)
    if (result.height * 2 * radius <= availableHeight) return { ...result, radius, overflow: false }
    if (radius <= minRadius) return { ...result, radius, overflow: true }
    radius = Math.max(minRadius, Math.min(radius * 0.85, availableHeight / (2 * result.height)))
  }
  const result = stackByCollision(xsPx, 2 * minRadius)
  return { ...result, radius: minRadius, overflow: result.height * 2 * minRadius > availableHeight }
}

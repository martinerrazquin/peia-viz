/**
 * Cuadratura de Gauss–Legendre en [0, 1]: nodos y pesos por Newton sobre el
 * polinomio de Legendre (Press et al., §4.6, reescrito). Con m nodos integra
 * exactamente polinomios de grado 2m − 1.
 */
export interface QuadratureRule {
  readonly nodes: Float64Array
  readonly weights: Float64Array
}

const cache = new Map<number, QuadratureRule>()

export function gaussLegendre01(m: number): QuadratureRule {
  if (!Number.isInteger(m) || m < 1) throw new RangeError(`gaussLegendre01: m inválido (${m})`)
  const cached = cache.get(m)
  if (cached) return cached
  const nodes = new Float64Array(m)
  const weights = new Float64Array(m)
  const half = Math.floor((m + 1) / 2)
  for (let i = 0; i < half; i++) {
    // Raíz i-ésima de P_m en [−1, 1], desde una aproximación asintótica.
    let x = Math.cos((Math.PI * (i + 0.75)) / (m + 0.5))
    let derivative = 0
    for (let iteration = 0; iteration < 100; iteration++) {
      let p0 = 1
      let p1 = 0
      for (let j = 1; j <= m; j++) {
        const p2 = p1
        p1 = p0
        p0 = ((2 * j - 1) * x * p1 - (j - 1) * p2) / j
      }
      derivative = (m * (x * p0 - p1)) / (x * x - 1)
      const step = p0 / derivative
      x -= step
      if (Math.abs(step) < 1e-15) break
    }
    const w = 2 / ((1 - x * x) * derivative * derivative)
    // Llevado a [0, 1]: u = (1 ∓ x)/2, peso w/2.
    nodes[i] = (1 - x) / 2
    nodes[m - 1 - i] = (1 + x) / 2
    weights[i] = w / 2
    weights[m - 1 - i] = w / 2
  }
  const rule = { nodes, weights }
  cache.set(m, rule)
  return rule
}

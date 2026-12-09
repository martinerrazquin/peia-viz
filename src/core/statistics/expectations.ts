/**
 * Esperanza E[g(W)] con W ~ χ²_k, por cuadratura de Gauss–Legendre en escala
 * de probabilidad (W = F⁻¹(u), u ∈ (0, 1)). La usan la potencia del test t
 * (t no central) y, en dos dimensiones, el nivel exacto de Welch.
 */
import { chiSquareQuantile } from './chiSquare'
import { gaussLegendre01 } from './quadrature'

export const CHI_SQUARE_EXPECTATION_NODES = 64

export function chiSquareExpectation(k: number, g: (w: number) => number, nodes = CHI_SQUARE_EXPECTATION_NODES): number {
  const { nodes: u, weights } = gaussLegendre01(nodes)
  let total = 0
  for (let i = 0; i < nodes; i++) total += (weights[i] as number) * g(chiSquareQuantile(u[i] as number, k))
  return total
}

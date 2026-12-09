import type { Domain } from './domains'

/**
 * Separa valores dentro y fuera del dominio visible. Los de afuera no se
 * descartan: se cuentan para la marca de desborde y siguen contando en B.
 */
export interface OverflowSummary {
  below: number
  above: number
}

export function overflowOf(values: Iterable<number>, domain: Domain): OverflowSummary {
  let below = 0
  let above = 0
  for (const v of values) {
    if (v < domain[0]) below++
    else if (v > domain[1]) above++
  }
  return { below, above }
}

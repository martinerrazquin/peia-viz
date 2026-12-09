/**
 * Cobertura: si un intervalo contiene al parámetro, y el resumen de muchos.
 */
import type { Interval } from './types'

/** Intervalo cerrado: el parámetro en un extremo cuenta como contenido. */
export function contains(interval: Interval, parameter: number): boolean {
  return interval.lower <= parameter && parameter <= interval.upper
}

export interface CoverageTally {
  /** Intervalos que contienen al parámetro. */
  readonly covered: number
  readonly total: number
}

export function tallyCoverage(intervals: Iterable<Interval>, parameter: number): CoverageTally {
  let covered = 0
  let total = 0
  for (const interval of intervals) {
    total += 1
    if (contains(interval, parameter)) covered += 1
  }
  return { covered, total }
}

/** Proporción observada; null si todavía no hay intervalos. */
export function coverageRate(tally: CoverageTally): number | null {
  return tally.total === 0 ? null : tally.covered / tally.total
}

export function width(interval: Interval): number {
  return interval.upper - interval.lower
}

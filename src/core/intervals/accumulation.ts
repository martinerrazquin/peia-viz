/**
 * Acumulación de intervalos sobre réplicas guardadas como estadísticos
 * suficientes. Es común a VIS-02 y VIS-03: la cobertura y el ancho se llevan
 * como sumas y se rehacen con otro `compute` al cambiar el nivel.
 */
import { contains } from './coverage'
import type { Interval } from './types'

/** Sumas acumuladas sobre todos los intervalos del nivel actual. */
export interface IntervalTally {
  readonly covered: number
  readonly widthSum: number
}

export const EMPTY_TALLY: IntervalTally = { covered: 0, widthSum: 0 }

/** Suma la contribución de nuevos resúmenes a la cobertura y el ancho. */
export function addToTally<S>(
  tally: IntervalTally,
  compute: (stats: S) => Interval,
  summaries: readonly S[],
  parameter: number,
): IntervalTally {
  let { covered, widthSum } = tally
  for (const stats of summaries) {
    const interval = compute(stats)
    if (contains(interval, parameter)) covered += 1
    widthSum += interval.upper - interval.lower
  }
  return { covered, widthSum }
}

/** Ancho medio de `count` intervalos; null si todavía no hay ninguno. */
export function meanWidthOf(tally: IntervalTally, count: number): number | null {
  return count === 0 ? null : tally.widthSum / count
}

/**
 * Geometría pura de la pila de intervalos (sin React), para poder testearla.
 */
import { contains } from '../../core/intervals/coverage'
import type { Interval } from '../../core/intervals/types'

/** Filas visibles: los últimos 100 intervalos. */
export const MAX_STACK_ROWS = 100

export interface StackedInterval extends Interval {
  /** Número de réplica (1, 2, …): clave estable de la fila. */
  readonly id: number
  /** Estimación puntual de la réplica (x̄, s², p̂). */
  readonly estimate: number
  /** ¿Contiene al parámetro verdadero? */
  readonly covers: boolean
}

/** Últimos `rows` intervalos para la pila, del más viejo al más nuevo, con su número de réplica. */
export function latestStacked<S>(
  summaries: readonly S[],
  compute: (stats: S) => Interval,
  estimate: (stats: S) => number,
  parameter: number,
  rows: number = MAX_STACK_ROWS,
): StackedInterval[] {
  const first = Math.max(0, summaries.length - rows)
  const out: StackedInterval[] = []
  for (let i = first; i < summaries.length; i++) {
    const stats = summaries[i] as S
    const interval = compute(stats)
    out.push({ ...interval, id: i + 1, estimate: estimate(stats), covers: contains(interval, parameter) })
  }
  return out
}

/** Espacio libre sobre la primera fila para la etiqueta del parámetro verdadero. */
export const STACK_ROWS_TOP = 12

/** Centro vertical de una fila, medido desde el borde superior del área útil del gráfico. */
export function rowCenter(row: number, geometry: RowGeometry): number {
  return STACK_ROWS_TOP + (row + 0.5) * geometry.pitch
}

export interface RowGeometry {
  /** Alto reservado por fila. Fijo: la pila no se reescala mientras crece B. */
  pitch: number
  /** Grosor del segmento (deja un hueco entre filas). */
  thickness: number
  /** Grosor del intervalo más reciente. */
  newestThickness: number
}

/** Geometría de las filas para el alto útil del gráfico (descontado el espacio superior). */
export function rowGeometry(innerHeight: number, maxRows: number): RowGeometry {
  const pitch = (innerHeight - STACK_ROWS_TOP) / maxRows
  const thickness = clamp(pitch * 0.62, 1, 4)
  return { pitch, thickness, newestThickness: clamp(thickness * 2, 3, 6) }
}

/** Los últimos `maxRows` elementos, del más nuevo (fila 0, arriba) al más viejo. */
export function newestFirst<T>(items: readonly T[], maxRows: number): T[] {
  return items.slice(Math.max(0, items.length - maxRows)).reverse()
}

export interface SegmentGeometry {
  x0: number
  x1: number
  /** El intervalo sigue a la izquierda del eje visible. */
  clippedLeft: boolean
  /** El intervalo sigue a la derecha del eje visible. */
  clippedRight: boolean
}

/**
 * Extremos en píxeles recortados al área visible. Un intervalo que se sale del
 * eje no se descarta: se dibuja hasta el borde y se marca el recorte.
 */
export function segmentGeometry(
  interval: Interval,
  x: (value: number) => number,
  range: readonly [number, number],
): SegmentGeometry {
  const [r0, r1] = range
  const a = x(interval.lower)
  const b = x(interval.upper)
  return {
    x0: clamp(a, r0, r1),
    x1: clamp(b, r0, r1),
    clippedLeft: a < r0,
    clippedRight: b > r1,
  }
}

function clamp(value: number, lower: number, upper: number): number {
  return Math.min(upper, Math.max(lower, value))
}

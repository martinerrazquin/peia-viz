/**
 * Catálogo de procedimientos por familia. Sólo se ofrecen las combinaciones
 * válidas (z, t y χ² con la Normal; Wald y Wilson con la Bernoulli, etapa 5).
 * Para sumar un procedimiento basta con definirlo y agregarlo a su familia.
 */
import { type NormalSummary, normalProcedures } from './normalProcedures'
import type { IntervalProcedure } from './types'

export interface ProcedureCatalog {
  normal: readonly IntervalProcedure<'normal', NormalSummary>[]
}

export type IntervalFamily = keyof ProcedureCatalog

export const procedureCatalog: ProcedureCatalog = {
  normal: normalProcedures,
}

export function proceduresFor<F extends IntervalFamily>(family: F): ProcedureCatalog[F] {
  return procedureCatalog[family]
}

export function findProcedure<F extends IntervalFamily>(family: F, id: string): ProcedureCatalog[F][number] {
  const found = proceduresFor(family).find((procedure) => procedure.id === id)
  if (!found) throw new RangeError(`No hay procedimiento «${id}» para la familia ${family}`)
  return found
}

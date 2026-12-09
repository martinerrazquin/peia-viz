/**
 * Catálogo de procedimientos por familia. Sólo se ofrecen las combinaciones
 * válidas (z, t y χ² con la Normal; Wald y Wilson con la Bernoulli, etapa 5).
 * Para sumar un procedimiento basta con definirlo y agregarlo a su familia.
 */
import type { PopulationModel } from '../distributions/registry'
import { type NormalSummary, normalProcedures } from './normalProcedures'
import { type ProportionSummary, proportionProcedures } from './proportionProcedures'
import type { IntervalProcedure, PreparedInterval } from './types'

export interface ProcedureCatalog {
  normal: readonly IntervalProcedure<'normal', NormalSummary>[]
  bernoulli: readonly IntervalProcedure<'bernoulli', ProportionSummary>[]
}

export type IntervalFamily = keyof ProcedureCatalog

export const procedureCatalog: ProcedureCatalog = {
  normal: normalProcedures,
  bernoulli: proportionProcedures,
}

/** Familias con procedimientos, en orden de presentación. */
export const intervalFamilies: readonly IntervalFamily[] = ['normal', 'bernoulli']

/**
 * Procedimiento sin el tipo de sus estadísticos: lo usan los controladores,
 * que guardan los resúmenes que el mismo procedimiento produce.
 */
export type AnyIntervalProcedure = IntervalProcedure<IntervalFamily, unknown>

export function isIntervalFamily(family: string): family is IntervalFamily {
  return family in procedureCatalog
}

export function proceduresFor<F extends IntervalFamily>(family: F): ProcedureCatalog[F] {
  return procedureCatalog[family]
}

export function findProcedure<F extends IntervalFamily>(family: F, id: string): ProcedureCatalog[F][number] {
  const found = proceduresFor(family).find((procedure) => procedure.id === id)
  if (!found) throw new RangeError(`No hay procedimiento «${id}» para la familia ${family}`)
  return found
}

/** Prepara un procedimiento con los parámetros del modelo (deben ser de su familia). */
export function prepareFor(
  procedure: AnyIntervalProcedure,
  model: PopulationModel,
  n: number,
  alpha: number,
): PreparedInterval<unknown> {
  if (model.family !== procedure.family) {
    throw new RangeError(`El procedimiento ${procedure.id} no corresponde a la familia ${model.family}`)
  }
  // La familia coincide, así que los parámetros tienen el tipo que espera `prepare`.
  return procedure.prepare(model.params as Parameters<AnyIntervalProcedure['prepare']>[0], n, alpha)
}

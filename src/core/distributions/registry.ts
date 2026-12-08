import { bernoulli, type BernoulliParams } from './bernoulli'
import { exponential, type ExponentialParams } from './exponential'
import { normal, type NormalParams } from './normal'
import type { DistributionDefinition, ParamRecord } from './types'
import { uniform, type UniformParams } from './uniform'

/** Parámetros de cada familia (unión discriminada por `family`). */
export interface FamilyParams {
  normal: NormalParams
  bernoulli: BernoulliParams
  uniform: UniformParams
  exponential: ExponentialParams
}

export type Family = keyof FamilyParams

/** Modelo poblacional concreto: familia + parámetros coherentes con ella. */
export type PopulationModel = {
  [F in Family]: { family: F; params: FamilyParams[F] }
}[Family]

type Registry = { [F in Family]: DistributionDefinition<FamilyParams[F]> }

export const distributions: Registry = { normal, bernoulli, uniform, exponential }

/** Orden de presentación en el selector. */
export const familyOrder: readonly Family[] = ['normal', 'bernoulli', 'uniform', 'exponential']

/**
 * Definición tipada para un modelo. TypeScript no correlaciona la familia con
 * los parámetros a través del índice, por eso se usa un acceso genérico.
 */
export function definitionOf<F extends Family>(family: F): Registry[F] {
  return distributions[family]
}

/** Operaciones sobre un modelo sin perder la relación familia–parámetros. */
export function withModel<R>(
  model: PopulationModel,
  fn: <P extends ParamRecord>(def: DistributionDefinition<P>, params: P) => R,
): R {
  switch (model.family) {
    case 'normal':
      return fn(normal, model.params)
    case 'bernoulli':
      return fn(bernoulli, model.params)
    case 'uniform':
      return fn(uniform, model.params)
    case 'exponential':
      return fn(exponential, model.params)
  }
}

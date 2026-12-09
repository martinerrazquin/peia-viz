/**
 * Escala típica de la distribución de cada estimador (desvío, o un
 * equivalente robusto IQR/1,349 cuando el desvío no existe o es poco
 * representativo). SÓLO se usa para elegir anchos de bin: no es un resultado
 * que se muestre ni reemplaza a una referencia teórica.
 */
import type { PopulationModel } from '../distributions/registry'
import { inverseGammaQuantile } from '../statistics/densities'
import type { EstimatorDefinition } from './catalog'

const IQR_TO_SD = 1.349

function inverseGammaRobustSpread(n: number, beta: number): number {
  return (inverseGammaQuantile(0.75, n, beta) - inverseGammaQuantile(0.25, n, beta)) / IQR_TO_SD
}

export function spreadHint(model: PopulationModel, estimator: EstimatorDefinition, n: number): number {
  switch (model.family) {
    case 'normal': {
      const { sigma } = model.params
      switch (estimator.id) {
        case 'mean':
          return sigma / Math.sqrt(n)
        case 'median':
          // Aproximación asintótica, suficiente para elegir bins.
          return sigma * Math.sqrt(Math.PI / (2 * n))
        case 'variance-corrected':
          return n > 1 ? sigma ** 2 * Math.sqrt(2 / (n - 1)) : NaN
        case 'variance-mle':
          return n > 1 ? (sigma ** 2 * Math.sqrt(2 * (n - 1))) / n : NaN
      }
      return NaN
    }
    case 'bernoulli': {
      const { p } = model.params
      return Math.sqrt((p * (1 - p)) / n)
    }
    case 'uniform': {
      const { theta } = model.params
      const maxSd = theta * Math.sqrt(n / ((n + 1) ** 2 * (n + 2)))
      switch (estimator.id) {
        case 'max':
          return maxSd
        case 'max-corrected':
          return ((n + 1) / n) * maxSd
        case 'twice-mean':
          return theta / Math.sqrt(3 * n)
      }
      return NaN
    }
    case 'exponential': {
      const { lambda } = model.params
      switch (estimator.id) {
        case 'reciprocal-mean':
          return inverseGammaRobustSpread(n, n * lambda)
        case 'reciprocal-mean-corrected':
          return n > 1 ? inverseGammaRobustSpread(n, (n - 1) * lambda) : NaN
      }
      return NaN
    }
  }
}

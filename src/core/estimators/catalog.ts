/**
 * Catálogo de estimadores y su compatibilidad con cada familia poblacional.
 * La media y la proporción comparten operación, no metadatos de presentación.
 */
import type { Family, PopulationModel } from '../distributions/registry'
import {
  maximum,
  maximumCorrected,
  mean,
  median,
  reciprocalMean,
  reciprocalMeanCorrected,
  sum,
  twiceMean,
  varianceCorrected,
  varianceMle,
} from './statistics'

/** Parámetro poblacional que se estima. */
export type TargetId = 'mu' | 'sigma2' | 'p' | 'theta' | 'lambda'

export interface TargetSpec {
  id: TargetId
  /** Símbolo LaTeX del parámetro. */
  symbolTex: string
  /** Símbolo en texto plano (etiquetas SVG). */
  symbolText: string
  /** Etiqueta del grupo en el selector. */
  groupLabel: string
  /** ¿Mismas unidades que X? Entonces la distribución muestral comparte el eje x de la población. */
  sameUnitsAsX: boolean
}

export const targets: Record<TargetId, TargetSpec> = {
  mu: { id: 'mu', symbolTex: '\\mu', symbolText: 'μ', groupLabel: 'Estimadores de μ', sameUnitsAsX: true },
  sigma2: { id: 'sigma2', symbolTex: '\\sigma^2', symbolText: 'σ²', groupLabel: 'Estimadores de σ²', sameUnitsAsX: false },
  p: { id: 'p', symbolTex: 'p', symbolText: 'p', groupLabel: 'Estimadores de p', sameUnitsAsX: true },
  theta: { id: 'theta', symbolTex: '\\theta', symbolText: 'θ', groupLabel: 'Estimadores de θ', sameUnitsAsX: true },
  // λ tiene unidades de 1/X: eje propio.
  lambda: { id: 'lambda', symbolTex: '\\lambda', symbolText: 'λ', groupLabel: 'Estimadores de λ', sameUnitsAsX: false },
}

export interface EstimatorDefinition {
  /** Identificador estable dentro de la familia. */
  id: string
  family: Family
  label: string
  target: TargetId
  /** Fórmula de la estimación con datos observados (minúsculas), sin el valor. */
  formulaTex: string
  /** Símbolo de la estimación en texto plano (marcas y etiquetas SVG). */
  symbolText: string
  /** Estimador como variable aleatoria (mayúsculas), para referencias teóricas. */
  randomVariableTex: string
  minN: number
  estimate: (sample: readonly number[]) => number
  /**
   * Para estimadores con valores en una retícula (proporción k/n): clave
   * entera de acumulación. La coordenada es k/n; nunca se agrupa por redondeo.
   */
  lattice?: {
    key: (sample: readonly number[]) => number
    coordinate: (key: number, n: number) => number
  }
}

const SUM_X = '\\sum_{i=1}^{n} x_i'
const SUM_SQ = '\\sum_{i=1}^{n} (x_i - \\bar{x})^2'
const MAX_X = '\\max(x_1, \\ldots, x_n)'

export const estimatorCatalog: readonly EstimatorDefinition[] = [
  {
    id: 'mean',
    family: 'normal',
    label: 'Media muestral (MV)',
    target: 'mu',
    formulaTex: `\\bar{x} = \\frac{1}{n} ${SUM_X}`,
    symbolText: 'x̄',
    randomVariableTex: '\\bar{X}',
    minN: 1,
    estimate: mean,
  },
  {
    id: 'median',
    family: 'normal',
    label: 'Mediana muestral',
    target: 'mu',
    formulaTex: '\\operatorname{Med}(x_1, \\ldots, x_n)',
    symbolText: 'Med',
    randomVariableTex: '\\operatorname{Med}(X_1, \\ldots, X_n)',
    minN: 1,
    estimate: median,
  },
  {
    id: 'variance-corrected',
    family: 'normal',
    label: 'Varianza corregida',
    target: 'sigma2',
    formulaTex: `s^2 = \\frac{1}{n-1} ${SUM_SQ}`,
    symbolText: 's²',
    randomVariableTex: 'S^2',
    minN: 2,
    estimate: varianceCorrected,
  },
  {
    id: 'variance-mle',
    family: 'normal',
    label: 'Varianza (MV)',
    target: 'sigma2',
    formulaTex: `\\hat{\\sigma}^2 = \\frac{1}{n} ${SUM_SQ}`,
    symbolText: 'σ̂²',
    randomVariableTex: '\\hat{\\sigma}^2',
    minN: 2,
    estimate: varianceMle,
  },
  {
    id: 'mean',
    family: 'bernoulli',
    label: 'Proporción muestral (MV)',
    target: 'p',
    formulaTex: `\\hat{p} = \\frac{1}{n} ${SUM_X}`,
    symbolText: 'p̂',
    randomVariableTex: '\\hat{p}',
    minN: 1,
    estimate: mean,
    lattice: {
      key: (sample) => Math.round(sum(sample)), // observaciones 0/1: la suma ya es entera
      coordinate: (k, n) => k / n,
    },
  },
  {
    id: 'max',
    family: 'uniform',
    label: 'Máximo muestral (MV)',
    target: 'theta',
    formulaTex: `\\hat{\\theta} = ${MAX_X}`,
    symbolText: 'θ̂',
    randomVariableTex: 'M',
    minN: 1,
    estimate: maximum,
  },
  {
    id: 'max-corrected',
    family: 'uniform',
    label: 'Máximo corregido',
    target: 'theta',
    formulaTex: `\\hat{\\theta} = \\frac{n+1}{n} ${MAX_X}`,
    symbolText: 'θ̂',
    randomVariableTex: 'T',
    minN: 1,
    estimate: maximumCorrected,
  },
  {
    id: 'twice-mean',
    family: 'uniform',
    label: 'Dos veces la media',
    target: 'theta',
    formulaTex: '\\hat{\\theta} = 2\\bar{x}',
    symbolText: 'θ̂',
    randomVariableTex: '2\\bar{X}',
    minN: 1,
    estimate: twiceMean,
  },
  {
    id: 'reciprocal-mean',
    family: 'exponential',
    label: 'Inversa de la media (MV)',
    target: 'lambda',
    formulaTex: `\\hat{\\lambda} = \\frac{1}{\\bar{x}} = \\frac{n}{${SUM_X}}`,
    symbolText: 'λ̂',
    randomVariableTex: '\\hat{\\lambda}',
    minN: 1,
    estimate: reciprocalMean,
  },
  {
    id: 'reciprocal-mean-corrected',
    family: 'exponential',
    label: 'Inversa de la media corregida',
    target: 'lambda',
    formulaTex: `\\tilde{\\lambda} = \\frac{n-1}{${SUM_X}}`,
    symbolText: 'λ̃',
    randomVariableTex: '\\tilde{\\lambda}',
    minN: 2,
    estimate: reciprocalMeanCorrected,
  },
]

/** Estimadores compatibles con una familia, en orden de presentación. */
export function estimatorsFor(family: Family): EstimatorDefinition[] {
  return estimatorCatalog.filter((e) => e.family === family)
}

export function findEstimator(family: Family, id: string): EstimatorDefinition {
  const found = estimatorCatalog.find((e) => e.family === family && e.id === id)
  if (!found) throw new Error(`Estimador desconocido para ${family}: ${id}`)
  return found
}

/** Valor verdadero del parámetro objetivo bajo el modelo (conocido en la simulación). */
export function trueValue(model: PopulationModel, target: TargetId): number {
  switch (target) {
    case 'mu':
      if (model.family === 'normal') return model.params.mu
      break
    case 'sigma2':
      if (model.family === 'normal') return model.params.sigma ** 2
      break
    case 'p':
      if (model.family === 'bernoulli') return model.params.p
      break
    case 'theta':
      if (model.family === 'uniform') return model.params.theta
      break
    case 'lambda':
      if (model.family === 'exponential') return model.params.lambda
      break
  }
  throw new Error(`El objetivo ${target} no corresponde a la familia ${model.family}`)
}

/**
 * Referencias teóricas de VIS-01: distribución del estimador para cada
 * combinación (población, estimador, n). Exactas, salvo la aproximación normal
 * (TCL) de p̂, que se identifica como aproximada.
 *
 * Son específicas de esta visualización: no implican que toda curva de una
 * distribución sea una distribución muestral.
 */
import type { PopulationModel } from '../../../core/distributions/registry'
import type { EstimatorDefinition } from '../../../core/estimators/catalog'
import {
  binomialPmf,
  inverseGammaPdf,
  inverseGammaQuantile,
  normalPdf,
  scaledBetaN1Pdf,
  scaledChiSquarePdf,
} from '../../../core/statistics/densities'
import { numericQuantile } from '../../../core/statistics/quantile'

export type Exactness = 'exact' | 'approximate'

export interface DensityReference {
  measure: 'pdf'
  exactness: Exactness
  /** Expresión LaTeX con variables aleatorias. */
  tex: string
  /** Soporte matemático [inferior, superior] (puede ser infinito). */
  support: [number, number]
  /** Intervalo finito con la masa relevante (cuantil 0,99; 0,95 en colas pesadas). Sólo para escalas. */
  relevantRange: [number, number]
  density: (x: number) => number
  /** Punto donde la densidad no está acotada (se evalúa sólo en puntos interiores). */
  unboundedAt?: number
}

export interface MassPoint {
  /** Clave entera de la retícula (k). */
  key: number
  /** Coordenada en el eje del estimador (k/n). */
  x: number
  probability: number
}

export interface MassReference {
  measure: 'pmf'
  exactness: 'exact'
  tex: string
  masses: MassPoint[]
  relevantRange: [number, number]
}

export type TheoryReference = DensityReference | MassReference

function chiSquareReference(
  scale: number,
  nu: number,
  tex: string,
): DensityReference {
  // Cuantil 0,99 (numérico; sólo sugiere la escala del eje).
  const upper = numericQuantile((y) => scaledChiSquarePdf(y, scale, nu), 0, scale * (nu + 3 * Math.sqrt(2 * nu)), 0.99)
  return {
    measure: 'pdf',
    exactness: 'exact',
    tex,
    support: [0, Infinity],
    relevantRange: [0, upper],
    density: (y) => scaledChiSquarePdf(y, scale, nu),
    ...(nu === 1 ? { unboundedAt: 0 } : {}),
  }
}

function betaN1Reference(n: number, c: number, tex: string): DensityReference {
  return {
    measure: 'pdf',
    exactness: 'exact',
    tex,
    support: [0, c],
    relevantRange: [0, c],
    density: (t) => scaledBetaN1Pdf(t, n, c),
  }
}

/** Referencia exacta, o null si no está implementada para la combinación. */
export function exactReference(
  model: PopulationModel,
  estimator: EstimatorDefinition,
  n: number,
): TheoryReference | null {
  if (n < estimator.minN) return null
  switch (model.family) {
    case 'normal': {
      const { mu, sigma } = model.params
      const s2 = sigma * sigma
      switch (estimator.id) {
        case 'mean': {
          const variance = s2 / n
          const sd = Math.sqrt(variance)
          return {
            measure: 'pdf',
            exactness: 'exact',
            tex: '\\bar{X} \\sim \\mathcal{N}\\!\\left(\\mu,\\, \\frac{\\sigma^2}{n}\\right)',
            support: [-Infinity, Infinity],
            relevantRange: [mu - 4 * sd, mu + 4 * sd],
            density: (x) => normalPdf(x, mu, variance),
          }
        }
        case 'variance-corrected':
          return chiSquareReference(
            s2 / (n - 1),
            n - 1,
            'S^2 \\sim \\frac{\\sigma^2}{n-1}\\,\\chi^2_{n-1}',
          )
        case 'variance-mle':
          return chiSquareReference(s2 / n, n - 1, '\\hat{\\sigma}^2 \\sim \\frac{\\sigma^2}{n}\\,\\chi^2_{n-1}')
        default:
          return null // mediana: no implementada en V1
      }
    }
    case 'bernoulli': {
      if (estimator.id !== 'mean') return null
      const { p } = model.params
      const tex = 'n\\hat{p} \\sim \\operatorname{Binomial}(n,\\, p)'
      if (p === 0 || p === 1) {
        // Masa puntual: p̂ = p con probabilidad 1.
        const key = p === 0 ? 0 : n
        return { measure: 'pmf', exactness: 'exact', tex, masses: [{ key, x: p, probability: 1 }], relevantRange: [0, 1] }
      }
      const masses: MassPoint[] = []
      for (let k = 0; k <= n; k++) masses.push({ key: k, x: k / n, probability: binomialPmf(k, n, p) })
      return { measure: 'pmf', exactness: 'exact', tex, masses, relevantRange: [0, 1] }
    }
    case 'uniform': {
      const { theta } = model.params
      switch (estimator.id) {
        case 'max':
          return betaN1Reference(n, theta, 'M/\\theta \\sim \\operatorname{Beta}(n,\\, 1)')
        case 'max-corrected':
          return betaN1Reference(
            n,
            ((n + 1) / n) * theta,
            'T/c \\sim \\operatorname{Beta}(n,\\, 1),\\quad c = \\tfrac{n+1}{n}\\,\\theta',
          )
        default:
          return null // dos veces la media: no implementada en V1
      }
    }
    case 'exponential': {
      const { lambda } = model.params
      // c/ΣXᵢ con ΣXᵢ ~ Gamma(n, λ)  ⇒  Gamma-inversa(n, cλ).
      let c: number
      let tex: string
      switch (estimator.id) {
        case 'reciprocal-mean':
          c = n
          tex = '\\hat{\\lambda} = \\frac{n}{\\sum X_i},\\quad \\sum_{i=1}^{n} X_i \\sim \\operatorname{Gamma}(n,\\, \\lambda)'
          break
        case 'reciprocal-mean-corrected':
          c = n - 1
          tex = '\\tilde{\\lambda} = \\frac{n-1}{\\sum X_i},\\quad \\sum_{i=1}^{n} X_i \\sim \\operatorname{Gamma}(n,\\, \\lambda)'
          break
        default:
          return null
      }
      const beta = c * lambda
      return {
        measure: 'pdf',
        exactness: 'exact',
        tex,
        support: [0, Infinity],
        // Cola derecha pesada (con n = 1 la esperanza es infinita): el rango relevante llega al
        // cuantil 0,95 (decisión del docente); lo que excede se señala como desborde.
        relevantRange: [0, inverseGammaQuantile(0.95, n, beta)],
        density: (y) => inverseGammaPdf(y, n, beta),
      }
    }
  }
}

/**
 * Aproximación normal por TCL de p̂: N(p, p(1−p)/n). Sólo para la proporción
 * muestral y sólo si p ∈ (0, 1) (con p = 0 o 1 la varianza es 0).
 * Es una densidad: para compararla con masas en la retícula k/n se dibuja
 * multiplicada por el espaciado 1/n (decisión de presentación de la vista).
 */
export function approximateReference(
  model: PopulationModel,
  estimator: EstimatorDefinition,
  n: number,
): DensityReference | null {
  if (model.family !== 'bernoulli' || estimator.id !== 'mean') return null
  const { p } = model.params
  if (!(p > 0 && p < 1)) return null
  const variance = (p * (1 - p)) / n
  const sd = Math.sqrt(variance)
  return {
    measure: 'pdf',
    exactness: 'approximate',
    tex: '\\hat{p} \\approx \\mathcal{N}\\!\\left(p,\\, \\frac{p(1-p)}{n}\\right)',
    support: [-Infinity, Infinity],
    relevantRange: [p - 4 * sd, p + 4 * sd],
    density: (x) => normalPdf(x, p, variance),
  }
}

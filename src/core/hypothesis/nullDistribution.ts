/** Densidad, soporte y escala típica de la distribución del estadístico bajo H₀ (para dibujarla). */
import { chiSquareDensity } from '../statistics/chiSquare'
import { standardNormalPdf } from '../statistics/normalDistribution'
import { studentTPdf } from '../statistics/studentT'
import type { NullDistribution } from './types'

export interface NullDensity {
  density: (x: number) => number
  support: readonly [number, number]
  /** Desvío típico (para elegir el ancho de los bins). */
  spread: number
  /** Punto donde la densidad no está acotada (χ² con 1 grado de libertad, en 0). */
  unboundedAt?: number
}

export function nullDensityOf(dist: NullDistribution): NullDensity {
  switch (dist.kind) {
    case 'normal':
      return { density: standardNormalPdf, support: [-Infinity, Infinity], spread: 1 }
    case 't':
      return {
        density: (x) => studentTPdf(x, dist.df),
        support: [-Infinity, Infinity],
        spread: dist.df > 2 ? Math.sqrt(dist.df / (dist.df - 2)) : 1.5,
      }
    case 'chi2':
      return {
        density: (x) => chiSquareDensity(x, dist.df),
        support: [0, Infinity],
        spread: Math.sqrt(2 * dist.df),
        unboundedAt: dist.df < 2 ? 0 : undefined,
      }
  }
}

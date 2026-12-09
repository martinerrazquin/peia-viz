/**
 * Tipos de los tests de hipótesis de una población.
 *
 * Igual que los intervalos, un test se «prepara» una vez por (población, n, α,
 * H₁, θ₀): ahí se calculan los valores críticos. Después cada réplica sólo
 * evalúa su estadístico con sus estadísticos suficientes, así que cambiar α,
 * H₁ o θ₀ recalcula todas las decisiones sin generar datos nuevos.
 */
import type { Family, FamilyParams } from '../distributions/registry'
import type { TargetId } from '../estimators/catalog'
import type { LevelKind } from '../intervals/levels'

/** Hipótesis alternativa: θ ≠ θ₀, θ > θ₀ o θ < θ₀. */
export type Alternative = 'two-sided' | 'greater' | 'less'

export const ALTERNATIVES: readonly Alternative[] = ['two-sided', 'greater', 'less']

/** Distribución del estadístico bajo H₀ (para dibujarla). */
export type NullDistribution =
  | { readonly kind: 'normal' }
  | { readonly kind: 't'; readonly df: number }
  | { readonly kind: 'chi2'; readonly df: number }

/**
 * Región de rechazo en la escala del estadístico: se rechaza si el estadístico
 * es menor que `lower` o mayor que `upper` (null: sin cota de ese lado).
 */
export interface RejectionRegion {
  readonly lower: number | null
  readonly upper: number | null
}

export function inRegion(region: RejectionRegion, statistic: number): boolean {
  return (region.lower !== null && statistic < region.lower) || (region.upper !== null && statistic > region.upper)
}

export interface PreparedTest<S> {
  readonly alpha: number
  readonly n: number
  readonly alternative: Alternative
  /** θ₀: valor del parámetro bajo H₀ (μ₀, σ₀² o p₀). */
  readonly nullValue: number
  readonly nullDistribution: NullDistribution
  readonly region: RejectionRegion
  statistic(stats: S): number
  pValue(stats: S): number
  rejects(stats: S): boolean
  /**
   * Probabilidad exacta de rechazar H₀ si los parámetros verdaderos son `truth`:
   * la potencia si H₀ es falsa; el tamaño real si es verdadera.
   */
  rejectionProbability(truth: unknown): number
}

export interface TestProcedure<F extends Family, S> {
  readonly id: string
  readonly family: F
  /** Parámetro sobre el que se plantea H₀. */
  readonly target: TargetId
  readonly label: string
  readonly minN: number
  /** Cómo se cumple el nivel α bajo H₀ (exacto o asintótico). */
  readonly levelKind: LevelKind
  /** Símbolo del estadístico en TeX (Z, T, X²). */
  readonly statisticTex: string
  summarize(sample: readonly number[]): S
  /**
   * `params`: parámetros de la población (z usa la σ conocida). La
   * probabilidad exacta de rechazar recibe los verdaderos por separado.
   */
  prepare(
    params: FamilyParams[F],
    n: number,
    alpha: number,
    alternative: Alternative,
    nullValue: number,
  ): PreparedTest<S>
}

export function requireTestPreparation(
  procedure: { label: string; minN: number },
  n: number,
  alpha: number,
  nullValue: number,
): void {
  if (!Number.isInteger(n) || n < procedure.minN) {
    throw new RangeError(`${procedure.label} requiere n entero ≥ ${procedure.minN}: ${n}`)
  }
  if (!(alpha > 0 && alpha < 1)) throw new RangeError(`α debe cumplir 0 < α < 1: ${alpha}`)
  if (!Number.isFinite(nullValue)) throw new RangeError(`θ₀ inválido: ${nullValue}`)
}

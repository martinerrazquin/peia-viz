/**
 * Tipos comunes de los procedimientos de intervalos de confianza.
 *
 * Un procedimiento se «prepara» una vez por (población, n, α): ahí se calculan
 * los valores críticos, que no dependen de la muestra. Después `compute` arma
 * el intervalo de cada réplica a partir de sus estadísticos suficientes, sin
 * volver a invertir ninguna distribución. Así, cambiar el nivel recalcula miles
 * de intervalos con un solo cálculo de cuantiles.
 */
import type { Family, FamilyParams } from '../distributions/registry'
import type { TargetId } from '../estimators/catalog'
import type { LevelKind } from './levels'

export interface Interval {
  readonly lower: number
  readonly upper: number
}

/** Valores críticos de cada procedimiento (para la fórmula con números). */
export type CriticalValues =
  | { readonly kind: 'z'; readonly z: number }
  | { readonly kind: 't'; readonly t: number; readonly df: number }
  | {
      readonly kind: 'chi2'
      /** χ²_{ν; α/2}: deja α/2 a la izquierda. */
      readonly lower: number
      /** χ²_{ν; 1−α/2}: deja α/2 a la derecha. */
      readonly upper: number
      readonly df: number
    }

export interface PreparedInterval<S> {
  readonly alpha: number
  readonly n: number
  readonly critical: CriticalValues
  /** Ancho común a todas las muestras (z con σ conocida); null si depende de la muestra. */
  readonly fixedWidth: number | null
  /** Intervalo a partir de los estadísticos suficientes de una muestra. */
  compute(stats: S): Interval
  /**
   * Nivel exacto: probabilidad de cobertura real para un valor del parámetro.
   * Sólo en procedimientos de nivel asintótico o aproximado; en los exactos no
   * hace falta, porque coincide con 1 − α.
   */
  readonly coverageProbability?: (parameter: number) => number
}

export interface IntervalProcedure<F extends Family, S> {
  /** Identificador estable dentro de la familia. */
  readonly id: string
  readonly family: F
  /** Parámetro que cubre el intervalo. */
  readonly target: TargetId
  readonly label: string
  /** Tamaño muestral mínimo con el que el procedimiento está definido. */
  readonly minN: number
  /** Cómo se cumple el nivel nominal (ver LevelKind). */
  readonly levelKind: LevelKind
  /** Estadísticos suficientes de una muestra (lo único que se guarda por réplica). */
  summarize(sample: readonly number[]): S
  /** Estimación puntual de la réplica (x̄, s², p̂), para marcarla y mostrarla. */
  estimate(stats: S): number
  /** Símbolo de la estimación en texto plano (x̄, s², p̂). */
  readonly estimateSymbol: string
  prepare(params: FamilyParams[F], n: number, alpha: number): PreparedInterval<S>
}

/** Valida n y α antes de preparar un procedimiento. */
export function requirePreparation(procedure: { label: string; minN: number }, n: number, alpha: number): void {
  if (!Number.isInteger(n) || n < procedure.minN) {
    throw new RangeError(`${procedure.label} requiere n entero ≥ ${procedure.minN}: ${n}`)
  }
  if (!(alpha > 0 && alpha < 1)) throw new RangeError(`α debe cumplir 0 < α < 1: ${alpha}`)
}

// ---------- Dos poblaciones (VIS-03) ----------

/**
 * Valor crítico de un procedimiento de dos muestras: z fijo (proporciones) o
 * t con los gl de Satterthwaite de cada muestra (Welch).
 */
export type TwoSampleCritical =
  | { readonly kind: 'z'; readonly z: number }
  | {
      readonly kind: 'welch'
      /** t_{ν; 1−α/2} para un ν real cualquiera. */
      readonly tFor: (nu: number) => number
    }

export interface PreparedTwoSample<S> {
  readonly alpha: number
  readonly n1: number
  readonly n2: number
  readonly critical: TwoSampleCritical
  compute(stats: S): Interval
  /**
   * Nivel exacto (cobertura real) con los parámetros con que se preparó. Se
   * calcula la primera vez que se pide y queda guardado. Sólo en
   * procedimientos de nivel asintótico o aproximado.
   */
  readonly exactLevel?: () => number
}

export interface TwoSampleProcedure<F extends Family, S> {
  readonly id: string
  readonly family: F
  readonly label: string
  /** Tamaño mínimo de cada muestra. */
  readonly minN: number
  readonly levelKind: LevelKind
  /** Parámetro cubierto, en texto plano y en TeX (μ₁ − μ₂, p₁ − p₂). */
  readonly differenceSymbol: string
  readonly differenceTex: string
  /** Estimación puntual en texto plano (x̄₁ − x̄₂, p̂₁ − p̂₂). */
  readonly estimateSymbol: string
  trueDifference(params1: FamilyParams[F], params2: FamilyParams[F]): number
  summarize(sample1: readonly number[], sample2: readonly number[]): S
  estimate(stats: S): number
  prepare(
    params1: FamilyParams[F],
    params2: FamilyParams[F],
    n1: number,
    n2: number,
    alpha: number,
  ): PreparedTwoSample<S>
}

/** Valida n₁, n₂ y α antes de preparar un procedimiento de dos muestras. */
export function requireTwoSamplePreparation(
  procedure: { label: string; minN: number },
  n1: number,
  n2: number,
  alpha: number,
): void {
  requirePreparation(procedure, n1, alpha)
  requirePreparation(procedure, n2, alpha)
}

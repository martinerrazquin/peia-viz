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
   * Sólo en procedimientos de nivel asintótico (Wald, Wilson); en los exactos no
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
  /**
   * La cobertura es exactamente 1 − α bajo el modelo (z, t y χ² con población
   * normal). Si es false, el nivel es asintótico (TCL): la vista lo aclara y
   * ofrece el toggle «Mostrar nivel exacto».
   */
  readonly exactCoverage: boolean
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

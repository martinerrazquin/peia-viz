/**
 * Valores iniciales de VIS-02 (ajustables tras la revisión visual). Fases,
 * velocidades, lotes y límite de B son los del motor compartido.
 */
import { MAX_RESULTS } from '../../components/experiment/runner'
import { MAX_STACK_ROWS } from '../../components/intervals/stackLayout'

export const DEFAULT_N = 10

export const DEFAULT_PROCEDURE = 't-mean'

/** Límite técnico de intervalos por configuración. */
export const MAX_INTERVALS = MAX_RESULTS

/** Intervalos visibles en la pila. */
export const STACK_ROWS = MAX_STACK_ROWS

/** Procedimientos ofrecidos (todos los del catálogo de una población). */
export const OFFERED_PROCEDURES: ReadonlySet<string> = new Set(['z-mean', 't-mean', 'chi2-variance', 'wald', 'wilson'])

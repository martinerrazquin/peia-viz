/** Constantes de VIS-03 (intervalos de confianza para dos poblaciones). */
import { MAX_RESULTS } from '../../components/experiment/runner'
import { MAX_STACK_ROWS } from '../../components/intervals/stackLayout'

export const DEFAULT_N = 10
export const MAX_INTERVALS = MAX_RESULTS
export const STACK_ROWS = MAX_STACK_ROWS

/** p se limita a [0,01; 0,99], igual que en VIS-02. */
export const PARAMETER_LIMITS: Readonly<Record<string, { min: number; max: number }>> = {
  p: { min: 0.01, max: 0.99 },
}

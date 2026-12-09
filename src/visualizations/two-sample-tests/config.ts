/** Constantes de VIS-05 (tests de hipótesis para dos poblaciones). */
import { MAX_RESULTS } from '../../components/experiment/runner'
import type { TwoSampleTestFamily } from '../../core/hypothesis/twoSampleTests'

export const DEFAULT_N = 10
export const MAX_TESTS = MAX_RESULTS

/** Familias ofrecidas. */
export const OFFERED_FAMILIES: readonly TwoSampleTestFamily[] = ['normal', 'bernoulli']

/** p se limita a [0,01; 0,99], igual que en los IC. */
export const PARAMETER_LIMITS: Readonly<Record<string, { min: number; max: number }>> = {
  p: { min: 0.01, max: 0.99 },
}

/** Slider de Δ₀ (sólo Welch: el combinado fija H₀: p₁ = p₂). */
export const NULL_DIFFERENCE = { min: -10, max: 10, step: 0.1, default: 0 } as const

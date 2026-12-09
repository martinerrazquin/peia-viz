/** Constantes de VIS-04 (tests de hipótesis, una población). */
import { MAX_RESULTS } from '../../components/experiment/runner'
import type { TargetId } from '../../core/estimators/catalog'

export const DEFAULT_N = 10
export const DEFAULT_TEST = 't-test'
export const MAX_TESTS = MAX_RESULTS

/** Tests ofrecidos (la etapa 4 suma z, χ² y la proporción). */
export const OFFERED_TESTS: ReadonlySet<string> = new Set(['t-test'])

/** p se limita a [0,01; 0,99], igual que en los IC. */
export const PARAMETER_LIMITS: Readonly<Record<string, { min: number; max: number }>> = {
  p: { min: 0.01, max: 0.99 },
}

/** Slider del valor de H₀ para cada parámetro. */
export interface NullValueSpec {
  symbolTex: string
  symbolText: string
  label: string
  min: number
  max: number
  step: number
  default: number
}

export const NULL_VALUE_SPECS: Partial<Record<TargetId, NullValueSpec>> = {
  mu: { symbolTex: '\\mu_0', symbolText: 'μ₀', label: 'Valor de μ bajo H₀', min: -10, max: 10, step: 0.1, default: 0 },
  sigma2: { symbolTex: '\\sigma_0^2', symbolText: 'σ₀²', label: 'Valor de σ² bajo H₀', min: 0.1, max: 25, step: 0.1, default: 4 },
  p: { symbolTex: 'p_0', symbolText: 'p₀', label: 'Valor de p bajo H₀', min: 0.01, max: 0.99, step: 0.01, default: 0.5 },
}

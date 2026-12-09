/** Símbolos y textos de VIS-06. */
import type { BayesFamily } from '../../core/bayes/conjugate'

export interface ParameterSymbol {
  /** Símbolo en TeX. */
  readonly tex: string
  /** Símbolo en texto plano. */
  readonly text: string
  /** MLE en texto plano. */
  readonly hatText: string
}

export const PARAMETER_SYMBOL: Readonly<Record<BayesFamily, ParameterSymbol>> = {
  bernoulli: { tex: 'p', text: 'p', hatText: 'p̂' },
  normal: { tex: '\\mu', text: 'μ', hatText: 'x̄' },
  exponential: { tex: '\\lambda', text: 'λ', hatText: 'λ̂' },
}

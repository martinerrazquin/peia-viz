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

/** Aclaración del modelo, al final de «¿Qué estoy observando?». */
export const FAMILY_NOTE: Readonly<Record<BayesFamily, string | null>> = {
  bernoulli: null,
  normal:
    'En el modelo normal se supone conocido el desvío σ de la población (el del slider): lo único desconocido es μ. ' +
    'La precisión (1/varianza) del posterior es la suma de la precisión de la prior y la de los datos, n/σ², y su ' +
    'media es el promedio de m₀ y x̄ ponderado por esas precisiones.',
  exponential:
    'λ es la tasa de la exponencial: la media de la población es 1/λ. Con la prior Gamma(α, β), el posterior es ' +
    'Gamma(α + n, β + Σx): la prior equivale a α observaciones previas que suman β.',
}

/** Cobertura frecuentista exacta del intervalo de credibilidad (acompaña al toggle). */
export const EXACT_COVERAGE_TEX: Readonly<Record<BayesFamily, string>> = {
  bernoulli: 'P_p\\big(p \\in IC\\big) = \\sum_{k=0}^{n} \\binom{n}{k} p^k (1-p)^{n-k}\\, \\mathbb{1}\\{p \\in IC(k)\\}',
  normal:
    'P_\\mu\\big(\\mu \\in IC\\big) = P\\big(\\lvert w\\bar X + (1-w)\\,m_0 - \\mu \\rvert \\le z\\, s_n\\big),\\quad w = \\tfrac{n/\\sigma^2}{1/s_0^2 + n/\\sigma^2}',
  exponential:
    'P_\\lambda\\big(\\lambda \\in IC\\big) = P\\big(g_{\\text{inf}} \\le \\lambda(\\beta + \\textstyle\\sum X_i) \\le g_{\\text{sup}}\\big),' +
    '\\quad \\lambda \\textstyle\\sum X_i \\sim \\operatorname{Gamma}(n, 1),\\; g\\text{: cuantiles de } \\operatorname{Gamma}(\\alpha + n, 1)',
}

/**
 * Fórmulas KaTeX de VIS-05: hipótesis con sus valores; estadístico simbólico
 * y con los números de la réplica; ν̂ (Welch) o p̄ (combinado), p-valor y decisión.
 */
import { texNumber } from '../../core/format/number'
import type { PreparedTwoSampleTest, TwoSampleTestFamily } from '../../core/hypothesis/twoSampleTests'
import type { Alternative } from '../../core/hypothesis/types'
import { satterthwaiteDegrees, type TwoNormalSummary, type TwoProportionSummary } from '../../core/intervals/twoSampleProcedures'

const RELATION: Record<Alternative, { null: string; alt: string; text: string }> = {
  'two-sided': { null: '=', alt: '\\neq', text: '≠' },
  greater: { null: '\\le', alt: '>', text: '>' },
  less: { null: '\\ge', alt: '<', text: '<' },
}

/** H₀ y H₁: μ₁ − μ₂ frente a Δ₀ (Welch) o p₁ frente a p₂ (combinado). En los unilaterales H₀ es compuesta. */
export function hypothesesTex(family: TwoSampleTestFamily, alternative: Alternative, nullValue: number): string {
  const r = RELATION[alternative]
  if (family === 'bernoulli') return `H_0: p_1 ${r.null} p_2 \\quad\\text{frente a}\\quad H_1: p_1 ${r.alt} p_2`
  const v = texNumber(nullValue)
  return `H_0: \\mu_1 - \\mu_2 ${r.null} ${v} \\quad\\text{frente a}\\quad H_1: \\mu_1 - \\mu_2 ${r.alt} ${v}`
}

/** Opciones del selector de H₁ (texto plano). */
export function alternativeLabel(family: TwoSampleTestFamily, alternative: Alternative): string {
  const sign = RELATION[alternative].text
  return family === 'bernoulli' ? `H₁: p₁ ${sign} p₂` : `H₁: μ₁ − μ₂ ${sign} Δ₀`
}

function operand(x: number): string {
  return x < 0 ? `(${texNumber(x)})` : texNumber(x)
}

export interface TestFormula {
  /** Estadístico simbólico y con los números de la réplica. */
  statistic: string
  /** ν̂ o p̄, p-valor y decisión (null sin réplica). */
  decision: string | null
}

export function testFormula(
  family: TwoSampleTestFamily,
  prepared: PreparedTwoSampleTest<unknown>,
  stats: unknown,
  alphaText: string,
): TestFormula {
  const { n1, n2, nullValue } = prepared
  let symbolic: string
  let numbers: string | null = null
  let detail = ''
  if (family === 'normal') {
    symbolic =
      nullValue === 0
        ? 'T = \\frac{\\bar{x}_1 - \\bar{x}_2}{\\sqrt{s_1^2/n_1 + s_2^2/n_2}}'
        : 'T = \\frac{(\\bar{x}_1 - \\bar{x}_2) - \\Delta_0}{\\sqrt{s_1^2/n_1 + s_2^2/n_2}}'
    const s = stats as TwoNormalSummary | null
    if (s) {
      const head = `${texNumber(s.mean1)} - ${operand(s.mean2)}`
      numbers = `\\frac{${nullValue === 0 ? head : `(${head}) - ${operand(nullValue)}`}}{\\sqrt{${texNumber(s.variance1)}/${n1} + ${texNumber(s.variance2)}/${n2}}}`
      detail = `\\hat{\\nu} = ${texNumber(satterthwaiteDegrees(s.variance1, n1, s.variance2, n2))},\\;`
    }
  } else {
    symbolic = 'Z = \\frac{\\hat{p}_1 - \\hat{p}_2}{\\sqrt{\\bar{p}(1-\\bar{p})(1/n_1 + 1/n_2)}}'
    const s = stats as TwoProportionSummary | null
    if (s) {
      const pooled = (s.successes1 + s.successes2) / (n1 + n2)
      numbers = `\\frac{${texNumber(s.successes1 / n1)} - ${texNumber(s.successes2 / n2)}}{\\sqrt{${texNumber(pooled)}\\cdot ${texNumber(1 - pooled)}\\cdot(1/${n1} + 1/${n2})}}`
      detail = `\\bar{p} = \\tfrac{${s.successes1} + ${s.successes2}}{${n1} + ${n2}} = ${texNumber(pooled)},\\;`
    }
  }
  if (numbers === null) return { statistic: `${symbolic} = \\text{—}`, decision: null }
  const value = prepared.statistic(stats)
  const p = prepared.pValue(stats)
  const decision = prepared.rejects(stats) ? `\\textbf{se rechaza } H_0` : `\\text{no se rechaza } H_0`
  return {
    statistic: `${symbolic} = ${numbers} = ${texNumber(value)}`,
    decision: `${detail} p\\text{-valor} = ${texNumber(p)} \\;\\Rightarrow\\; ${decision}\\ (\\alpha = ${alphaText})`,
  }
}

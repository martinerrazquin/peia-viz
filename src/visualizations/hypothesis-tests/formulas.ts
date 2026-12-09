/**
 * Fórmulas KaTeX de VIS-04: hipótesis con sus valores, estadístico simbólico
 * y con los números de la réplica, p-valor y decisión.
 */
import type { NormalSummary } from '../../core/intervals/normalProcedures'
import type { ProportionSummary } from '../../core/intervals/proportionProcedures'
import { texNumber } from '../../core/format/number'
import type { Alternative, PreparedTest } from '../../core/hypothesis/types'

const PARAMETER_TEX: Record<string, string> = { mu: '\\mu', sigma2: '\\sigma^2', p: 'p' }

/** H₀ y H₁ con el valor de θ₀. En los unilaterales H₀ es compuesta. */
export function hypothesesTex(target: string, alternative: Alternative, nullValue: number): string {
  const theta = PARAMETER_TEX[target] ?? '\\theta'
  const v = texNumber(nullValue)
  switch (alternative) {
    case 'two-sided':
      return `H_0: ${theta} = ${v} \\quad\\text{frente a}\\quad H_1: ${theta} \\neq ${v}`
    case 'greater':
      return `H_0: ${theta} \\le ${v} \\quad\\text{frente a}\\quad H_1: ${theta} > ${v}`
    case 'less':
      return `H_0: ${theta} \\ge ${v} \\quad\\text{frente a}\\quad H_1: ${theta} < ${v}`
  }
}

/** Opciones del selector de H₁ (texto plano). */
export function alternativeLabel(target: string, alternative: Alternative): string {
  const theta = { mu: 'μ', sigma2: 'σ²', p: 'p' }[target] ?? 'θ'
  const theta0 = { mu: 'μ₀', sigma2: 'σ₀²', p: 'p₀' }[target] ?? 'θ₀'
  const sign = alternative === 'two-sided' ? '≠' : alternative === 'greater' ? '>' : '<'
  return `H₁: ${theta} ${sign} ${theta0}`
}

function operand(x: number): string {
  return x < 0 ? `(${texNumber(x)})` : texNumber(x)
}

/** Estadístico (simbólico y con números), p-valor y decisión. */
export function statisticTex(
  testId: string,
  prepared: PreparedTest<unknown>,
  stats: unknown,
  sigma: number,
  alphaText: string,
): string {
  const { n, nullValue } = prepared
  let symbolic: string
  let numbers: string | null = null
  switch (testId) {
    case 'z-test': {
      symbolic = 'Z = \\frac{\\bar{x} - \\mu_0}{\\sigma/\\sqrt{n}}'
      const s = stats as NormalSummary | null
      if (s) numbers = `\\frac{${texNumber(s.mean)} - ${operand(nullValue)}}{${texNumber(sigma)}/\\sqrt{${n}}}`
      break
    }
    case 't-test': {
      symbolic = 'T = \\frac{\\bar{x} - \\mu_0}{s/\\sqrt{n}}'
      const s = stats as NormalSummary | null
      if (s) numbers = `\\frac{${texNumber(s.mean)} - ${operand(nullValue)}}{${texNumber(Math.sqrt(s.variance))}/\\sqrt{${n}}}`
      break
    }
    case 'chi2-test': {
      symbolic = 'X^2 = \\frac{(n-1)\\,s^2}{\\sigma_0^2}'
      const s = stats as NormalSummary | null
      if (s) numbers = `\\frac{${n - 1}\\cdot ${texNumber(s.variance)}}{${texNumber(nullValue)}}`
      break
    }
    case 'score-test': {
      symbolic = 'Z = \\frac{\\hat{p} - p_0}{\\sqrt{p_0(1-p_0)/n}}'
      const s = stats as ProportionSummary | null
      if (s)
        numbers = `\\frac{${texNumber(s.successes / n)} - ${texNumber(nullValue)}}{\\sqrt{${texNumber(nullValue)}\\cdot ${texNumber(1 - nullValue)}/${n}}}`
      break
    }
    default:
      throw new RangeError(`Sin fórmula para ${testId}`)
  }
  if (numbers === null) return `${symbolic} = \\text{—}`
  const value = prepared.statistic(stats)
  const p = prepared.pValue(stats)
  const decision = prepared.rejects(stats) ? `\\textbf{se rechaza } H_0` : `\\text{no se rechaza } H_0`
  return `${symbolic} = ${numbers} = ${texNumber(value)} \\;\\Rightarrow\\; p\\text{-valor} = ${texNumber(p)} \\;\\Rightarrow\\; ${decision}\\ (\\alpha = ${alphaText})`
}

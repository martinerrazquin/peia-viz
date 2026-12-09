/**
 * Fórmulas KaTeX de VIS-03: simbólica y con los números de la réplica.
 * En Welch el valor crítico cambia con cada muestra (ν̂ depende de s₁ y s₂),
 * así que se muestra ν̂ junto con su t.
 */
import { texNumber } from '../../core/format/number'
import {
  satterthwaiteDegrees,
  type TwoNormalSummary,
  type TwoProportionSummary,
} from '../../core/intervals/twoSampleProcedures'
import type { PreparedTwoSample } from '../../core/intervals/types'

/** 1 − α/2 con coma decimal (0,975 con 95 %). */
function upperProbability(alpha: number): string {
  return texNumber(1 - alpha / 2, { significant: 5 })
}

function bounds(lower: number, upper: number): string {
  return `\\left[${texNumber(lower)};\\ ${texNumber(upper)}\\right]`
}

/** Número entre paréntesis si es negativo, para restarlo sin ambigüedad: 1,2 − (−0,4). */
function operand(x: number): string {
  return x < 0 ? `(${texNumber(x)})` : texNumber(x)
}

export function twoSampleIntervalTex(procedureId: string, prepared: PreparedTwoSample<unknown>, stats: unknown): string {
  switch (procedureId) {
    case 'welch':
      return welchTex(prepared, stats as TwoNormalSummary | null)
    case 'wald-difference':
    case 'agresti-caffo':
      return proportionTex(procedureId, prepared, stats as TwoProportionSummary | null)
    default:
      throw new RangeError(`Sin fórmula para ${procedureId}`)
  }
}

function welchTex(prepared: PreparedTwoSample<unknown>, s: TwoNormalSummary | null): string {
  const { critical, alpha, n1, n2 } = prepared
  if (critical.kind !== 'welch') throw new Error('Welch usa un valor crítico t por muestra')
  const p = upperProbability(alpha)
  const symbolic = `(\\bar{x}_1 - \\bar{x}_2) \\pm t_{\\hat{\\nu};\\,${p}}\\sqrt{\\frac{s_1^2}{n_1} + \\frac{s_2^2}{n_2}}`
  if (!s) return `${symbolic} = \\text{—}`
  const nu = satterthwaiteDegrees(s.variance1, n1, s.variance2, n2)
  const t = critical.tFor(nu)
  const center = s.mean1 - s.mean2
  const margin = t * Math.sqrt(s.variance1 / n1 + s.variance2 / n2)
  const numbers =
    `(${texNumber(s.mean1)} - ${operand(s.mean2)}) \\pm ${texNumber(t)}\\cdot` +
    `\\sqrt{\\frac{${texNumber(s.variance1)}}{${n1}} + \\frac{${texNumber(s.variance2)}}{${n2}}}`
  return `${symbolic} = ${numbers} = ${bounds(center - margin, center + margin)},\\quad \\hat{\\nu} = ${texNumber(nu)}`
}

function proportionTex(
  procedureId: 'wald-difference' | 'agresti-caffo',
  prepared: PreparedTwoSample<unknown>,
  s: TwoProportionSummary | null,
): string {
  const { critical, alpha } = prepared
  if (critical.kind !== 'z') throw new Error('Las proporciones usan un valor crítico z')
  const z = `z_{${upperProbability(alpha)}}`
  const hat = procedureId === 'wald-difference' ? '\\hat' : '\\tilde'
  const nn = procedureId === 'wald-difference' ? ['n_1', 'n_2'] : ['\\tilde{n}_1', '\\tilde{n}_2']
  const symbolic =
    `(${hat}{p}_1 - ${hat}{p}_2) \\pm ${z}\\sqrt{\\frac{${hat}{p}_1(1-${hat}{p}_1)}{${nn[0]}} + \\frac{${hat}{p}_2(1-${hat}{p}_2)}{${nn[1]}}}`
  const definition =
    procedureId === 'agresti-caffo' ? `,\\quad \\tilde{p}_i = \\frac{k_i + 1}{n_i + 2},\\ \\tilde{n}_i = n_i + 2` : ''
  if (!s) return `${symbolic}${definition}`
  const shift = procedureId === 'agresti-caffo' ? 1 : 0
  const m1 = s.n1 + 2 * shift
  const m2 = s.n2 + 2 * shift
  const p1 = (s.successes1 + shift) / m1
  const p2 = (s.successes2 + shift) / m2
  const { lower, upper } = prepared.compute(s)
  const fraction = (k: number, n: number) => `\\tfrac{${k}}{${n}}`
  const estimates =
    procedureId === 'agresti-caffo'
      ? `\\tilde{p}_1 = ${fraction(s.successes1 + 1, m1)},\\ \\tilde{p}_2 = ${fraction(s.successes2 + 1, m2)}`
      : `\\hat{p}_1 = ${fraction(s.successes1, m1)},\\ \\hat{p}_2 = ${fraction(s.successes2, m2)}`
  const numbers =
    `(${texNumber(p1)} - ${texNumber(p2)}) \\pm ${texNumber(critical.z)}\\cdot` +
    `\\sqrt{\\frac{${texNumber(p1)}\\cdot ${texNumber(1 - p1)}}{${m1}} + \\frac{${texNumber(p2)}\\cdot ${texNumber(1 - p2)}}{${m2}}}`
  return `${symbolic} = ${numbers} = ${bounds(lower, upper)},\\quad ${estimates}`
}

/** Fórmula del nivel exacto que acompaña al toggle. */
export function exactLevelTex(family: 'normal' | 'bernoulli'): string {
  return family === 'normal'
    ? 'P\\big(\\mu_1 - \\mu_2 \\in IC\\big) = E\\Big[2\\,\\Phi\\Big(t_{\\hat{\\nu}}\\,\\tfrac{\\widehat{SE}}{SE}\\Big) - 1\\Big]'
    : 'P\\big(p_1 - p_2 \\in IC\\big) = \\sum_{k_1=0}^{n_1}\\sum_{k_2=0}^{n_2} P(k_1)\\,P(k_2)\\, \\mathbb{1}\\{p_1 - p_2 \\in IC(k_1, k_2)\\}'
}

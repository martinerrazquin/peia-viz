/**
 * Fórmulas KaTeX de cada procedimiento: simbólica y con los números de la
 * réplica (x̄ ± t·s/√n = 0,41 ± 2,262·1,93/√10 = [−0,97; 1,79]).
 */
import { texNumber } from '../../core/format/number'
import type { NormalSummary } from '../../core/intervals/normalProcedures'
import type { ProportionSummary } from '../../core/intervals/proportionProcedures'
import type { CriticalValues, PreparedInterval } from '../../core/intervals/types'

/** Probabilidad que deja a izquierda el cuantil superior: 1 − α/2 (0,975 con 95 %). */
function upperProbability(alpha: number): string {
  return texNumber(1 - alpha / 2, { significant: 5 })
}

function lowerProbability(alpha: number): string {
  return texNumber(alpha / 2, { significant: 5 })
}

/** Símbolo del valor crítico con sus índices (z_{0,975}, t_{9; 0,975}). */
export function criticalSymbolTex(critical: CriticalValues, alpha: number): string {
  switch (critical.kind) {
    case 'z':
      return `z_{${upperProbability(alpha)}}`
    case 't':
      return `t_{${critical.df};\\,${upperProbability(alpha)}}`
    case 'chi2':
      return `\\chi^2_{${critical.df};\\,${lowerProbability(alpha)}},\\ \\chi^2_{${critical.df};\\,${upperProbability(alpha)}}`
  }
}

function bounds(lower: number, upper: number): string {
  return `\\left[${texNumber(lower)};\\ ${texNumber(upper)}\\right]`
}

/**
 * Fórmula del intervalo; con `stats` agrega los números de la réplica y el
 * resultado. `sigma` sólo se usa con σ conocida (z).
 */
export function intervalTex(
  procedureId: string,
  prepared: PreparedInterval<unknown>,
  stats: unknown,
  sigma: number,
): string {
  if (procedureId === 'wald' || procedureId === 'wilson') {
    return proportionTex(procedureId, prepared, stats as ProportionSummary | null)
  }
  const { critical, alpha, n } = prepared
  const symbol = criticalSymbolTex(critical, alpha)
  const s = stats as NormalSummary | null
  switch (critical.kind) {
    case 'z': {
      const symbolic = `\\bar{x} \\pm ${symbol}\\,\\frac{\\sigma}{\\sqrt{n}}`
      if (!s) return `${symbolic} = \\text{—}`
      const { lower, upper } = prepared.compute(s)
      return `${symbolic} = ${texNumber(s.mean)} \\pm ${texNumber(critical.z)}\\cdot\\frac{${texNumber(sigma)}}{\\sqrt{${n}}} = ${bounds(lower, upper)}`
    }
    case 't': {
      const symbolic = `\\bar{x} \\pm ${symbol}\\,\\frac{s}{\\sqrt{n}}`
      if (!s) return `${symbolic} = \\text{—}`
      const { lower, upper } = prepared.compute(s)
      return `${symbolic} = ${texNumber(s.mean)} \\pm ${texNumber(critical.t)}\\cdot\\frac{${texNumber(Math.sqrt(s.variance))}}{\\sqrt{${n}}} = ${bounds(lower, upper)}`
    }
    case 'chi2': {
      const df = critical.df
      const symbolic = `\\left[\\frac{(n-1)\\,s^2}{\\chi^2_{${df};\\,${upperProbability(alpha)}}};\\ \\frac{(n-1)\\,s^2}{\\chi^2_{${df};\\,${lowerProbability(alpha)}}}\\right]`
      if (!s) return `${symbolic} = \\text{—}`
      const { lower, upper } = prepared.compute(s)
      const numerator = `${df}\\cdot ${texNumber(s.variance)}`
      return `${symbolic} = \\left[\\frac{${numerator}}{${texNumber(critical.upper)}};\\ \\frac{${numerator}}{${texNumber(critical.lower)}}\\right] = ${bounds(lower, upper)}`
    }
  }
}

/** Wald y Wilson: el valor crítico es z_{1−α/2} y el estadístico, p̂ = k/n. */
function proportionTex(
  procedureId: 'wald' | 'wilson',
  prepared: PreparedInterval<unknown>,
  stats: ProportionSummary | null,
): string {
  const { critical, alpha, n } = prepared
  if (critical.kind !== 'z') throw new Error('Wald y Wilson usan un valor crítico z')
  const zSymbol = criticalSymbolTex(critical, alpha)
  if (procedureId === 'wald') {
    const symbolic = `\\hat{p} \\pm ${zSymbol}\\sqrt{\\frac{\\hat{p}\\,(1-\\hat{p})}{n}}`
    if (!stats) return `${symbolic} = \\text{—}`
    const p = stats.successes / n
    const { lower, upper } = prepared.compute(stats)
    return `${symbolic} = ${texNumber(p)} \\pm ${texNumber(critical.z)}\\cdot\\sqrt{\\frac{${texNumber(p)}\\cdot ${texNumber(1 - p)}}{${n}}} = ${bounds(lower, upper)}`
  }
  const symbolic =
    `\\frac{\\hat{p} + \\frac{z^2}{2n} \\pm z\\sqrt{\\frac{\\hat{p}\\,(1-\\hat{p})}{n} + \\frac{z^2}{4n^2}}}{1 + \\frac{z^2}{n}}`
  const zValue = `z = ${zSymbol} = ${texNumber(critical.z)}`
  if (!stats) return `${symbolic},\\quad ${zValue}`
  const { lower, upper } = prepared.compute(stats)
  return `${symbolic},\\quad ${zValue},\\ \\hat{p} = \\frac{${stats.successes}}{${n}}\\ \\Rightarrow\\ ${bounds(lower, upper)}`
}

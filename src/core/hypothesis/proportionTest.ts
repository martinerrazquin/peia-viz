/**
 * Test z (score) para la proporción p de una Bernoulli:
 * Z = (p̂ − p₀)/√(p₀(1 − p₀)/n), aproximadamente N(0, 1) bajo H₀ (TCL).
 * Usa el error estándar bajo H₀, por eso se corresponde con el intervalo de
 * Wilson (y no con el de Wald). Su nivel es asintótico; la probabilidad
 * exacta de rechazar es la suma binomial sobre los k de la región.
 */
import type { BernoulliParams } from '../distributions/bernoulli'
import { type ProportionSummary, summarizeProportion } from '../intervals/proportionProcedures'
import { binomialPmf } from '../statistics/densities'
import { standardNormalUpperQuantile, standardNormalUpperTail } from '../statistics/normalDistribution'
import { symmetricPValue, symmetricRegion } from './normalTests'
import { inRegion, requireTestPreparation, type TestProcedure } from './types'

/** Probabilidad de que una Binomial(n, p) caiga en los k que cumplen `rejects`. */
export function binomialRejectionProbability(rejects: (k: number) => boolean, n: number, p: number): number {
  let total = 0
  for (let k = 0; k <= n; k++) if (rejects(k)) total += binomialPmf(k, n, p)
  return Math.min(1, total)
}

export const scoreTestProportion: TestProcedure<'bernoulli', ProportionSummary> = {
  id: 'score-test',
  family: 'bernoulli',
  target: 'p',
  label: 'Proporción p (z, score)',
  minN: 1,
  levelKind: 'asymptotic',
  statisticTex: 'Z',
  summarize: summarizeProportion,
  prepare(_params, n, alpha, alternative, nullValue) {
    requireTestPreparation(scoreTestProportion, n, alpha, nullValue)
    if (!(nullValue > 0 && nullValue < 1)) throw new RangeError(`p₀ debe cumplir 0 < p₀ < 1: ${nullValue}`)
    const se = Math.sqrt((nullValue * (1 - nullValue)) / n)
    const region = symmetricRegion(alternative, standardNormalUpperQuantile, alpha)
    const statisticOf = (k: number) => (k / n - nullValue) / se
    const rejectsK = (k: number) => inRegion(region, statisticOf(k))
    return {
      alpha,
      n,
      alternative,
      nullValue,
      nullDistribution: { kind: 'normal' },
      region,
      statistic: (stats) => statisticOf(stats.successes),
      pValue: (stats) => symmetricPValue(alternative, statisticOf(stats.successes), standardNormalUpperTail),
      rejects: (stats) => rejectsK(stats.successes),
      rejectionProbability: (truth) => binomialRejectionProbability(rejectsK, n, (truth as BernoulliParams).p),
    }
  },
}

export const proportionTests = [scoreTestProportion] as const

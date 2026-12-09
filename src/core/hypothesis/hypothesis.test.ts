import { describe, expect, it } from 'vitest'
import { tMeanUnknownSigma, chiSquareVariance, summarizeNormal } from '../intervals/normalProcedures'
import { summarizeProportion, wilsonProportion } from '../intervals/proportionProcedures'
import { createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { findTest, testsFor } from './catalog'
import { chiSquareTestVariance, tTestMean, zTestMean } from './normalTests'
import { scoreTestProportion } from './proportionTest'
import { alignBins } from './statisticBins'
import { ALTERNATIVES, type Alternative } from './types'

const N01 = { mu: 0, sigma: 1 }

describe('catálogo', () => {
  it('Normal: z, t y χ² (exactos); Bernoulli: score (asintótico)', () => {
    expect(testsFor('normal').map((t) => t.id)).toEqual(['z-test', 't-test', 'chi2-test'])
    expect(findTest('bernoulli', 'score-test')).toBe(scoreTestProportion)
    expect(scoreTestProportion.levelKind).toBe('asymptotic')
    expect(tTestMean.levelKind).toBe('exact')
  })
})

describe('estadísticos y p-valores', () => {
  it('t: x̄ = 1, s² = 4, n = 10, μ₀ = 0 → T = √10/2 y p-valor bilateral 0,148', () => {
    const prepared = tTestMean.prepare(N01, 10, 0.05, 'two-sided', 0)
    const stats = { mean: 1, variance: 4 }
    expect(prepared.statistic(stats)).toBeCloseTo(Math.sqrt(10) / 2, 14)
    expect(prepared.pValue(stats)).toBeCloseTo(0.1483, 4)
    expect(prepared.rejects(stats)).toBe(false)
    expect(prepared.region.upper).toBeCloseTo(2.2621571627982, 12)
  })

  it('z: con Z = 1,96 el p-valor bilateral es 0,05; los unilaterales, 0,025 y 0,975', () => {
    const z = 1.959963984540054
    const stats = { mean: z, variance: Number.NaN } // σ = 1, n = 1, μ₀ = 0
    expect(zTestMean.prepare(N01, 1, 0.05, 'two-sided', 0).pValue(stats)).toBeCloseTo(0.05, 12)
    expect(zTestMean.prepare(N01, 1, 0.05, 'greater', 0).pValue(stats)).toBeCloseTo(0.025, 12)
    expect(zTestMean.prepare(N01, 1, 0.05, 'less', 0).pValue(stats)).toBeCloseTo(0.975, 12)
  })

  it('regiones: bilateral en dos colas; unilaterales en una, del lado de H₁', () => {
    const two = zTestMean.prepare(N01, 10, 0.05, 'two-sided', 0).region
    expect(two.lower).toBeCloseTo(-1.96, 2)
    expect(two.upper).toBeCloseTo(1.96, 2)
    expect(zTestMean.prepare(N01, 10, 0.05, 'greater', 0).region).toMatchObject({ lower: null })
    expect(zTestMean.prepare(N01, 10, 0.05, 'less', 0).region).toMatchObject({ upper: null })
    const chi = chiSquareTestVariance.prepare(N01, 10, 0.05, 'two-sided', 4).region
    expect(chi.lower).toBeCloseTo(2.7004, 4)
    expect(chi.upper).toBeCloseTo(19.0228, 4)
  })

  it('rechaza ⟺ p-valor ≤ α (los cuatro tests, las tres alternativas)', () => {
    const rng = createSeededRandom(4)
    for (const alternative of ALTERNATIVES) {
      for (let i = 0; i < 300; i++) {
        const stats = { mean: (rng() - 0.5) * 3, variance: 0.2 + rng() * 6 }
        for (const prepared of [
          zTestMean.prepare({ mu: 0, sigma: 2 }, 10, 0.05, alternative, 0),
          tTestMean.prepare(N01, 10, 0.05, alternative, 0),
          chiSquareTestVariance.prepare(N01, 10, 0.05, alternative, 4),
        ]) {
          if (Math.abs(prepared.pValue(stats) - 0.05) > 1e-9) expect(prepared.rejects(stats)).toBe(prepared.pValue(stats) <= 0.05)
        }
        const k = { successes: Math.floor(rng() * 21), n: 20 }
        const score = scoreTestProportion.prepare({ p: 0.5 }, 20, 0.05, alternative, 0.4)
        if (Math.abs(score.pValue(k) - 0.05) > 1e-9) expect(score.rejects(k)).toBe(score.pValue(k) <= 0.05)
      }
    }
  })
})

describe('probabilidad exacta de rechazar', () => {
  it('bajo H₀ vale α en z, t y χ² (las tres alternativas, n de 2 a 500)', () => {
    for (const alternative of ALTERNATIVES) {
      for (const n of [2, 5, 30, 500]) {
        for (const alpha of [0.1, 0.05, 0.01]) {
          expect(zTestMean.prepare(N01, n, alpha, alternative, 0).rejectionProbability(N01)).toBeCloseTo(alpha, 12)
          expect(Math.abs(tTestMean.prepare(N01, n, alpha, alternative, 0).rejectionProbability(N01) - alpha)).toBeLessThan(2e-5)
          expect(chiSquareTestVariance.prepare(N01, n, alpha, alternative, 1).rejectionProbability(N01)).toBeCloseTo(alpha, 10)
        }
      }
    }
  })

  it('proporción: tamaño real con n = 20, p₀ = 0,5 al 5 % bilateral = 4,14 % (k ≤ 5 o k ≥ 15)', () => {
    const prepared = scoreTestProportion.prepare({ p: 0.5 }, 20, 0.05, 'two-sided', 0.5)
    // P(K ≤ 5) = 21700/2²⁰; el doble.
    expect(prepared.rejectionProbability({ p: 0.5 })).toBeCloseTo((2 * 21700) / 2 ** 20, 14)
  })

  it('con la cola equivocada casi nunca se rechaza (H₁: μ > 0 con μ = −1)', () => {
    const prepared = tTestMean.prepare(N01, 10, 0.05, 'greater', 0)
    expect(prepared.rejectionProbability({ mu: -1, sigma: 2 })).toBeLessThan(0.002)
  })

  it('coincide con la simulación (B = 20.000, dentro de 4,5 errores estándar)', () => {
    const B = 20_000
    let seed = 60
    const cases: [typeof tTestMean, { mu: number; sigma: number }, number, Alternative, number][] = [
      [tTestMean, { mu: 1, sigma: 2 }, 10, 'two-sided', 0],
      [tTestMean, { mu: 0.5, sigma: 1 }, 2, 'greater', 0],
      [tTestMean, { mu: 1, sigma: 2 }, 30, 'less', 1.6],
      [zTestMean, { mu: 1, sigma: 2 }, 10, 'two-sided', 0],
      [chiSquareTestVariance, { mu: 0, sigma: 2 }, 10, 'greater', 2],
      [chiSquareTestVariance, { mu: 0, sigma: 1 }, 5, 'two-sided', 3],
    ]
    for (const [test, truth, n, alternative, nullValue] of cases) {
      const rng = createSeededRandom(seed++)
      const prepared = test.prepare(truth, n, 0.05, alternative, nullValue)
      let rejected = 0
      for (let b = 0; b < B; b++) {
        if (prepared.rejects(summarizeNormal(sampleIID({ family: 'normal', params: truth }, n, rng)))) rejected += 1
      }
      const exact = prepared.rejectionProbability(truth)
      expect(Math.abs(rejected / B - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / B) + 1e-4)
    }
    const rng = createSeededRandom(99)
    const score = scoreTestProportion.prepare({ p: 0.3 }, 30, 0.05, 'two-sided', 0.5)
    let rejected = 0
    for (let b = 0; b < B; b++) {
      if (score.rejects(summarizeProportion(sampleIID({ family: 'bernoulli', params: { p: 0.3 } }, 30, rng)))) rejected += 1
    }
    const exact = score.rejectionProbability({ p: 0.3 })
    expect(Math.abs(rejected / B - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / B))
  })

  it('el p-valor es uniforme bajo H₀ (t, n = 5)', () => {
    const rng = createSeededRandom(8)
    const prepared = tTestMean.prepare(N01, 5, 0.05, 'two-sided', 0)
    const B = 10_000
    const pvalues = Array.from({ length: B }, () => prepared.pValue(summarizeNormal(sampleIID({ family: 'normal', params: N01 }, 5, rng))))
    for (const q of [0.05, 0.25, 0.5, 0.9]) {
      const share = pvalues.filter((p) => p <= q).length / B
      expect(Math.abs(share - q)).toBeLessThan(4.5 * Math.sqrt((q * (1 - q)) / B))
    }
  })
})

describe('dualidad con los intervalos de VIS-02', () => {
  it('t y χ² bilaterales rechazan ⟺ θ₀ queda fuera del IC; el score ⟺ p₀ fuera de Wilson', () => {
    const rng = createSeededRandom(12)
    const n = 8
    const tInterval = tMeanUnknownSigma.prepare(N01, n, 0.05)
    const chiInterval = chiSquareVariance.prepare(N01, n, 0.05)
    for (let i = 0; i < 400; i++) {
      const stats = summarizeNormal(sampleIID({ family: 'normal', params: N01 }, n, rng))
      const mu0 = (rng() - 0.5) * 3
      const s20 = 0.2 + rng() * 3
      const t = tInterval.compute(stats)
      expect(tTestMean.prepare(N01, n, 0.05, 'two-sided', mu0).rejects(stats)).toBe(mu0 < t.lower || mu0 > t.upper)
      const c = chiInterval.compute(stats)
      expect(chiSquareTestVariance.prepare(N01, n, 0.05, 'two-sided', s20).rejects(stats)).toBe(s20 < c.lower || s20 > c.upper)
    }
    const wilson = wilsonProportion.prepare({ p: 0.5 }, 20, 0.05)
    for (let k = 0; k <= 20; k++) {
      for (const p0 of [0.05, 0.13, 0.3, 0.5, 0.71, 0.92]) {
        const w = wilson.compute({ successes: k, n: 20 })
        const outside = p0 < w.lower || p0 > w.upper
        expect(scoreTestProportion.prepare({ p: 0.5 }, 20, 0.05, 'two-sided', p0).rejects({ successes: k, n: 20 })).toBe(outside)
      }
    }
  })
})

describe('bins del estadístico', () => {
  it('se alinean con los dos valores críticos (bilateral) o con el único (unilateral)', () => {
    const two = alignBins({ origin: -4, width: 0.3 }, { lower: -2.262, upper: 2.262 })
    expect(two.origin).toBe(-2.262)
    const count = (2 * 2.262) / two.width
    expect(Math.abs(count - Math.round(count))).toBeLessThan(1e-9)
    expect(Math.abs(two.width - 0.3)).toBeLessThan(0.02)
    expect(alignBins({ origin: -4, width: 0.3 }, { lower: null, upper: 1.833 })).toEqual({ origin: 1.833, width: 0.3 })
  })
})

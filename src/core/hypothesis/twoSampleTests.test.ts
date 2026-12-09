import { describe, expect, it } from 'vitest'
import { summarizeTwoNormal, welchCoverage, welchDifference } from '../intervals/twoSampleProcedures'
import { createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { studentTUpperQuantileFunction } from '../statistics/studentT'
import { pooledProportionTest, pooledZ, welchRejectionProbability, welchTest } from './twoSampleTests'
import { ALTERNATIVES } from './types'

const normal = (mu: number, sigma: number) => ({ mu, sigma })

/** Proporción de rechazos simulada y su error estándar. */
function simulate(B: number, seed: number, draw: (rng: () => number) => boolean) {
  const rng = createSeededRandom(seed)
  let rejected = 0
  for (let b = 0; b < B; b++) if (draw(rng)) rejected += 1
  return rejected / B
}

function expectWithin(rate: number, p: number, B: number) {
  expect(Math.abs(rate - p)).toBeLessThan(4.5 * Math.sqrt((p * (1 - p)) / B) + 1e-9)
}

describe('Welch: referencias', () => {
  it('datos sleep de R: t = −1,8608, gl = 17,776, p = 0,07939', () => {
    const g1 = [0.7, -1.6, -0.2, -1.2, -0.1, 3.4, 3.7, 0.8, 0.0, 2.0]
    const g2 = [1.9, 0.8, 1.1, 0.1, -0.1, 4.4, 5.5, 1.6, 4.6, 3.4]
    const stats = summarizeTwoNormal(g1, g2)
    const prepared = welchTest.prepare(normal(0, 1), normal(0, 1), 10, 10, 0.05, 'two-sided', 0)
    expect(prepared.statistic(stats)).toBeCloseTo(-1.8608, 4)
    expect(prepared.pValue(stats)).toBeCloseTo(0.07939, 5)
    expect(prepared.rejects(stats)).toBe(false)
    expect(welchTest.prepare(normal(0, 1), normal(0, 1), 10, 10, 0.1, 'two-sided', 0).rejects(stats)).toBe(true)
  })

  it('bilateral: rechaza exactamente cuando Δ₀ queda fuera del IC de Welch (dualidad con VIS-03)', () => {
    const rng = createSeededRandom(5)
    const interval = welchDifference.prepare(normal(1, 2), normal(0, 1), 6, 9, 0.05)
    for (let b = 0; b < 300; b++) {
      const stats = summarizeTwoNormal(
        sampleIID({ family: 'normal', params: normal(1, 2) }, 6, rng),
        sampleIID({ family: 'normal', params: normal(0, 1) }, 9, rng),
      )
      const { lower, upper } = interval.compute(stats)
      for (const delta0 of [-1, 0, 0.5, 1, 2.5]) {
        const test = welchTest.prepare(normal(1, 2), normal(0, 1), 6, 9, 0.05, 'two-sided', delta0)
        expect(test.rejects(stats)).toBe(delta0 < lower || delta0 > upper)
      }
    }
  })

  it('con Δ = Δ₀ la probabilidad de rechazar es 1 − cobertura de Welch; cerca de α con σ y n iguales', () => {
    const p = welchRejectionProbability(2, 5, 1, 20, 0, 0.05, 'two-sided')
    expect(p).toBeCloseTo(1 - welchCoverage(2, 5, 1, 20, studentTUpperQuantileFunction(0.025)), 12)
    expect(Math.abs(welchRejectionProbability(1, 10, 1, 10, 0, 0.05, 'two-sided') - 0.05)).toBeLessThan(0.002)
  })
})

describe('Welch: probabilidad exacta contra Monte Carlo (B = 40.000)', () => {
  const B = 40_000
  const cases = [
    { label: 'tamaño, σ₁ = 2, n₁ = 5, σ₂ = 1, n₂ = 20', mu1: 0, alt: 'two-sided' as const },
    { label: 'potencia, Δ = 1', mu1: 1, alt: 'two-sided' as const },
    { label: 'unilateral >, Δ = 1', mu1: 1, alt: 'greater' as const },
    { label: 'unilateral <, Δ = 1 (dentro de H₀)', mu1: 1, alt: 'less' as const },
  ]
  for (const [i, c] of cases.entries()) {
    it(c.label, () => {
      const prepared = welchTest.prepare(normal(c.mu1, 2), normal(0, 1), 5, 20, 0.05, c.alt, 0)
      const exact = prepared.rejectionProbability(normal(c.mu1, 2), normal(0, 1))
      const rate = simulate(B, 100 + i, (rng) =>
        prepared.rejects(
          summarizeTwoNormal(
            sampleIID({ family: 'normal', params: normal(c.mu1, 2) }, 5, rng),
            sampleIID({ family: 'normal', params: normal(0, 1) }, 20, rng),
          ),
        ),
      )
      expectWithin(rate, exact, B)
    })
  }
})

describe('z combinado', () => {
  it('prop.test(c(3, 5), c(10, 10), correct = FALSE): X² = 0,8333, p = 0,3613', () => {
    const prepared = pooledProportionTest.prepare({ p: 0.3 }, { p: 0.5 }, 10, 10, 0.05, 'two-sided', 0)
    const stats = { successes1: 3, n1: 10, successes2: 5, n2: 10 }
    expect(prepared.statistic(stats) ** 2).toBeCloseTo(0.83333, 5)
    expect(prepared.pValue(stats)).toBeCloseTo(0.3613, 4)
  })

  it('p̄ ∈ {0, 1}: Z = 0 y no se rechaza', () => {
    expect(pooledZ(0, 10, 0, 15)).toBe(0)
    expect(pooledZ(10, 10, 15, 15)).toBe(0)
  })

  it('sólo admite H₀: p₁ = p₂', () => {
    expect(() => pooledProportionTest.prepare({ p: 0.3 }, { p: 0.5 }, 10, 10, 0.05, 'two-sided', 0.1)).toThrow()
  })

  it('probabilidad exacta (suma doble) contra Monte Carlo, tamaño y potencia, las tres alternativas', () => {
    const B = 40_000
    let seed = 200
    for (const [p1, p2] of [
      [0.3, 0.3],
      [0.3, 0.6],
    ] as const) {
      for (const alt of ALTERNATIVES) {
        const prepared = pooledProportionTest.prepare({ p: p1 }, { p: p2 }, 10, 15, 0.05, alt, 0)
        const exact = prepared.rejectionProbability({ p: p1 }, { p: p2 })
        const rate = simulate(B, seed++, (rng) =>
          prepared.rejects(
            pooledProportionTest.summarize(
              sampleIID({ family: 'bernoulli', params: { p: p1 } }, 10, rng),
              sampleIID({ family: 'bernoulli', params: { p: p2 } }, 15, rng),
            ),
          ),
        )
        expectWithin(rate, exact, B)
      }
    }
  })
})

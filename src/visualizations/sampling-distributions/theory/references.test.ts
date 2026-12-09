import { describe, expect, it } from 'vitest'
import type { PopulationModel } from '../../../core/distributions/registry'
import { findEstimator } from '../../../core/estimators/catalog'
import { createSeededRandom } from '../../../core/random/seeded'
import { sampleIID } from '../../../core/sampling/sample'
import { sampleMean, sampleVariance, simpson, simpsonPiecewise } from '../../../test-utils/numeric'
import { approximateReference, type DensityReference, exactReference, type MassReference } from './references'

const N01 = (mu: number, sigma: number): PopulationModel => ({ family: 'normal', params: { mu, sigma } })
const BERN = (p: number): PopulationModel => ({ family: 'bernoulli', params: { p } })
const UNIF = (theta: number): PopulationModel => ({ family: 'uniform', params: { theta } })

function asDensity(ref: ReturnType<typeof exactReference>): DensityReference {
  if (!ref || ref.measure !== 'pdf') throw new Error('se esperaba una densidad')
  return ref
}
function asMass(ref: ReturnType<typeof exactReference>): MassReference {
  if (!ref || ref.measure !== 'pmf') throw new Error('se esperaban masas')
  return ref
}

describe('referencias exactas (§5, §9.1)', () => {
  it('Normal/media μ=0, σ=2, n=10: N(0; 0,4)', () => {
    const ref = asDensity(exactReference(N01(0, 2), findEstimator('normal', 'mean'), 10))
    expect(ref.exactness).toBe('exact')
    expect(ref.density(0)).toBeCloseTo(1 / Math.sqrt(0.8 * Math.PI), 14)
    const m1 = simpson((x) => x * ref.density(x), -10, 10)
    const m2 = simpson((x) => x * x * ref.density(x), -10, 10)
    expect(m1).toBeCloseTo(0, 10)
    expect(m2).toBeCloseTo(0.4, 9)
  })

  it('Normal σ=2, n=5: S² ~ χ²₄ (media 4) y σ̂² ~ 0,8·χ²₄ (media 3,2)', () => {
    const s2 = asDensity(exactReference(N01(0, 2), findEstimator('normal', 'variance-corrected'), 5))
    const mle = asDensity(exactReference(N01(0, 2), findEstimator('normal', 'variance-mle'), 5))
    expect(simpson((y) => y * s2.density(y), 0, 80)).toBeCloseTo(4, 7)
    expect(simpson((y) => y * mle.density(y), 0, 80)).toBeCloseTo(3.2, 7)
    expect(simpson(s2.density, 0, 80)).toBeCloseTo(1, 8)
    expect(s2.relevantRange[1]).toBeGreaterThan(4)
  })

  it('n = 2 (ν = 1): densidad no acotada en 0 señalada', () => {
    const ref = asDensity(exactReference(N01(0, 2), findEstimator('normal', 'variance-corrected'), 2))
    expect(ref.unboundedAt).toBe(0)
    expect(Number.isFinite(ref.density(1e-6))).toBe(true)
    const n3 = asDensity(exactReference(N01(0, 2), findEstimator('normal', 'variance-corrected'), 3))
    expect(n3.unboundedAt).toBeUndefined()
  })

  it('n por debajo del mínimo: sin referencia', () => {
    expect(exactReference(N01(0, 2), findEstimator('normal', 'variance-mle'), 1)).toBeNull()
  })

  it('mediana y dos veces la media: no implementadas en V1', () => {
    expect(exactReference(N01(0, 2), findEstimator('normal', 'median'), 10)).toBeNull()
    expect(exactReference(UNIF(1), findEstimator('uniform', 'twice-mean'), 10)).toBeNull()
  })

  it('Bernoulli p=0,3, n=10: masas en k/n que suman 1', () => {
    const ref = asMass(exactReference(BERN(0.3), findEstimator('bernoulli', 'mean'), 10))
    expect(ref.masses).toHaveLength(11)
    expect(ref.masses[0]?.probability).toBeCloseTo(0.7 ** 10, 14)
    expect(ref.masses[3]).toMatchObject({ key: 3, x: 0.3 })
    expect(ref.masses[3]?.probability).toBeCloseTo(0.266827932, 9)
    const total = ref.masses.reduce((s, m) => s + m.probability, 0)
    expect(Math.abs(total - 1)).toBeLessThan(1e-10)
  })

  it('Bernoulli p=0 y p=1: una única posición con probabilidad 1', () => {
    const r0 = asMass(exactReference(BERN(0), findEstimator('bernoulli', 'mean'), 25))
    const r1 = asMass(exactReference(BERN(1), findEstimator('bernoulli', 'mean'), 25))
    expect(r0.masses).toEqual([{ key: 0, x: 0, probability: 1 }])
    expect(r1.masses).toEqual([{ key: 25, x: 1, probability: 1 }])
  })

  it('Uniforme θ=1, n=5: máximo y máximo corregido', () => {
    const max = asDensity(exactReference(UNIF(1), findEstimator('uniform', 'max'), 5))
    expect(max.density(0.5)).toBeCloseTo(5 / 16, 14)
    expect(max.support).toEqual([0, 1])
    const corr = asDensity(exactReference(UNIF(1), findEstimator('uniform', 'max-corrected'), 5))
    expect(corr.support[1]).toBeCloseTo(1.2, 14)
    expect(simpson((t) => t * corr.density(t), 0, 1.2)).toBeCloseTo(1, 9) // insesgado
  })
})

describe('aproximación normal (TCL) de p̂', () => {
  it('sólo para la proporción con p ∈ (0, 1)', () => {
    const est = findEstimator('bernoulli', 'mean')
    const ref = approximateReference(BERN(0.3), est, 10)
    expect(ref?.exactness).toBe('approximate')
    expect(ref?.density(0.3)).toBeCloseTo(1 / Math.sqrt(2 * Math.PI * 0.021), 12)
    expect(approximateReference(BERN(0), est, 10)).toBeNull()
    expect(approximateReference(BERN(1), est, 10)).toBeNull()
    expect(approximateReference(N01(0, 1), findEstimator('normal', 'mean'), 10)).toBeNull()
  })
})

describe('Monte Carlo con B = 10 000 (fuente determinista sólo para tests)', () => {
  const B = 10000
  function replicate(model: PopulationModel, family: 'normal' | 'bernoulli' | 'uniform', id: string, n: number) {
    const est = findEstimator(family, id)
    const rng = createSeededRandom(2024)
    const out: number[] = []
    for (let b = 0; b < B; b++) out.push(est.estimate(sampleIID(model, n, rng)))
    return out
  }

  it('Normal/media: centro y dispersión de N(0; 0,4)', () => {
    const est = replicate(N01(0, 2), 'normal', 'mean', 10)
    expect(Math.abs(sampleMean(est))).toBeLessThan(4 * Math.sqrt(0.4 / B))
    expect(Math.abs(sampleVariance(est) / 0.4 - 1)).toBeLessThan(4 * Math.sqrt(2 / B))
  })

  it('Normal/varianzas: S² insesgada, σ̂² sesgada hacia abajo', () => {
    const s2 = replicate(N01(0, 2), 'normal', 'variance-corrected', 5)
    const mle = replicate(N01(0, 2), 'normal', 'variance-mle', 5)
    // Var(S²) = 2σ⁴/(n−1) = 8  →  EE de la media ≈ 0,028
    expect(Math.abs(sampleMean(s2) - 4)).toBeLessThan(4 * Math.sqrt(8 / B))
    expect(Math.abs(sampleMean(mle) - 3.2)).toBeLessThan(4 * Math.sqrt(0.64 * 8 / B))
    expect(s2.every((v) => v >= 0)).toBe(true)
  })

  it('Bernoulli/proporción: centro p y valores en la retícula k/n', () => {
    const est = replicate(BERN(0.3), 'bernoulli', 'mean', 10)
    expect(Math.abs(sampleMean(est) - 0.3)).toBeLessThan(4 * Math.sqrt(0.021 / B))
    expect(est.every((v) => Number.isInteger(Math.round(v * 10)) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-12)).toBe(true)
  })

  it('Uniforme θ=1, n=5: máximo (sesgado), corregido (insesgado), soportes', () => {
    const max = replicate(UNIF(1), 'uniform', 'max', 5)
    const corr = replicate(UNIF(1), 'uniform', 'max-corrected', 5)
    // E[M] = n/(n+1) θ = 5/6; Var(M) = nθ²/((n+1)²(n+2)) ≈ 0,0198
    expect(Math.abs(sampleMean(max) - 5 / 6)).toBeLessThan(4 * Math.sqrt(0.0198 / B))
    expect(Math.abs(sampleMean(corr) - 1)).toBeLessThan(4 * Math.sqrt(0.0286 / B))
    expect(max.every((v) => v >= 0 && v <= 1)).toBe(true)
    expect(corr.every((v) => v >= 0 && v <= 1.2)).toBe(true)
    expect(corr.some((v) => v > 1)).toBe(true) // el corregido puede superar θ
    // F_M(0,5) = 1/32
    const below = max.filter((v) => v <= 0.5).length / B
    expect(Math.abs(below - 1 / 32)).toBeLessThan(4 * Math.sqrt((1 / 32) * (31 / 32) / B))
  })
})

describe('Exponencial / inversa de la media: λ̂ = n/ΣXᵢ', () => {
  const EXP = (lambda: number): PopulationModel => ({ family: 'exponential', params: { lambda } })
  const est = findEstimator('exponential', 'reciprocal-mean')

  it('n = 1: f(y) = (λ/y²)·e^(−λ/y)', () => {
    const ref = asDensity(exactReference(EXP(2), est, 1))
    for (const y of [0.5, 2, 7]) expect(ref.density(y)).toBeCloseTo((2 / y ** 2) * Math.exp(-2 / y), 13)
    expect(ref.density(0)).toBe(0)
    expect(ref.support).toEqual([0, Infinity])
  })

  it('integra 1 y E[λ̂] = nλ/(n − 1) (sesgada) para n ≥ 2', async () => {
    for (const [n, lambda] of [
      [5, 1],
      [10, 0.1],
      [500, 5],
    ] as const) {
      const { inverseGammaQuantile } = await import('../../../core/statistics/densities')
      const ref = asDensity(exactReference(EXP(lambda), est, n))
      // Cola derecha pesada: integrar por tramos hasta el cuantil 1 − 10⁻¹³.
      const cuts = [1e-12, ...[0.5, 0.99, 0.9999, 0.999999, 1 - 1e-13].map((q) => inverseGammaQuantile(q, n, n * lambda))]
      expect(simpsonPiecewise(ref.density, cuts)).toBeCloseTo(1, 7)
      expect(simpsonPiecewise((y) => y * ref.density(y), cuts)).toBeCloseTo((n * lambda) / (n - 1), 5)
    }
  })

  it('CDF y cuantil coherentes con la densidad', async () => {
    const { inverseGammaCdf, inverseGammaQuantile } = await import('../../../core/statistics/densities')
    const ref = asDensity(exactReference(EXP(1), est, 5))
    expect(inverseGammaCdf(1.3, 5, 5)).toBeCloseTo(simpson(ref.density, 1e-12, 1.3), 9)
    const q = inverseGammaQuantile(0.99, 5, 5)
    expect(inverseGammaCdf(q, 5, 5)).toBeCloseTo(0.99, 10)
    expect(ref.relevantRange[1]).toBeCloseTo(inverseGammaQuantile(0.95, 5, 5), 12)
    // n = 1: cuantil cerrado λ/(−ln p)
    expect(inverseGammaQuantile(0.99, 1, 1)).toBeCloseTo(1 / -Math.log(0.99), 8)
  })

  it('Monte Carlo B = 10 000, n = 5, λ = 1: media nλ/(n−1) = 1,25 y P(λ̂ ≤ λ)', async () => {
    const { inverseGammaCdf } = await import('../../../core/statistics/densities')
    const rng = createSeededRandom(77)
    const B = 10000
    const values: number[] = []
    for (let b = 0; b < B; b++) values.push(est.estimate(sampleIID(EXP(1), 5, rng)))
    // Var(λ̂) = n²λ²/((n−1)²(n−2)) = 25/48
    expect(Math.abs(sampleMean(values) - 1.25)).toBeLessThan(4 * Math.sqrt(25 / 48 / B))
    const p = inverseGammaCdf(1, 5, 5)
    const below = values.filter((v) => v <= 1).length / B
    expect(Math.abs(below - p)).toBeLessThan(4 * Math.sqrt((p * (1 - p)) / B))
    expect(values.every((v) => v > 0)).toBe(true)
  })
})

describe('Exponencial / inversa de la media corregida: λ̃ = (n−1)/ΣXᵢ', () => {
  const EXP = (lambda: number): PopulationModel => ({ family: 'exponential', params: { lambda } })
  const est = findEstimator('exponential', 'reciprocal-mean-corrected')

  it('sin referencia con n < 2; insesgada para n ≥ 3 (E[λ̃] = λ)', async () => {
    const { inverseGammaQuantile } = await import('../../../core/statistics/densities')
    expect(exactReference(EXP(1), est, 1)).toBeNull()
    for (const [n, lambda] of [
      [3, 1],
      [20, 2.5],
    ] as const) {
      const ref = asDensity(exactReference(EXP(lambda), est, n))
      // Cola derecha pesada: integrar por tramos hasta el cuantil 1 − 10⁻¹³.
      const cuts = [1e-12, ...[0.5, 0.99, 0.9999, 0.999999, 1 - 1e-13].map((q) => inverseGammaQuantile(q, n, (n - 1) * lambda))]
      expect(simpsonPiecewise(ref.density, cuts)).toBeCloseTo(1, 7)
      expect(simpsonPiecewise((y) => y * ref.density(y), cuts)).toBeCloseTo(lambda, 4)
    }
  })

  it('Monte Carlo B = 10 000, n = 5, λ = 1: media λ', () => {
    const rng = createSeededRandom(91)
    const B = 10000
    const values: number[] = []
    for (let b = 0; b < B; b++) values.push(est.estimate(sampleIID(EXP(1), 5, rng)))
    // Var(λ̃) = λ²/(n−2) = 1/3
    expect(Math.abs(sampleMean(values) - 1)).toBeLessThan(4 * Math.sqrt(1 / 3 / B))
  })
})

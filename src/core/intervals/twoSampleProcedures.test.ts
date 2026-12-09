import { describe, expect, it } from 'vitest'
import { createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { binomialPmf } from '../statistics/densities'
import { standardNormalCdf } from '../statistics/normalDistribution'
import { gaussLegendre01 } from '../statistics/quadrature'
import { studentTUpperQuantile, studentTUpperQuantileFunction } from '../statistics/studentT'
import { contains } from './coverage'
import {
  agrestiCaffoDifference,
  agrestiCaffoInterval,
  chiSquarePairExpectation,
  findTwoSampleProcedure,
  satterthwaiteDegrees,
  summarizeTwoNormal,
  summarizeTwoProportion,
  twoSampleProceduresFor,
  waldDifferenceInterval,
  waldProportionDifference,
  welchCoverage,
  welchDifference,
} from './twoSampleProcedures'

const Z95 = 1.959963984540054

describe('t con ν real: función interpolada', () => {
  it('coincide con el cálculo exacto (error relativo < 1e-10) para los cuatro niveles', () => {
    for (const q of [0.05, 0.025, 0.0125, 0.005]) {
      const tFor = studentTUpperQuantileFunction(q)
      for (const nu of [1, 1.37, 2, 3.5, 7.21, 13.47, 29.9, 98.6, 431.2, 998, 5000]) {
        expect(Math.abs(tFor(nu) / studentTUpperQuantile(q, nu) - 1)).toBeLessThan(1e-10)
      }
    }
  })

  it('con ν < 1 usa el cálculo exacto', () => {
    expect(studentTUpperQuantileFunction(0.025)(0.5)).toBe(studentTUpperQuantile(0.025, 0.5))
  })
})

describe('cuadratura de Gauss–Legendre en [0, 1]', () => {
  it('m = 2: nodos (1 ∓ 1/√3)/2 y pesos 1/2', () => {
    const { nodes, weights } = gaussLegendre01(2)
    expect(nodes[0]).toBeCloseTo((1 - 1 / Math.sqrt(3)) / 2, 15)
    expect(nodes[1]).toBeCloseTo((1 + 1 / Math.sqrt(3)) / 2, 15)
    for (const w of weights) expect(w).toBeCloseTo(0.5, 15)
  })

  it('integra exactamente polinomios de grado 2m − 1', () => {
    const { nodes, weights } = gaussLegendre01(10)
    for (const degree of [0, 5, 19]) {
      let sum = 0
      for (let i = 0; i < 10; i++) sum += (weights[i] as number) * (nodes[i] as number) ** degree
      expect(sum).toBeCloseTo(1 / (degree + 1), 14)
    }
  })
})

describe('Welch', () => {
  it('ν̂ de Satterthwaite: valor a mano y cotas min(n) − 1 ≤ ν̂ ≤ n₁ + n₂ − 2', () => {
    // a = 4/10 = 0,4; c = 1/15; ν̂ = (0,4 + 1/15)² / (0,4²/9 + (1/15)²/14)
    const a = 0.4
    const c = 1 / 15
    expect(satterthwaiteDegrees(4, 10, 1, 15)).toBeCloseTo((a + c) ** 2 / ((a * a) / 9 + (c * c) / 14), 13)
    const rng = createSeededRandom(3)
    for (let i = 0; i < 200; i++) {
      const n1 = 2 + Math.floor(rng() * 30)
      const n2 = 2 + Math.floor(rng() * 30)
      const nu = satterthwaiteDegrees(rng() * 10, n1, rng() * 10, n2)
      expect(nu).toBeGreaterThanOrEqual(Math.min(n1, n2) - 1 - 1e-12)
      expect(nu).toBeLessThanOrEqual(n1 + n2 - 2 + 1e-12)
    }
    // El máximo se alcanza con a/c = (n₁ − 1)/(n₂ − 1).
    expect(satterthwaiteDegrees(9 * 10, 10, 14 * 15, 15)).toBeCloseTo(23, 12)
  })

  it('intervalo: (x̄₁ − x̄₂) ± t_{ν̂}·√(s₁²/n₁ + s₂²/n₂)', () => {
    const prepared = welchDifference.prepare({ mu: 1, sigma: 2 }, { mu: 0, sigma: 1 }, 10, 15, 0.05)
    const stats = { mean1: 1.3, variance1: 4, mean2: 0.2, variance2: 1 }
    const nu = satterthwaiteDegrees(4, 10, 1, 15)
    const margin = studentTUpperQuantile(0.025, nu) * Math.sqrt(0.4 + 1 / 15)
    const { lower, upper } = prepared.compute(stats)
    expect(lower).toBeCloseTo(1.1 - margin, 10)
    expect(upper).toBeCloseTo(1.1 + margin, 10)
    expect(welchDifference.estimate(stats)).toBeCloseTo(1.1, 15)
    expect(welchDifference.trueDifference({ mu: 1, sigma: 2 }, { mu: 0, sigma: 1 })).toBe(1)
  })

  it('resumen: medias y varianzas con divisor n − 1', () => {
    expect(summarizeTwoNormal([1, 2, 3], [0, 4])).toEqual({ mean1: 2, variance1: 1, mean2: 2, variance2: 8 })
  })

  it('cuadratura validada con el t agrupado: con σ₁ = σ₂ su cobertura es exactamente 1 − α', () => {
    for (const [n1, n2] of [
      [2, 2],
      [3, 40],
      [10, 10],
      [5, 20],
      [200, 500],
    ] as const) {
      const k1 = n1 - 1
      const k2 = n2 - 1
      const df = k1 + k2
      const t = studentTUpperQuantile(0.025, df)
      // ŜE/SE agrupado = √((W₁ + W₂)/df) cuando σ₁ = σ₂.
      const coverage = chiSquarePairExpectation(k1, k2, (w1, w2) => 2 * standardNormalCdf(t * Math.sqrt((w1 + w2) / df)) - 1)
      expect(Math.abs(coverage - 0.95)).toBeLessThan(2e-5)
    }
  })

  it('nivel exacto estable al duplicar los nodos', () => {
    const tFor = studentTUpperQuantileFunction(0.025)
    for (const [s1, n1, s2, n2] of [
      [4, 5, 1, 20],
      [1, 2, 1, 2],
      [2, 10, 1, 10],
    ] as const) {
      expect(Math.abs(welchCoverage(s1, n1, s2, n2, tFor, 48) - welchCoverage(s1, n1, s2, n2, tFor, 96))).toBeLessThan(5e-5)
    }
  })

  it('nivel exacto coincide con la simulación (B = 40.000, dentro de 4,5 errores estándar)', () => {
    const B = 40_000
    let seed = 11
    for (const [s1, n1, s2, n2] of [
      [4, 5, 1, 20],
      [1, 2, 3, 2],
      [2, 10, 1, 10],
    ] as const) {
      const rng = createSeededRandom(seed++)
      const p1 = { mu: 1, sigma: s1 }
      const p2 = { mu: 0, sigma: s2 }
      const prepared = welchDifference.prepare(p1, p2, n1, n2, 0.05)
      let covered = 0
      for (let b = 0; b < B; b++) {
        const stats = summarizeTwoNormal(
          sampleIID({ family: 'normal', params: p1 }, n1, rng),
          sampleIID({ family: 'normal', params: p2 }, n2, rng),
        )
        if (contains(prepared.compute(stats), 1)) covered += 1
      }
      const exact = prepared.exactLevel?.() as number
      expect(Math.abs(covered / B - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / B))
    }
  })
})

describe('diferencia de proporciones', () => {
  it('catálogo: Wald y Agresti–Caffo, asintóticos; Welch, aproximado', () => {
    expect(twoSampleProceduresFor('bernoulli').map((p) => p.id)).toEqual(['wald-difference', 'agresti-caffo'])
    expect(findTwoSampleProcedure('normal', 'welch')).toBe(welchDifference)
    expect(welchDifference.levelKind).toBe('approximate')
    expect(waldProportionDifference.levelKind).toBe('asymptotic')
    expect(agrestiCaffoDifference.levelKind).toBe('asymptotic')
  })

  it('Wald: (0,3 − 0,5) ± z·√(0,3·0,7/10 + 0,5·0,5/20)', () => {
    const { lower, upper } = waldDifferenceInterval(3, 10, 10, 20, Z95)
    const margin = Z95 * Math.sqrt(0.021 + 0.0125)
    expect(lower).toBeCloseTo(-0.2 - margin, 14)
    expect(upper).toBeCloseTo(-0.2 + margin, 14)
  })

  it('Agresti–Caffo: Wald con p̃ = (k + 1)/(n + 2) y ñ = n + 2; no colapsa con k = 0', () => {
    expect(agrestiCaffoInterval(3, 10, 10, 20, Z95)).toEqual(waldDifferenceInterval(4, 12, 11, 22, Z95))
    const degenerate = waldDifferenceInterval(0, 10, 0, 10, Z95)
    expect(degenerate.upper - degenerate.lower).toBe(0)
    const ac = agrestiCaffoInterval(0, 10, 0, 10, Z95)
    expect(ac.upper - ac.lower).toBeGreaterThan(0.3)
  })

  it('preparado: la tabla coincide con la regla; estimación p̂₁ − p̂₂', () => {
    const prepared = agrestiCaffoDifference.prepare({ p: 0.3 }, { p: 0.5 }, 10, 20, 0.05)
    const stats = summarizeTwoProportion([1, 1, 1, 0, 0, 0, 0, 0, 0, 0], Array.from({ length: 20 }, (_, i) => (i < 10 ? 1 : 0)))
    expect(stats).toEqual({ successes1: 3, n1: 10, successes2: 10, n2: 20 })
    const { critical } = prepared
    if (critical.kind !== 'z') throw new Error('se esperaba z')
    expect(prepared.compute(stats)).toEqual(agrestiCaffoInterval(3, 10, 10, 20, critical.z))
    expect(agrestiCaffoDifference.estimate(stats)).toBeCloseTo(-0.2, 15)
  })

  it('nivel exacto: suma doble con las binomiales (contra el cálculo directo)', () => {
    const [p1, n1, p2, n2] = [0.1, 10, 0.2, 10]
    for (const [procedure, rule] of [
      [waldProportionDifference, waldDifferenceInterval],
      [agrestiCaffoDifference, agrestiCaffoInterval],
    ] as const) {
      let manual = 0
      for (let k1 = 0; k1 <= n1; k1++) {
        for (let k2 = 0; k2 <= n2; k2++) {
          const { lower, upper } = rule(k1, n1, k2, n2, Z95)
          if (lower <= p1 - p2 && p1 - p2 <= upper) manual += binomialPmf(k1, n1, p1) * binomialPmf(k2, n2, p2)
        }
      }
      expect(procedure.prepare({ p: p1 }, { p: p2 }, n1, n2, 0.05).exactLevel?.()).toBeCloseTo(manual, 12)
    }
    // Valores del contraste que motivó sumar Agresti–Caffo.
    expect(waldProportionDifference.prepare({ p: 0.1 }, { p: 0.2 }, 10, 10, 0.05).exactLevel?.()).toBeCloseTo(0.875, 3)
    expect(agrestiCaffoDifference.prepare({ p: 0.1 }, { p: 0.2 }, 10, 10, 0.05).exactLevel?.()).toBeCloseTo(0.986, 3)
  })

  it('nivel exacto coincide con la simulación (B = 20.000)', () => {
    const B = 20_000
    let seed = 30
    for (const [procedure, p1, n1, p2, n2] of [
      [waldProportionDifference, 0.1, 10, 0.2, 10],
      [agrestiCaffoDifference, 0.3, 30, 0.5, 15],
    ] as const) {
      const rng = createSeededRandom(seed++)
      const prepared = procedure.prepare({ p: p1 }, { p: p2 }, n1, n2, 0.05)
      let covered = 0
      for (let b = 0; b < B; b++) {
        const stats = summarizeTwoProportion(
          sampleIID({ family: 'bernoulli', params: { p: p1 } }, n1, rng),
          sampleIID({ family: 'bernoulli', params: { p: p2 } }, n2, rng),
        )
        if (contains(prepared.compute(stats), p1 - p2)) covered += 1
      }
      const exact = prepared.exactLevel?.() as number
      expect(Math.abs(covered / B - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / B))
    }
  })
})

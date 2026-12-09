import { describe, expect, it } from 'vitest'
import { createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { binomialPmf } from '../statistics/densities'
import { findProcedure, prepareFor, proceduresFor } from './catalog'
import { contains } from './coverage'
import {
  binomialCoverage,
  summarizeProportion,
  waldInterval,
  waldProportion,
  wilsonInterval,
  wilsonProportion,
} from './proportionProcedures'

const Z95 = 1.959963984540054

describe('catálogo Bernoulli', () => {
  it('ofrece Wald y Wilson, ambos de nivel asintótico, para p', () => {
    expect(proceduresFor('bernoulli').map((p) => p.id)).toEqual(['wald', 'wilson'])
    expect(findProcedure('bernoulli', 'wilson')).toBe(wilsonProportion)
    for (const p of proceduresFor('bernoulli')) {
      expect(p.levelKind).toBe('asymptotic')
      expect(p.target).toBe('p')
      expect(p.minN).toBe(1)
    }
  })
})

describe('resumen', () => {
  it('k = número de éxitos y p̂ = k/n', () => {
    const stats = summarizeProportion([1, 0, 0, 1, 1, 0, 0, 0, 0, 0])
    expect(stats).toEqual({ successes: 3, n: 10 })
    expect(waldProportion.estimate(stats)).toBe(0.3)
  })
})

describe('intervalos', () => {
  it('Wald con k = 3, n = 10: 0,3 ± 1,96·√(0,021)', () => {
    const { lower, upper } = waldInterval(3, 10, Z95)
    expect(lower).toBeCloseTo(0.3 - Z95 * Math.sqrt(0.021), 14)
    expect(upper).toBeCloseTo(0.3 + Z95 * Math.sqrt(0.021), 14)
  })

  it('Wilson con k = 3, n = 10 al 95 %: [0,1078; 0,6032] (valor de referencia)', () => {
    const { lower, upper } = wilsonInterval(3, 10, Z95)
    expect(lower).toBeCloseTo(0.1078, 4)
    expect(upper).toBeCloseTo(0.6032, 4)
  })

  it('bordes: Wald colapsa en k = 0 y k = n; Wilson llega exactamente a 0 y 1 y no colapsa', () => {
    expect(waldInterval(0, 20, Z95)).toEqual({ lower: 0, upper: 0 })
    expect(waldInterval(20, 20, Z95)).toEqual({ lower: 1, upper: 1 })
    const low = wilsonInterval(0, 20, Z95)
    const high = wilsonInterval(20, 20, Z95)
    expect(low.lower).toBe(0)
    expect(low.upper).toBeCloseTo(Z95 ** 2 / (20 + Z95 ** 2), 14)
    expect(high.upper).toBe(1)
    expect(high.lower).toBeCloseTo(1 - low.upper, 14)
  })

  it('Wilson queda dentro de [0, 1]; Wald puede salirse', () => {
    for (let k = 0; k <= 15; k++) {
      const w = wilsonInterval(k, 15, Z95)
      expect(w.lower).toBeGreaterThanOrEqual(0)
      expect(w.upper).toBeLessThanOrEqual(1)
    }
    expect(waldInterval(1, 15, Z95).lower).toBeLessThan(0)
  })

  it('preparado: consulta la tabla de los n + 1 intervalos posibles', () => {
    const prepared = prepareFor(wilsonProportion, { family: 'bernoulli', params: { p: 0.3 } }, 10, 0.05)
    const { critical } = prepared
    if (critical.kind !== 'z') throw new Error('se esperaba un valor crítico z')
    expect(critical.z).toBeCloseTo(Z95, 14)
    expect(prepared.compute({ successes: 3, n: 10 })).toEqual(wilsonInterval(3, 10, critical.z))
    expect(prepared.fixedWidth).toBeNull()
  })
})

describe('nivel exacto (cobertura con la Binomial)', () => {
  it('suma de las probabilidades de los k cuyo intervalo contiene a p', () => {
    const p = 0.3
    const n = 10
    let manual = 0
    for (let k = 0; k <= n; k++) {
      const { lower, upper } = waldInterval(k, n, Z95)
      if (lower <= p && p <= upper) manual += binomialPmf(k, n, p)
    }
    expect(binomialCoverage((k) => waldInterval(k, n, Z95), n, p)).toBeCloseTo(manual, 15)
  })

  it('Wald subcubre con p cerca del borde; Wilson queda más cerca del nominal', () => {
    const wald = waldProportion.prepare({ p: 0.1 }, 10, 0.05)
    const wilson = wilsonProportion.prepare({ p: 0.1 }, 10, 0.05)
    expect(wald.coverageProbability?.(0.1)).toBeCloseTo(0.6497, 4)
    expect(wilson.coverageProbability?.(0.1)).toBeCloseTo(0.9298, 4)
  })

  it('p = 0 y p = 1: toda muestra da k = 0 (o k = n) y el intervalo contiene a p', () => {
    for (const procedure of [waldProportion, wilsonProportion]) {
      const prepared = procedure.prepare({ p: 0 }, 25, 0.05)
      expect(prepared.coverageProbability?.(0)).toBe(1)
      expect(prepared.coverageProbability?.(1)).toBe(1)
    }
  })

  it('coincide con la simulación (B = 20.000, dentro de 4,5 errores estándar)', () => {
    const B = 20_000
    let seed = 50
    for (const [procedure, p, n] of [
      [waldProportion, 0.1, 10],
      [waldProportion, 0.5, 10],
      [wilsonProportion, 0.3, 10],
      [wilsonProportion, 0.05, 50],
    ] as const) {
      const rng = createSeededRandom(seed++)
      const prepared = procedure.prepare({ p }, n, 0.05)
      let covered = 0
      for (let b = 0; b < B; b++) {
        const stats = summarizeProportion(sampleIID({ family: 'bernoulli', params: { p } }, n, rng))
        if (contains(prepared.compute(stats), p)) covered += 1
      }
      const exact = prepared.coverageProbability?.(p) as number
      expect(Math.abs(covered / B - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / B))
    }
  })
})

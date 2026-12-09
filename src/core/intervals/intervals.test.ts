import { describe, expect, it } from 'vitest'
import type { NormalParams } from '../distributions/normal'
import { createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { chiSquareCdf } from '../statistics/chiSquare'
import { standardNormalUpperQuantile } from '../statistics/normalDistribution'
import { studentTCdf } from '../statistics/studentT'
import { findProcedure, prepareFor, proceduresFor } from './catalog'
import { contains, coverageRate, tallyCoverage, width } from './coverage'
import { CONFIDENCE_LEVELS, DEFAULT_LEVEL_INDEX } from './levels'
import {
  chiSquareVariance,
  type NormalSummary,
  summarizeNormal,
  tMeanUnknownSigma,
  zMeanKnownSigma,
} from './normalProcedures'
import type { Interval, IntervalProcedure } from './types'

const PARAMS: NormalParams = { mu: 1.5, sigma: 2 }

describe('niveles', () => {
  it('pasos fijos 90 · 95 · 97,5 · 99 % con α exacto; 95 % por defecto', () => {
    expect(CONFIDENCE_LEVELS.map((l) => l.level)).toEqual([0.9, 0.95, 0.975, 0.99])
    expect(CONFIDENCE_LEVELS.map((l) => l.alpha)).toEqual([0.1, 0.05, 0.025, 0.01])
    expect(CONFIDENCE_LEVELS[DEFAULT_LEVEL_INDEX]?.level).toBe(0.95)
  })
})

describe('catálogo', () => {
  it('la Normal ofrece z, t y χ² en ese orden', () => {
    expect(proceduresFor('normal').map((p) => p.id)).toEqual(['z-mean', 't-mean', 'chi2-variance'])
    expect(findProcedure('normal', 't-mean')).toBe(tMeanUnknownSigma)
    expect(() => findProcedure('normal', 'wald')).toThrow(RangeError)
  })
  it('tamaños mínimos y parámetros cubiertos', () => {
    expect([zMeanKnownSigma.minN, tMeanUnknownSigma.minN, chiSquareVariance.minN]).toEqual([1, 2, 2])
    expect([zMeanKnownSigma.target, tMeanUnknownSigma.target, chiSquareVariance.target]).toEqual([
      'mu',
      'mu',
      'sigma2',
    ])
    expect(() => tMeanUnknownSigma.prepare(PARAMS, 1, 0.05)).toThrow(RangeError)
    expect(() => chiSquareVariance.prepare(PARAMS, 1, 0.05)).toThrow(RangeError)
    expect(() => zMeanKnownSigma.prepare(PARAMS, 10, 0)).toThrow(RangeError)
    expect(() => zMeanKnownSigma.prepare(PARAMS, 2.5, 0.05)).toThrow(RangeError)
  })
})

describe('resumen de la muestra', () => {
  it('x̄ y s² en dos pasadas; s² indefinida con n = 1', () => {
    expect(summarizeNormal([1, 2, 3, 6])).toEqual({ mean: 3, variance: 14 / 3 })
    const single = summarizeNormal([4.2])
    expect(single.mean).toBe(4.2)
    expect(single.variance).toBeNaN()
  })
})

describe('intervalos con datos fijos', () => {
  const sample = [0.3, -1.2, 2.5, 1.1, 0.4, 3.3, -0.7, 1.9, 0.8, 2.2] // n = 10
  const stats = summarizeNormal(sample)
  const n = sample.length

  it('z: x̄ ± z·σ/√n, ancho constante', () => {
    const prepared = zMeanKnownSigma.prepare(PARAMS, n, 0.05)
    const interval = prepared.compute(stats)
    const margin = (1.9599639845400543 * PARAMS.sigma) / Math.sqrt(n)
    expect(interval.lower).toBeCloseTo(stats.mean - margin, 14)
    expect(interval.upper).toBeCloseTo(stats.mean + margin, 14)
    expect(prepared.critical).toEqual({ kind: 'z', z: standardNormalUpperQuantile(0.025) })
    expect(width(prepared.compute({ mean: 99, variance: 1 }))).toBeCloseTo(2 * margin, 13)
    expect(prepared.fixedWidth).toBeCloseTo(2 * margin, 13)
    expect(tMeanUnknownSigma.prepare(PARAMS, n, 0.05).fixedWidth).toBeNull()
  })

  it('t: x̄ ± t₉·s/√n con t₉;0,975 = 2,26215716…', () => {
    const prepared = tMeanUnknownSigma.prepare(PARAMS, n, 0.05)
    const { critical } = prepared
    expect(critical.kind).toBe('t')
    if (critical.kind !== 't') return
    expect(critical.df).toBe(9)
    expect(critical.t).toBeCloseTo(2.2621571627982053, 13)
    const margin = (critical.t * Math.sqrt(stats.variance)) / Math.sqrt(n)
    const interval = prepared.compute(stats)
    expect(interval.lower).toBeCloseTo(stats.mean - margin, 14)
    expect(interval.upper).toBeCloseTo(stats.mean + margin, 14)
  })

  it('χ²: [9s²/χ²₉;0,975, 9s²/χ²₉;0,025], asimétrico alrededor de s²', () => {
    const prepared = chiSquareVariance.prepare(PARAMS, n, 0.05)
    const { critical } = prepared
    expect(critical.kind).toBe('chi2')
    if (critical.kind !== 'chi2') return
    expect(critical.df).toBe(9)
    expect(critical.lower).toBeCloseTo(2.700389499980358, 13)
    expect(critical.upper).toBeCloseTo(19.022767798641635, 12)
    const interval = prepared.compute(stats)
    expect(interval.lower).toBeCloseTo((9 * stats.variance) / critical.upper, 13)
    expect(interval.upper).toBeCloseTo((9 * stats.variance) / critical.lower, 13)
    expect(interval.upper - stats.variance).toBeGreaterThan(stats.variance - interval.lower)
  })

  it('más nivel ⇒ intervalos más anchos, sobre la misma muestra', () => {
    for (const procedure of proceduresFor('normal')) {
      const widths = CONFIDENCE_LEVELS.map(({ alpha }) => width(procedure.prepare(PARAMS, n, alpha).compute(stats)))
      for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThan(widths[i - 1] as number)
    }
  })
})

describe('cobertura exacta por construcción', () => {
  it('t y χ²: la probabilidad entre los valores críticos es 1 − α', () => {
    for (const { alpha } of CONFIDENCE_LEVELS) {
      for (const n of [2, 3, 10, 500]) {
        const t = tMeanUnknownSigma.prepare(PARAMS, n, alpha).critical
        if (t.kind === 't') expect(studentTCdf(t.t, t.df) - studentTCdf(-t.t, t.df)).toBeCloseTo(1 - alpha, 13)
        const chi = chiSquareVariance.prepare(PARAMS, n, alpha).critical
        if (chi.kind === 'chi2') {
          expect(chiSquareCdf(chi.upper, chi.df) - chiSquareCdf(chi.lower, chi.df)).toBeCloseTo(1 - alpha, 13)
        }
      }
    }
  })
})

describe('contención y recuento', () => {
  it('intervalo cerrado: los extremos cuentan', () => {
    const interval: Interval = { lower: -1, upper: 2 }
    expect(contains(interval, -1)).toBe(true)
    expect(contains(interval, 2)).toBe(true)
    expect(contains(interval, 2.0000001)).toBe(false)
  })
  it('recuento y proporción; sin intervalos no hay proporción', () => {
    const intervals = [
      { lower: 0, upper: 1 },
      { lower: 2, upper: 3 },
      { lower: -1, upper: 0.5 },
    ]
    expect(tallyCoverage(intervals, 0.5)).toEqual({ covered: 2, total: 3 })
    expect(coverageRate({ covered: 2, total: 3 })).toBeCloseTo(2 / 3, 15)
    expect(coverageRate(tallyCoverage([], 0))).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Monte Carlo: la cobertura observada coincide con 1 − α dentro de 4,5 errores
// estándar (con B = 20.000 y 95 %, ±0,7 puntos).

const B = 20_000

function simulatedCoverage(
  procedure: IntervalProcedure<'normal', NormalSummary>,
  params: NormalParams,
  n: number,
  alpha: number,
  seed: number,
): number {
  const rng = createSeededRandom(seed)
  const prepared = procedure.prepare(params, n, alpha)
  const parameter = procedure.target === 'mu' ? params.mu : params.sigma * params.sigma
  let covered = 0
  for (let b = 0; b < B; b++) {
    const sample = sampleIID({ family: 'normal', params }, n, rng)
    if (contains(prepared.compute(summarizeNormal(sample)), parameter)) covered += 1
  }
  return covered / B
}

function tolerance(alpha: number): number {
  return 4.5 * Math.sqrt((alpha * (1 - alpha)) / B)
}

describe('cobertura Monte Carlo (B = 20.000)', () => {
  const cases: readonly [IntervalProcedure<'normal', NormalSummary>, number][] = [
    [zMeanKnownSigma, 1],
    [zMeanKnownSigma, 5],
    [tMeanUnknownSigma, 2],
    [tMeanUnknownSigma, 5],
    [tMeanUnknownSigma, 30],
    [chiSquareVariance, 2],
    [chiSquareVariance, 5],
    [chiSquareVariance, 30],
  ]
  let seed = 1
  for (const [procedure, n] of cases) {
    for (const alpha of [0.1, 0.01]) {
      const currentSeed = seed++
      it(`${procedure.id}, n = ${n}, nivel ${1 - alpha}`, () => {
        const observed = simulatedCoverage(procedure, PARAMS, n, alpha, currentSeed)
        expect(Math.abs(observed - (1 - alpha))).toBeLessThan(tolerance(alpha))
      })
    }
  }

  it('la prueba detecta un procedimiento incorrecto: z con s en lugar de σ (n = 3) cubre ≈ 81 %', () => {
    // Control de sensibilidad: reemplazar σ por s sin pasar a la t subcubre mucho.
    const plugIn: IntervalProcedure<'normal', NormalSummary> = {
      ...zMeanKnownSigma,
      id: 'z-plug-in',
      prepare(_params, n, alpha) {
        const z = standardNormalUpperQuantile(alpha / 2)
        return {
          alpha,
          n,
          critical: { kind: 'z', z },
          fixedWidth: null,
          compute: (stats) => {
            const margin = (z * Math.sqrt(stats.variance)) / Math.sqrt(n)
            return { lower: stats.mean - margin, upper: stats.mean + margin }
          },
        }
      },
    }
    const observed = simulatedCoverage(plugIn, PARAMS, 3, 0.05, 99)
    // P(|T₂| ≤ 1,96) = 0,8111…
    const exact = studentTCdf(1.959963984540054, 2) - studentTCdf(-1.959963984540054, 2)
    expect(Math.abs(observed - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / B))
    expect(Math.abs(observed - 0.95)).toBeGreaterThan(10 * tolerance(0.05))
  })
})

describe('adaptador genérico', () => {
  it('prepareFor exige la familia del procedimiento y calcula igual que prepare', () => {
    const model = { family: 'normal', params: PARAMS } as const
    const generic = prepareFor(tMeanUnknownSigma, model, 10, 0.05)
    const stats = tMeanUnknownSigma.summarize([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(generic.compute(stats)).toEqual(tMeanUnknownSigma.prepare(PARAMS, 10, 0.05).compute(stats))
    expect(tMeanUnknownSigma.estimate(stats)).toBe(5.5)
    expect(chiSquareVariance.estimate(stats)).toBeCloseTo(55 / 6, 14)
    expect(() => prepareFor(tMeanUnknownSigma, { family: 'bernoulli', params: { p: 0.3 } }, 10, 0.05)).toThrow(
      RangeError,
    )
  })
})

import { describe, expect, it } from 'vitest'
import { createManualClock } from '../../components/animation/clock'
import { createManualScheduler } from '../../components/animation/scheduler'
import { PHASE_MS } from '../../components/experiment/runner'
import { contains } from '../../core/intervals/coverage'
import { summarizeTwoNormal, welchDifference } from '../../core/intervals/twoSampleProcedures'
import { countingRandom, createSeededRandom } from '../../core/random/seeded'
import { TwoSampleController } from './controller'
import { twoSampleIntervalTex } from './formulas'
import { differenceOf, displayedSamples, exactLevel, meanWidth, stackIntervals } from './state'

const REPLICA_MS = Object.values(PHASE_MS).reduce((a, b) => a + b, 0)

function setup(seed = 7) {
  const clock = createManualClock(16)
  const counted = countingRandom(createSeededRandom(seed))
  const scheduler = createManualScheduler(1)
  const c = new TwoSampleController({ rng: counted.rng, clock, scheduler })
  return { c, clock, scheduler, calls: counted.calls }
}

function runBatch(c: TwoSampleController, scheduler: ReturnType<typeof createManualScheduler>, count: number) {
  c.addBatch(count)
  scheduler.flush()
}

describe('estado inicial', () => {
  it('N(1, 2²) y N(0, 1²), Welch, n₁ = n₂ = 10, 95 %, B = 0, sin consumir azar', () => {
    const { c, calls } = setup()
    const s = c.getState()
    expect(s.config.family).toBe('normal')
    expect(s.config.procedureId).toBe('welch')
    expect(s.config.sizes).toEqual([10, 10])
    expect(differenceOf(s.config)).toBe(1)
    expect(s.summaries).toHaveLength(0)
    expect(calls()).toBe(0)
    // Eje de la diferencia: Δ ± 4·√(σ₁² + σ₂²) = 1 ± 4√5.
    expect(s.differenceDomain[0]).toBeCloseTo(1 - 4 * Math.sqrt(5), 12)
    expect(s.differenceDomain[1]).toBeCloseTo(1 + 4 * Math.sqrt(5), 12)
    // El eje de las poblaciones cubre a las dos.
    expect(s.populationDomain[0]).toBeLessThan(-6)
    expect(s.populationDomain[1]).toBeGreaterThan(8)
  })
})

describe('réplicas', () => {
  it('una muestra de cada población, con sus tamaños, y su intervalo de Welch', () => {
    const { c, clock } = setup()
    c.setN(1, 25)
    c.step()
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    const [x1, x2] = (s.lastCompleted as NonNullable<typeof s.lastCompleted>).observations
    expect(x1).toHaveLength(10)
    expect(x2).toHaveLength(25)
    expect(s.summaries[0]).toEqual(summarizeTwoNormal(x1, x2))
    const expected = welchDifference.prepare({ mu: 1, sigma: 2 }, { mu: 0, sigma: 1 }, 10, 25, 0.05).compute(summarizeTwoNormal(x1, x2))
    const [row] = stackIntervals(s)
    expect(row?.lower).toBeCloseTo(expected.lower, 12)
    expect(row?.upper).toBeCloseTo(expected.upper, 12)
    expect(s.tally.covered).toBe(row?.covers ? 1 : 0)
    expect(displayedSamples(s)).toEqual([x1, x2])
  })

  it('cambiar el nivel recalcula sin consumir azar ni reiniciar', () => {
    const { c, scheduler, calls } = setup()
    runBatch(c, scheduler, 300)
    const before = calls()
    const widthAt95 = meanWidth(c.getState()) as number
    c.setLevel(3)
    const s = c.getState()
    expect(calls()).toBe(before)
    expect(s.summaries).toHaveLength(300)
    expect(meanWidth(s)).toBeGreaterThan(widthAt95)
    let covered = 0
    for (const stats of s.summaries) if (contains(s.prepared.compute(stats), 1)) covered += 1
    expect(s.tally.covered).toBe(covered)
  })

  it('la cobertura simulada se acerca al nivel exacto de Welch (B = 4.000)', () => {
    const { c, scheduler } = setup(21)
    c.setN(0, 5)
    c.setN(1, 20)
    for (let i = 0; i < 4; i++) runBatch(c, scheduler, 1000)
    const s = c.getState()
    const exact = exactLevel(s) as number
    expect(Math.abs(s.tally.covered / 4000 - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / 4000))
  })
})

describe('Bernoulli', () => {
  it('la cobertura simulada de Wald y de Agresti–Caffo se acerca a su nivel exacto (B = 4.000)', () => {
    for (const procedureId of ['wald-difference', 'agresti-caffo']) {
      const { c, scheduler } = setup(41)
      c.setFamily('bernoulli')
      c.setProcedure(procedureId)
      c.setParam(0, 'p', 0.1)
      c.setParam(1, 'p', 0.2)
      for (let i = 0; i < 4; i++) runBatch(c, scheduler, 1000)
      const s = c.getState()
      const exact = exactLevel(s) as number
      expect(Math.abs(s.tally.covered / 4000 - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / 4000))
    }
  })

  it('nivel exacto con p₁ = 0,1, p₂ = 0,2, n = 10: Wald 87,5 %, Agresti–Caffo 98,6 %', () => {
    const { c } = setup()
    c.setFamily('bernoulli')
    c.setParam(0, 'p', 0.1)
    c.setParam(1, 'p', 0.2)
    expect(exactLevel(c.getState())).toBeCloseTo(0.875, 3)
    c.setProcedure('agresti-caffo')
    expect(exactLevel(c.getState())).toBeCloseTo(0.986, 3)
  })
})

describe('configuración', () => {
  it('n mínimo 2 por muestra en Welch', () => {
    const { c } = setup()
    c.setN(0, 1)
    expect(c.getState().config.sizes).toEqual([2, 10])
  })

  it('el eje de la diferencia depende de los σ y de Δ, no de n', () => {
    const { c } = setup()
    const at10 = c.getState().differenceDomain
    c.setN(0, 500)
    expect(c.getState().differenceDomain).toEqual(at10)
    c.setParam(1, 'mu', 3)
    expect(c.getState().differenceDomain[0]).toBeCloseTo(-2 - 4 * Math.sqrt(5), 12)
  })

  it('cambiar de parámetro, n o procedimiento vacía la pila', () => {
    const { c, scheduler } = setup()
    runBatch(c, scheduler, 20)
    c.setParam(0, 'sigma', 3)
    expect(c.getState().summaries).toHaveLength(0)
  })

  it('Bernoulli: p₁ = 0,3, p₂ = 0,5, Wald, conserva los n, apaga el nivel exacto, eje [−1, 1]', () => {
    const { c } = setup()
    c.setN(0, 20)
    c.setShowExactLevel(true)
    c.setFamily('bernoulli')
    const s = c.getState()
    expect(s.config.procedureId).toBe('wald-difference')
    expect(s.config.sizes).toEqual([20, 10])
    expect(differenceOf(s.config)).toBeCloseTo(-0.2, 15)
    expect(s.showExactLevel).toBe(false)
    expect(s.differenceDomain[0]).toBeCloseTo(-1.08, 12)
    expect(s.differenceDomain[1]).toBeCloseTo(1.08, 12)
    c.setParam(0, 'p', 0)
    expect(c.getState().config.models[0].params).toEqual({ p: 0.01 })
  })
})

describe('fórmulas', () => {
  it('Welch: simbólica sin datos; con datos, los números, ν̂ y el intervalo', () => {
    const { c, clock } = setup()
    expect(twoSampleIntervalTex('welch', c.getState().prepared, null)).toContain('\\text{—}')
    c.step()
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    const tex = twoSampleIntervalTex('welch', s.prepared, s.lastCompleted?.stats ?? null)
    expect(tex).toContain('t_{\\hat{\\nu};\\,0{,}975}')
    expect(tex).toContain('\\hat{\\nu} = ')
    expect(tex).toContain('\\left[')
  })

  it('Agresti–Caffo muestra p̃ = (k + 1)/(n + 2)', () => {
    const { c, clock } = setup()
    c.setFamily('bernoulli')
    c.setProcedure('agresti-caffo')
    c.step()
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    const tex = twoSampleIntervalTex('agresti-caffo', s.prepared, s.lastCompleted?.stats ?? null)
    expect(tex).toContain('\\tilde{p}_1 = \\tfrac{')
    expect(tex).toContain('{12}}') // ñ₁ = 10 + 2
  })
})

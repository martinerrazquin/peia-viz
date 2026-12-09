import { describe, expect, it } from 'vitest'
import { createManualClock } from '../../components/animation/clock'
import { createManualScheduler } from '../../components/animation/scheduler'
import { PHASE_MS } from '../../components/experiment/runner'
import { welchTest } from '../../core/hypothesis/twoSampleTests'
import { summarizeTwoNormal } from '../../core/intervals/twoSampleProcedures'
import { countingRandom, createSeededRandom } from '../../core/random/seeded'
import { TwoSampleTestsController } from './controller'
import { hypothesesTex, testFormula } from './formulas'
import { exactProbabilityLabel, exactRejectionProbability, nullIsTrue } from './state'

const REPLICA_MS = Object.values(PHASE_MS).reduce((a, b) => a + b, 0)

function setup(seed = 7) {
  const clock = createManualClock(16)
  const counted = countingRandom(createSeededRandom(seed))
  const scheduler = createManualScheduler(1)
  const c = new TwoSampleTestsController({ rng: counted.rng, clock, scheduler })
  return { c, clock, scheduler, calls: counted.calls }
}

function runBatch(c: TwoSampleTestsController, scheduler: ReturnType<typeof createManualScheduler>, count: number) {
  c.addBatch(count)
  scheduler.flush()
}

describe('estado inicial', () => {
  it('N(1, 2²) y N(0, 1²), n₁ = n₂ = 10, Welch bilateral, H₀: μ₁ − μ₂ = 0: H₀ falsa', () => {
    const { c, calls } = setup()
    const s = c.getState()
    expect(s.config.sizes).toEqual([10, 10])
    expect(s.settings).toEqual({ alphaIndex: 1, alternative: 'two-sided', nullValue: 0 })
    expect(nullIsTrue(s.config, s.settings)).toBe(false)
    expect(exactProbabilityLabel(s.config, s.settings)).toBe('potencia')
    expect(s.prepared.regionIsApproximate).toBe(true)
    expect(s.prepared.nullDistribution).toEqual({ kind: 't', df: expect.closeTo(13.235, 3) })
    expect(calls()).toBe(0)
  })
})

describe('réplicas y recálculo', () => {
  it('cada réplica agrega su estadístico y su decisión real', () => {
    const { c, clock } = setup()
    c.step()
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    const [o1, o2] = (s.lastCompleted as NonNullable<typeof s.lastCompleted>).observations
    const prepared = welchTest.prepare({ mu: 1, sigma: 2 }, { mu: 0, sigma: 1 }, 10, 10, 0.05, 'two-sided', 0)
    const stats = summarizeTwoNormal(o1, o2)
    expect(s.statistics).toEqual([prepared.statistic(stats)])
    expect(s.decisions).toEqual([prepared.rejects(stats)])
  })

  it('α, H₁ y Δ₀ recalculan sobre las mismas muestras sin consumir azar', () => {
    const { c, scheduler, calls } = setup()
    runBatch(c, scheduler, 300)
    const before = calls()
    const summaries = c.getState().summaries
    c.setAlpha(0)
    c.setAlternative('greater')
    c.setNullValue(1)
    const s = c.getState()
    expect(calls()).toBe(before)
    expect(s.summaries).toBe(summaries)
    expect(nullIsTrue(s.config, s.settings)).toBe(true)
    expect(exactProbabilityLabel(s.config, s.settings)).toBe('nivel exacto')
    expect(s.rejected).toBe(s.decisions.filter(Boolean).length)
    expect(s.rejected).toBe(s.summaries.filter((x) => s.prepared.rejects(x)).length)
  })

  it('con H₀ verdadera (Δ₀ = 1) la proporción de rechazos se acerca al nivel exacto (B = 4.000)', () => {
    const { c, scheduler } = setup(17)
    c.setNullValue(1)
    for (let i = 0; i < 4; i++) runBatch(c, scheduler, 1000)
    const s = c.getState()
    const size = exactRejectionProbability(s)
    expect(Math.abs(size - 0.05)).toBeLessThan(0.01)
    expect(Math.abs(s.rejected / 4000 - size)).toBeLessThan(4.5 * Math.sqrt((size * (1 - size)) / 4000))
  })
})

describe('configuración', () => {
  it('n mínimo 2 por muestra; cambiar n reinicia', () => {
    const { c, scheduler } = setup()
    runBatch(c, scheduler, 20)
    c.setN(1, 1)
    expect(c.getState().config.sizes).toEqual([10, 2])
    expect(c.getState().summaries).toHaveLength(0)
  })

  it('el eje se corre con Δ₀ y cubre la distribución verdadera', () => {
    const { c } = setup()
    c.setNullValue(-3) // δ = 4/√0,5 ≈ 5,7
    expect(c.getState().statisticDomain[1]).toBeGreaterThan(5.7 + 3)
  })
})

describe('proporciones (z combinado)', () => {
  it('Bernoulli: H₀ fija p₁ = p₂, conserva α y H₁, n mínimo 1, sin Δ₀', () => {
    const { c } = setup()
    c.setAlpha(0)
    c.setAlternative('less')
    c.setNullValue(2)
    c.setFamily('bernoulli')
    const s = c.getState()
    expect(s.config.models.map((m) => m.params)).toEqual([{ p: 0.3 }, { p: 0.5 }])
    expect(s.settings).toEqual({ alphaIndex: 0, alternative: 'less', nullValue: 0 })
    expect(s.prepared.regionIsApproximate).toBe(false)
    expect(exactProbabilityLabel(s.config, s.settings)).toBe('potencia')
    c.setNullValue(0.2)
    expect(c.getState().settings.nullValue).toBe(0)
    c.setN(0, 1)
    expect(c.getState().config.sizes[0]).toBe(1)
  })

  it('con p₁ = p₂ la proporción de rechazos se acerca al nivel exacto (suma doble, B = 4.000)', () => {
    const { c, scheduler } = setup(21)
    c.setFamily('bernoulli')
    c.setParam(1, 'p', 0.3)
    const s0 = c.getState()
    expect(nullIsTrue(s0.config, s0.settings)).toBe(true)
    expect(exactProbabilityLabel(s0.config, s0.settings)).toBe('nivel exacto')
    for (let i = 0; i < 4; i++) runBatch(c, scheduler, 1000)
    const s = c.getState()
    const size = exactRejectionProbability(s)
    expect(Math.abs(s.rejected / 4000 - size)).toBeLessThan(4.5 * Math.sqrt((size * (1 - size)) / 4000))
  })

  it('fórmula con p̄', () => {
    const { c } = setup()
    c.setFamily('bernoulli')
    const f = testFormula('bernoulli', c.getState().prepared, { successes1: 3, n1: 10, successes2: 5, n2: 10 }, '5\\,\\%')
    expect(f.statistic).toContain('= -0{,}9129')
    expect(f.decision).toContain('\\bar{p} = \\tfrac{3 + 5}{10 + 10} = 0{,}4')
    expect(f.decision).toContain('p\\text{-valor} = 0{,}3613')
  })
})

describe('fórmulas', () => {
  it('hipótesis de Welch con Δ₀ y del combinado', () => {
    expect(hypothesesTex('normal', 'greater', 0.5)).toContain('H_0: \\mu_1 - \\mu_2 \\le 0{,}5')
    expect(hypothesesTex('bernoulli', 'two-sided', 0)).toBe('H_0: p_1 = p_2 \\quad\\text{frente a}\\quad H_1: p_1 \\neq p_2')
  })

  it('Welch con números, ν̂, p-valor y decisión', () => {
    const prepared = welchTest.prepare({ mu: 1, sigma: 2 }, { mu: 0, sigma: 1 }, 10, 10, 0.05, 'two-sided', 0)
    const f = testFormula('normal', prepared, { mean1: 1, variance1: 4, mean2: 0, variance2: 1 }, '5\\,\\%')
    expect(f.statistic).toContain('\\frac{1 - 0}{\\sqrt{4/10 + 1/10}}')
    expect(f.statistic).toContain('= 1{,}414')
    expect(f.decision).toContain('\\hat{\\nu} = 13{,}24')
    expect(f.decision).toContain('\\text{no se rechaza } H_0')
  })
})

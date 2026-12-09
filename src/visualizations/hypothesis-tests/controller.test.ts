import { describe, expect, it } from 'vitest'
import { createManualClock } from '../../components/animation/clock'
import { createManualScheduler } from '../../components/animation/scheduler'
import { PHASE_MS } from '../../components/experiment/runner'
import { tTestMean } from '../../core/hypothesis/normalTests'
import { summarizeNormal } from '../../core/intervals/normalProcedures'
import { countingRandom, createSeededRandom } from '../../core/random/seeded'
import { TestsController } from './controller'
import { hypothesesTex, statisticTex } from './formulas'
import {
  exactProbabilityLabel,
  exactRejectionProbability,
  nullIsTrue,
  offersExactProbability,
  statisticBinsOf,
} from './state'

const REPLICA_MS = Object.values(PHASE_MS).reduce((a, b) => a + b, 0)

function setup(seed = 7) {
  const clock = createManualClock(16)
  const counted = countingRandom(createSeededRandom(seed))
  const scheduler = createManualScheduler(1)
  const c = new TestsController({ rng: counted.rng, clock, scheduler })
  return { c, clock, scheduler, calls: counted.calls }
}

function runBatch(c: TestsController, scheduler: ReturnType<typeof createManualScheduler>, count: number) {
  c.addBatch(count)
  scheduler.flush()
}

describe('estado inicial', () => {
  it('N(1, 2²), t bilateral, H₀: μ = 0, n = 10, α = 5 %: H₀ falsa, potencia 0,2932', () => {
    const { c, calls } = setup()
    const s = c.getState()
    expect(s.config).toEqual({ model: { family: 'normal', params: { mu: 1, sigma: 2 } }, testId: 't-test', n: 10 })
    expect(s.settings).toEqual({ alphaIndex: 1, alternative: 'two-sided', nullValue: 0 })
    expect(nullIsTrue(s.config, s.settings)).toBe(false)
    expect(exactRejectionProbability(s)).toBeCloseTo(0.2932, 4)
    expect(calls()).toBe(0)
    // Eje del estadístico: cubre la nula y la corrida en δ = √10/2.
    expect(s.statisticDomain[0]).toBeLessThan(-4)
    expect(s.statisticDomain[1]).toBeGreaterThan(Math.sqrt(10) / 2 + 4)
  })
})

describe('réplicas y recálculo', () => {
  it('cada réplica agrega su estadístico y su decisión', () => {
    const { c, clock } = setup()
    c.step()
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    const obs = s.lastCompleted?.observations as number[]
    const prepared = tTestMean.prepare({ mu: 1, sigma: 2 }, 10, 0.05, 'two-sided', 0)
    expect(s.statistics).toEqual([prepared.statistic(summarizeNormal(obs))])
    expect(s.rejected).toBe(prepared.rejects(summarizeNormal(obs)) ? 1 : 0)
  })

  it('cambiar α, H₁ o μ₀ recalcula sobre las mismas muestras sin consumir azar', () => {
    const { c, scheduler, calls } = setup()
    runBatch(c, scheduler, 400)
    const before = calls()
    const summaries = c.getState().summaries
    const rejectedAt5 = c.getState().rejected
    c.setAlpha(0) // α = 10 %
    expect(c.getState().rejected).toBeGreaterThanOrEqual(rejectedAt5)
    c.setAlternative('greater')
    c.setNullValue(1) // ahora H₀: μ ≤ 1 es verdadera (μ = 1)
    const s = c.getState()
    expect(calls()).toBe(before)
    expect(s.summaries).toBe(summaries)
    expect(nullIsTrue(s.config, s.settings)).toBe(true)
    const recount = s.summaries.filter((stats) => s.prepared.rejects(stats)).length
    expect(s.rejected).toBe(recount)
  })

  it('con H₀ verdadera la proporción de rechazos se acerca a α (B = 4.000)', () => {
    const { c, scheduler } = setup(17)
    c.setNullValue(1)
    for (let i = 0; i < 4; i++) runBatch(c, scheduler, 1000)
    const rate = c.getState().rejected / 4000
    expect(Math.abs(rate - 0.05)).toBeLessThan(4.5 * Math.sqrt((0.05 * 0.95) / 4000))
  })

  it('con H₀ falsa se acerca a la potencia exacta (B = 4.000)', () => {
    const { c, scheduler } = setup(18)
    for (let i = 0; i < 4; i++) runBatch(c, scheduler, 1000)
    const s = c.getState()
    const power = exactRejectionProbability(s)
    expect(Math.abs(s.rejected / 4000 - power)).toBeLessThan(4.5 * Math.sqrt((power * (1 - power)) / 4000))
  })
})

describe('toggle de probabilidad exacta', () => {
  it('se ofrece con H₀ falsa o del lado opuesto; no en θ = θ₀ de un test exacto (vale α)', () => {
    const { c } = setup()
    expect(offersExactProbability(c.getState())).toBe(true)
    c.setNullValue(1)
    expect(offersExactProbability(c.getState())).toBe(false)
    c.setAlternative('greater')
    c.setNullValue(1.5) // H₀: μ ≤ 1,5 verdadera con μ = 1: P(rechazar) < α
    expect(offersExactProbability(c.getState())).toBe(true)
    expect(exactRejectionProbability(c.getState())).toBeLessThan(0.05)
  })
})

describe('configuración', () => {
  it('cambiar n o los parámetros reinicia; n mínimo 2 para t', () => {
    const { c, scheduler } = setup()
    runBatch(c, scheduler, 20)
    c.setN(1)
    expect(c.getState().config.n).toBe(2)
    expect(c.getState().summaries).toHaveLength(0)
  })

  it('el eje del estadístico se corre con μ₀ y se recompone sin perder datos', () => {
    const { c, scheduler } = setup()
    runBatch(c, scheduler, 50)
    c.setNullValue(-3) // δ = 4·√10/2 ≈ 6,3
    const s = c.getState()
    expect(s.summaries).toHaveLength(50)
    expect(s.statisticDomain[1]).toBeGreaterThan(6.3 + 3)
  })
})

describe('fórmulas', () => {
  it('hipótesis con el valor de H₀; unilaterales con H₀ compuesta', () => {
    expect(hypothesesTex('mu', 'two-sided', 0)).toBe('H_0: \\mu = 0 \\quad\\text{frente a}\\quad H_1: \\mu \\neq 0')
    expect(hypothesesTex('mu', 'greater', 1.5)).toContain('H_0: \\mu \\le 1{,}5')
  })

  it('t con números, p-valor y decisión', () => {
    const prepared = tTestMean.prepare({ mu: 1, sigma: 2 }, 10, 0.05, 'two-sided', 0)
    const tex = statisticTex('t-test', prepared, { mean: 1, variance: 4 }, 2, '5\\,\\%')
    expect(tex).toContain('\\frac{1 - 0}{2/\\sqrt{10}}')
    expect(tex).toContain('= 1{,}581')
    expect(tex).toContain('p\\text{-valor} = 0{,}1483')
    expect(tex).toContain('\\text{no se rechaza } H_0')
    expect(statisticTex('t-test', prepared, null, 2, '5\\,\\%')).toContain('\\text{—}')
  })
})

describe('catálogo', () => {
  it('χ²: H₀ pasa a σ² = 4 (verdadera con σ = 2), eje desde 0, n mínimo 2', () => {
    const { c } = setup()
    c.setTest('chi2-test')
    const s = c.getState()
    expect(s.settings.nullValue).toBe(4)
    expect(nullIsTrue(s.config, s.settings)).toBe(true)
    expect(s.statisticDomain[0]).toBe(0)
    expect(offersExactProbability(s)).toBe(false)
    expect(exactProbabilityLabel(s.config, s.settings)).toBe('nivel exacto')
  })

  it('z conserva μ₀ (mismo parámetro) y admite n = 1', () => {
    const { c } = setup()
    c.setNullValue(0.5)
    c.setTest('z-test')
    expect(c.getState().settings.nullValue).toBe(0.5)
    c.setN(1)
    expect(c.getState().config.n).toBe(1)
  })

  it('Bernoulli: test score, conserva α y H₁; nivel exacto con n = 20 y p₀ = 0,5 es 4,14 %', () => {
    const { c, scheduler } = setup()
    c.setAlternative('less')
    c.setFamily('bernoulli')
    let s = c.getState()
    expect(s.config.testId).toBe('score-test')
    expect(s.settings).toMatchObject({ alphaIndex: 1, alternative: 'less', nullValue: 0.5 })
    expect(exactProbabilityLabel(s.config, s.settings)).toBe('potencia')
    c.setAlternative('two-sided')
    c.setParam('p', 0.5)
    c.setN(20)
    s = c.getState()
    expect(offersExactProbability(s)).toBe(true)
    expect(exactProbabilityLabel(s.config, s.settings)).toBe('nivel exacto')
    expect(exactRejectionProbability(s)).toBeCloseTo(0.0414, 4)
    // Un bin por valor posible: cada estadístico cae en el centro de su bin.
    runBatch(c, scheduler, 200)
    const bins = statisticBinsOf(c.getState().config, c.getState().settings)
    if (!bins) throw new Error('faltan los bins')
    for (const z of c.getState().statistics) {
      const offset = (z - bins.origin) / bins.width
      expect(Math.abs(offset - Math.floor(offset) - 0.5)).toBeLessThan(1e-9)
    }
  })

  it('unilateral dentro de H₀ compuesta: el rótulo es P(rechazar)', () => {
    const { c } = setup()
    c.setAlternative('less')
    expect(exactProbabilityLabel(c.getState().config, c.getState().settings)).toBe('P(rechazar)')
  })
})

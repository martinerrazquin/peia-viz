import { describe, expect, it } from 'vitest'
import { createManualClock } from '../../components/animation/clock'
import { createManualScheduler } from '../../components/animation/scheduler'
import { PHASE_MS } from '../../components/experiment/runner'
import { type ConjugateModel, posteriorOf, summarize } from '../../core/bayes/conjugate'
import { betaDistribution, equalTailInterval, gammaDistribution, normalDistribution } from '../../core/bayes/distribution'
import type { PopulationModel } from '../../core/distributions/registry'
import { contains } from '../../core/intervals/coverage'
import { countingRandom, createSeededRandom } from '../../core/random/seeded'
import { displayedReplica, exactCoverage, meanWidth, RepetitionController, stackIntervals } from './repetition'
import { credibleTex } from './formulas'

const REPLICA_MS = Object.values(PHASE_MS).reduce((a, b) => a + b, 0)
const beta22: ConjugateModel = { family: 'bernoulli', prior: betaDistribution(2, 2) }
const bernoulli03: PopulationModel = { family: 'bernoulli', params: { p: 0.3 } }

function setup(model = beta22, population = bernoulli03, seed = 7) {
  const clock = createManualClock(16)
  const counted = countingRandom(createSeededRandom(seed))
  const scheduler = createManualScheduler(1)
  const c = new RepetitionController(model, population, 1, { rng: counted.rng, clock, scheduler })
  const batch = (count: number) => {
    c.addBatch(count)
    scheduler.flush()
  }
  return { c, clock, batch, calls: counted.calls }
}

describe('modo repetición', () => {
  it('arranca con n = 10, 95 % y B = 0, sin consumir azar', () => {
    const { c, calls } = setup()
    const s = c.getState()
    expect(s.config.n).toBe(10)
    expect(s.levelIndex).toBe(1)
    expect(s.summaries).toHaveLength(0)
    expect(meanWidth(s)).toBeNull()
    expect(calls()).toBe(0)
  })

  it('una muestra animada: su intervalo es el de colas iguales del posterior', () => {
    const { c, clock } = setup()
    c.step()
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    expect(s.summaries).toHaveLength(1)
    const replica = displayedReplica(s)?.replica
    if (!replica) throw new Error('falta la réplica')
    expect(replica.stats).toEqual(summarize(replica.observations))
    const expected = equalTailInterval(posteriorOf(beta22, replica.stats), 0.05)
    const [stacked] = stackIntervals(s)
    expect(stacked?.lower).toBeCloseTo(expected.lower, 12)
    expect(stacked?.upper).toBeCloseTo(expected.upper, 12)
    expect(credibleTex(beta22, replica.stats, expected, 0.95)).toContain('\\text{IC}_{95\\,\\%} = [')
  })

  it('un lote cuenta bien la cobertura; cambiar el nivel la recalcula sin generar datos', () => {
    const { c, batch, calls } = setup()
    batch(500)
    const s = c.getState()
    expect(s.summaries).toHaveLength(500)
    const covered = s.summaries.filter((d) => contains(s.prepared.compute(d), 0.3)).length
    expect(s.tally.covered).toBe(covered)
    const used = calls()
    c.setLevel(3)
    const wider = c.getState()
    expect(calls()).toBe(used)
    expect(wider.summaries).toBe(s.summaries)
    expect(wider.tally.covered).toBeGreaterThanOrEqual(covered)
    expect(wider.tally.covered).toBe(wider.summaries.filter((d) => contains(wider.prepared.compute(d), 0.3)).length)
  })

  it('otra prior, población o n reinicia; los mismos valores no', () => {
    const { c, batch } = setup()
    batch(50)
    c.setModel({ family: 'bernoulli', prior: betaDistribution(2, 2) }, { family: 'bernoulli', params: { p: 0.3 } })
    expect(c.getState().summaries).toHaveLength(50)
    c.setModel({ family: 'bernoulli', prior: betaDistribution(1, 1) }, bernoulli03)
    expect(c.getState().summaries).toHaveLength(0)
    batch(20)
    c.setN(50)
    expect(c.getState().summaries).toHaveLength(0)
    expect(c.getState().config.n).toBe(50)
  })

  it('cambiar de modelo apaga la cobertura exacta', () => {
    const { c } = setup()
    c.setShowExactCoverage(true)
    c.setModel({ family: 'bernoulli', prior: betaDistribution(1, 1) }, bernoulli03)
    expect(c.getState().showExactCoverage).toBe(true)
    c.setModel({ family: 'normal', prior: normalDistribution(0, 1), sigma: 2 }, { family: 'normal', params: { mu: 1, sigma: 2 } })
    expect(c.getState().showExactCoverage).toBe(false)
  })

  it('la cobertura simulada se acerca a la exacta, también con una prior equivocada', () => {
    const cases: [ConjugateModel, PopulationModel][] = [
      [{ family: 'bernoulli', prior: betaDistribution(8, 4) }, bernoulli03],
      [{ family: 'normal', prior: normalDistribution(0, 0.5), sigma: 2 }, { family: 'normal', params: { mu: 2, sigma: 2 } }],
      [{ family: 'exponential', prior: gammaDistribution(20, 20) }, { family: 'exponential', params: { lambda: 2 } }],
    ]
    for (const [model, population] of cases) {
      const { c, batch } = setup(model, population, 99)
      batch(4000)
      const s = c.getState()
      const exact = exactCoverage(s)
      expect(exact).toBeLessThan(0.93)
      const rate = s.tally.covered / s.summaries.length
      expect(Math.abs(rate - exact)).toBeLessThan(4 * Math.sqrt((exact * (1 - exact)) / 4000))
    }
  })
})

import { describe, expect, it } from 'vitest'
import { createManualClock } from '../../components/animation/clock'
import { createManualScheduler } from '../../components/animation/scheduler'
import { PHASE_MS } from '../../components/experiment/runner'
import { contains } from '../../core/intervals/coverage'
import { summarizeNormal, tMeanUnknownSigma } from '../../core/intervals/normalProcedures'
import { countingRandom, createSeededRandom } from '../../core/random/seeded'
import { IntervalsController } from './controller'
import { intervalTex } from './formulas'
import { displayedReplica, displayedSample, meanWidth, stackIntervals } from './state'

const REPLICA_MS = Object.values(PHASE_MS).reduce((a, b) => a + b, 0)

function setup(options: { maxIntervals?: number; seed?: number } = {}) {
  const clock = createManualClock(16)
  const counted = countingRandom(createSeededRandom(options.seed ?? 7))
  const scheduler = createManualScheduler(1)
  const c = new IntervalsController({ rng: counted.rng, clock, scheduler, maxIntervals: options.maxIntervals })
  return { c, clock, scheduler, calls: counted.calls }
}

function runBatch(c: IntervalsController, scheduler: ReturnType<typeof createManualScheduler>, count: number) {
  c.addBatch(count)
  scheduler.flush()
}

describe('estado inicial', () => {
  it('Normal μ = 0, σ = 2, t, n = 10, 95 %, B = 0, sin consumir azar', () => {
    const { c, calls } = setup()
    const s = c.getState()
    expect(s.config).toEqual({ model: { family: 'normal', params: { mu: 0, sigma: 2 } }, procedureId: 't-mean', n: 10 })
    expect(s.levelIndex).toBe(1)
    expect(s.prepared.critical).toMatchObject({ kind: 't', df: 9 })
    expect(s.summaries).toHaveLength(0)
    expect(s.tally).toEqual({ covered: 0, widthSum: 0 })
    expect(s.showTrueValue).toBe(true)
    expect(meanWidth(s)).toBeNull()
    expect(calls()).toBe(0)
  })
})

describe('réplicas', () => {
  it('una muestra: n observaciones, estadísticos e intervalo confirmados al final del ciclo', () => {
    const { c, clock, calls } = setup()
    c.step()
    expect(calls()).toBe(20)
    expect(c.getState().summaries).toHaveLength(0)
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    expect(s.summaries).toHaveLength(1)
    const obs = s.lastCompleted?.observations as number[]
    expect(s.summaries[0]).toEqual(summarizeNormal(obs))
    const rows = stackIntervals(s)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 1, ...tMeanUnknownSigma.prepare({ mu: 0, sigma: 2 }, 10, 0.05).compute(summarizeNormal(obs)) })
    expect(s.tally.covered).toBe(rows[0]?.covers ? 1 : 0)
  })

  it('la fórmula muestra el intervalo recién desde el cálculo', () => {
    const { c, clock } = setup()
    c.step()
    expect(displayedReplica(c.getState())).toBeNull()
    clock.advance(PHASE_MS.sampling + 20)
    expect(displayedSample(c.getState())).toHaveLength(10) // asentándose
    expect(displayedReplica(c.getState())).toBeNull()
    clock.advance(PHASE_MS.settling + 20)
    expect(displayedReplica(c.getState())?.provisional).toBe(true)
  })

  it('lote de 1.000: la cobertura y el ancho medio coinciden con recalcular desde cero', () => {
    const { c, scheduler } = setup()
    runBatch(c, scheduler, 1000)
    const s = c.getState()
    expect(s.summaries).toHaveLength(1000)
    let covered = 0
    let widthSum = 0
    for (const stats of s.summaries) {
      const interval = s.prepared.compute(stats)
      if (contains(interval, 0)) covered += 1
      widthSum += interval.upper - interval.lower
    }
    expect(s.tally.covered).toBe(covered)
    expect(s.tally.widthSum).toBeCloseTo(widthSum, 9)
    expect(stackIntervals(s)).toHaveLength(100)
    expect(stackIntervals(s).at(-1)?.id).toBe(1000)
  })
})

describe('nivel: recalcula sin reiniciar', () => {
  it('mismas muestras, sin consumir azar; intervalos más anchos y más cobertura con más nivel', () => {
    const { c, scheduler, calls } = setup()
    runBatch(c, scheduler, 500)
    const before = c.getState()
    const used = calls()
    c.setLevel(3) // 99 %
    const after = c.getState()
    expect(calls()).toBe(used)
    expect(after.summaries).toBe(before.summaries)
    expect(after.prepared.alpha).toBe(0.01)
    expect(after.tally.covered).toBeGreaterThanOrEqual(before.tally.covered)
    expect(after.tally.widthSum).toBeGreaterThan(before.tally.widthSum)
    const rowsBefore = stackIntervals(before)
    const rowsAfter = stackIntervals(after)
    for (let i = 0; i < rowsAfter.length; i++) {
      const a = rowsAfter[i]
      const b = rowsBefore[i]
      if (!a || !b) continue
      expect(a.id).toBe(b.id)
      expect(a.estimate).toBe(b.estimate)
      expect(a.lower).toBeLessThan(b.lower)
      expect(a.upper).toBeGreaterThan(b.upper)
    }
    // Volver al 95 % reproduce exactamente el recuento original.
    c.setLevel(1)
    expect(c.getState().tally.covered).toBe(before.tally.covered)
  })

  it('cambiar el nivel durante Play no cancela la réplica en curso', () => {
    const { c, clock } = setup()
    c.play()
    clock.advance(REPLICA_MS * 2 + 30)
    const pending = c.getState().pending
    c.setLevel(0)
    expect(c.getState().mode).toBe('play')
    expect(c.getState().pending).toBe(pending)
    clock.advance(REPLICA_MS)
    const s = c.getState()
    // Todo lo acumulado quedó contado con el nivel nuevo.
    let covered = 0
    for (const stats of s.summaries) if (contains(s.prepared.compute(stats), 0)) covered += 1
    expect(s.tally.covered).toBe(covered)
  })
})

describe('configuración: reinicia', () => {
  it('n, parámetros y procedimiento vacían los resultados y conservan el nivel', () => {
    const { c, scheduler } = setup()
    c.setLevel(2)
    runBatch(c, scheduler, 100)
    c.setN(20)
    expect(c.getState().summaries).toHaveLength(0)
    expect(c.getState().levelIndex).toBe(2)
    expect(c.getState().prepared.critical).toMatchObject({ kind: 't', df: 19 })
    runBatch(c, scheduler, 100)
    c.setParam('mu', 3)
    expect(c.getState().summaries).toHaveLength(0)
    expect(c.getState().populationDomain[1]).toBeGreaterThan(8 + 3) // se expandió para μ = 3
    c.setProcedure('z-mean')
    expect(c.getState().prepared.fixedWidth).not.toBeNull()
  })

  it('t con n = 1 no existe: al elegir t se ajusta n a 2 con aviso', () => {
    const { c } = setup()
    c.setProcedure('z-mean')
    c.setN(1)
    expect(c.getState().config.n).toBe(1)
    c.setProcedure('t-mean')
    expect(c.getState().config.n).toBe(2)
    expect(c.getState().sampleSizeNotice).toMatch(/al menos 2/)
  })

  it('Reiniciar: B = 0, conserva configuración y nivel; el valor verdadero sigue como estaba', () => {
    const { c, scheduler } = setup()
    c.setShowTrueValue(false)
    c.setLevel(0)
    runBatch(c, scheduler, 50)
    c.reset()
    const s = c.getState()
    expect(s.summaries).toHaveLength(0)
    expect(s.tally).toEqual({ covered: 0, widthSum: 0 })
    expect(s.levelIndex).toBe(0)
    expect(s.showTrueValue).toBe(false)
  })

  it('límite de intervalos', () => {
    const { c, scheduler } = setup({ maxIntervals: 150 })
    runBatch(c, scheduler, 1000)
    expect(c.getState().summaries).toHaveLength(150)
    expect(c.getState().limitReached).toBe(true)
  })
})

describe('fórmulas', () => {
  it('t con números en coma decimal y el intervalo resultante', () => {
    const prepared = tMeanUnknownSigma.prepare({ mu: 0, sigma: 2 }, 10, 0.05)
    const stats = { mean: 0.41, variance: 1.93 ** 2 }
    const tex = intervalTex(prepared, stats, 2)
    expect(tex).toContain('t_{9;\\,0{,}975}')
    expect(tex).toContain('0{,}41 \\pm 2{,}262')
    expect(tex).toContain('\\frac{1{,}93}{\\sqrt{10}}')
    const { lower, upper } = prepared.compute(stats)
    expect(lower).toBeCloseTo(-0.9706, 3)
    expect(upper).toBeCloseTo(1.7906, 3)
    expect(tex).toContain('\\left[-0{,}9706;\\ 1{,}791\\right]')
    expect(intervalTex(prepared, null, 2)).toContain('\\text{—}')
  })
})

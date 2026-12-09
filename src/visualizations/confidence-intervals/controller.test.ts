import { describe, expect, it } from 'vitest'
import { createManualClock } from '../../components/animation/clock'
import { createManualScheduler } from '../../components/animation/scheduler'
import { PHASE_MS } from '../../components/experiment/runner'
import { contains } from '../../core/intervals/coverage'
import { summarizeNormal, tMeanUnknownSigma } from '../../core/intervals/normalProcedures'
import { countingRandom, createSeededRandom } from '../../core/random/seeded'
import { IntervalsController } from './controller'
import { intervalTex } from './formulas'
import {
  displayedReplica,
  displayedSample,
  exactLevel,
  intervalDomain,
  meanWidth,
  stackIntervals,
  varianceAxisFactor,
} from './state'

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
    const tex = intervalTex('t-mean', prepared, stats, 2)
    expect(tex).toContain('t_{9;\\,0{,}975}')
    expect(tex).toContain('0{,}41 \\pm 2{,}262')
    expect(tex).toContain('\\frac{1{,}93}{\\sqrt{10}}')
    const { lower, upper } = prepared.compute(stats)
    expect(lower).toBeCloseTo(-0.9706, 3)
    expect(upper).toBeCloseTo(1.7906, 3)
    expect(tex).toContain('\\left[-0{,}9706;\\ 1{,}791\\right]')
    expect(intervalTex('t-mean', prepared, null, 2)).toContain('\\text{—}')
  })
})

describe('varianza σ² (χ²): eje propio', () => {
  it('factor del eje: percentil 90 del extremo superior al 95 %, acotado a [2, 8]', () => {
    expect(varianceAxisFactor(10)).toBeCloseTo(5.44, 2)
    expect(varianceAxisFactor(2)).toBe(8)
    expect(varianceAxisFactor(500)).toBe(2)
  })

  it('al elegir χ² el eje va desde 0 y no depende del nivel', () => {
    const { c } = setup()
    expect(c.getState().ownIntervalDomain).toBeNull()
    c.setProcedure('chi2-variance')
    const domain = intervalDomain(c.getState())
    expect(domain[0]).toBe(0)
    expect(domain[1]).toBeCloseTo(4 * varianceAxisFactor(10) * 1.04, 10) // σ² = 4
    c.setLevel(3)
    expect(intervalDomain(c.getState())).toEqual(domain)
  })

  it('sólo se expande mientras se cubre σ²; Reiniciar y cambiar de parámetro lo recomponen', () => {
    const { c } = setup()
    c.setProcedure('chi2-variance')
    const at10 = intervalDomain(c.getState())
    c.setN(100) // necesitaría [0, 2σ²]: se conserva el más amplio
    expect(intervalDomain(c.getState())).toEqual(at10)
    c.setN(4) // necesita más: se expande
    expect(intervalDomain(c.getState())[1]).toBeGreaterThan(at10[1])
    c.setN(100)
    c.reset()
    expect(intervalDomain(c.getState())[1]).toBeCloseTo(4 * 2 * 1.04, 10)
    c.setProcedure('t-mean')
    expect(c.getState().ownIntervalDomain).toBeNull()
    expect(intervalDomain(c.getState())).toEqual(c.getState().populationDomain)
  })

  it('n mínimo 2: desde z con n = 1, elegir χ² ajusta n con aviso', () => {
    const { c } = setup()
    c.setProcedure('z-mean')
    c.setN(1)
    c.setProcedure('chi2-variance')
    expect(c.getState().config.n).toBe(2)
    expect(c.getState().sampleSizeNotice).toMatch(/al menos 2/)
  })

  it('lote: estimación s², intervalos asimétricos alrededor de s² y cobertura cercana a 95 %', () => {
    const { c, scheduler } = setup()
    c.setProcedure('chi2-variance')
    runBatch(c, scheduler, 4000)
    const s = c.getState()
    for (const row of stackIntervals(s)) {
      expect(row.lower).toBeLessThan(row.estimate)
      expect(row.upper - row.estimate).toBeGreaterThan(row.estimate - row.lower)
    }
    const rate = s.tally.covered / s.summaries.length
    expect(Math.abs(rate - 0.95)).toBeLessThan(4.5 * Math.sqrt((0.95 * 0.05) / 4000))
  })

  it('fórmula con números', () => {
    const { c, clock } = setup()
    c.setProcedure('chi2-variance')
    c.step()
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    const tex = intervalTex('chi2-variance', s.prepared, s.lastCompleted?.stats ?? null, 2)
    expect(tex).toContain('\\chi^2_{9;\\,0{,}975}')
    expect(tex).toContain('\\chi^2_{9;\\,0{,}025}')
    expect(tex).toContain('{19{,}02}')
    expect(tex).toContain('{2{,}7}')
  })
})

describe('Bernoulli: Wald y Wilson', () => {
  it('cambiar a Bernoulli: p = 0,3, Wald, eje con margen para las masas en 0 y 1', () => {
    const { c } = setup()
    c.setFamily('bernoulli')
    const s = c.getState()
    expect(s.config).toEqual({ model: { family: 'bernoulli', params: { p: 0.3 } }, procedureId: 'wald', n: 10 })
    expect(s.populationDomain[0]).toBeCloseTo(-0.12, 12)
    expect(s.populationDomain[1]).toBeCloseTo(1.12, 12)
    expect(intervalDomain(s)).toEqual(s.populationDomain)
  })

  it('nivel exacto: toggle propio, se calcula con la Binomial y se apaga al cambiar de familia', () => {
    const { c } = setup()
    c.setFamily('bernoulli')
    expect(c.getState().showExactLevel).toBe(false)
    c.setShowExactLevel(true)
    expect(exactLevel(c.getState())).toBeCloseTo(0.8401, 4) // Wald, p = 0,3, n = 10
    c.setProcedure('wilson')
    expect(c.getState().showExactLevel).toBe(true) // se conserva entre Wald y Wilson
    expect(exactLevel(c.getState())).toBeCloseTo(0.9244, 4)
    c.setLevel(3)
    expect(exactLevel(c.getState())).toBeGreaterThan(0.9244)
    c.setFamily('normal')
    expect(c.getState().showExactLevel).toBe(false)
    expect(exactLevel(c.getState())).toBeNull() // z, t y χ² son exactos por construcción
  })

  it('la cobertura simulada se acerca al nivel exacto, no al nominal (Wald, p = 0,1, n = 10)', () => {
    const { c, scheduler } = setup()
    c.setFamily('bernoulli')
    c.setParam('p', 0.1)
    for (let i = 0; i < 5; i++) runBatch(c, scheduler, 1000)
    const s = c.getState()
    const exact = exactLevel(s) as number
    const rate = s.tally.covered / s.summaries.length
    expect(exact).toBeCloseTo(0.6497, 4)
    expect(Math.abs(rate - exact)).toBeLessThan(4.5 * Math.sqrt((exact * (1 - exact)) / 5000))
  })

  it('p = 0: todas las muestras dan k = 0 y todos los intervalos contienen a p', () => {
    const { c, scheduler } = setup()
    c.setFamily('bernoulli')
    c.setParam('p', 0)
    runBatch(c, scheduler, 200)
    const s = c.getState()
    expect(s.tally.covered).toBe(200)
    expect(stackIntervals(s).every((r) => r.lower === 0 && r.upper === 0)).toBe(true)
    expect(exactLevel({ ...s, showExactLevel: true })).toBe(1)
  })

  it('fórmulas con números', () => {
    const { c, clock } = setup()
    c.setFamily('bernoulli')
    c.step()
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    const wald = intervalTex('wald', s.prepared, s.lastCompleted?.stats ?? null, Number.NaN)
    expect(wald).toContain('\\hat{p} \\pm z_{0{,}975}')
    expect(wald).toContain('\\left[')
    c.setProcedure('wilson')
    expect(intervalTex('wilson', c.getState().prepared, null, Number.NaN)).toContain('z = z_{0{,}975} = 1{,}96')
  })
})

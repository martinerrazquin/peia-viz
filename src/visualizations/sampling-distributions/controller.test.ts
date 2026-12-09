import { describe, expect, it } from 'vitest'
import { createManualClock } from '../../components/animation/clock'
import { createManualScheduler } from '../../components/animation/scheduler'
import { countingRandom, createSeededRandom } from '../../core/random/seeded'
import { PHASE_MS } from '../../components/experiment/runner'
import { SamplingController } from './controller'
import { canStartBatch, canStep, displayedEstimate, displayedSample, isRunning } from './state'

const REPLICA_MS = Object.values(PHASE_MS).reduce((a, b) => a + b, 0)

function setup(options: { maxEstimates?: number; seed?: number } = {}) {
  const clock = createManualClock(16)
  const counted = countingRandom(createSeededRandom(options.seed ?? 123))
  const scheduler = createManualScheduler(1)
  const c = new SamplingController({ rng: counted.rng, clock, scheduler, maxEstimates: options.maxEstimates })
  return { c, clock, scheduler, calls: counted.calls }
}

/** Avanza hasta un instante dentro de una fase de la réplica en curso. */
function advanceInto(clock: ReturnType<typeof createManualClock>, msFromStart: number) {
  clock.advance(msFromStart)
}

describe('estado inicial (§2, §9.2)', () => {
  it('Normal μ=0, σ=2, media, n=10, 1×, en reposo, B=0, sin muestra ni estimación, teoría oculta', () => {
    const { c, calls } = setup()
    const s = c.getState()
    expect(s.config).toEqual({ model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'mean', n: 10 })
    expect(s.speed).toBe(1)
    expect(s.mode).toBe('idle')
    expect(s.estimates).toHaveLength(0)
    expect(displayedSample(s)).toHaveLength(0)
    expect(displayedEstimate(s)).toBeNull()
    expect(s.showTheory).toBe(false)
    expect(calls()).toBe(0) // no se precargan datos
  })
})

describe('una muestra', () => {
  it('genera exactamente n observaciones y una estimación: B = 1 al confirmar', () => {
    const { c, clock, calls } = setup()
    c.step()
    expect(calls()).toBe(20) // 10 normales × 2 uniformes
    expect(c.getState().estimates).toHaveLength(0) // todavía no se incorporó
    clock.advance(REPLICA_MS + 50)
    const s = c.getState()
    expect(s.estimates).toHaveLength(1)
    expect(s.lastCompleted?.observations).toHaveLength(10)
    expect(s.mode).toBe('idle')
    const obs = s.lastCompleted?.observations as number[]
    expect(s.estimates[0]).toBeCloseTo(obs.reduce((a, b) => a + b, 0) / 10, 14)
    expect(calls()).toBe(20)
  })

  it('veinte pasos dan B = 20', () => {
    const { c, clock } = setup()
    for (let i = 0; i < 20; i++) {
      c.step()
      clock.advance(REPLICA_MS + 20)
    }
    expect(c.getState().estimates).toHaveLength(20)
  })

  it('durante Play continuo «Una muestra» no hace nada', () => {
    const { c, clock, calls } = setup()
    c.play()
    clock.advance(100)
    const before = calls()
    c.step()
    expect(calls()).toBe(before)
    expect(c.getState().mode).toBe('play')
  })
})

describe('fases y pausa', () => {
  it('recorre sampling → settling → computing → accumulating; la muestra aparece al asentarse', () => {
    const { c, clock } = setup()
    c.step()
    expect(c.getFrame()?.phase).toBe('sampling')
    expect(displayedSample(c.getState())).toHaveLength(0)
    advanceInto(clock, PHASE_MS.sampling + 10)
    expect(c.getState().pending?.phase).toBe('settling')
    expect(displayedSample(c.getState())).toHaveLength(10)
    expect(displayedEstimate(c.getState())).toBeNull()
    advanceInto(clock, PHASE_MS.settling)
    expect(c.getState().pending?.phase).toBe('computing')
    expect(displayedEstimate(c.getState())?.provisional).toBe(true)
    advanceInto(clock, PHASE_MS.computing)
    expect(c.getState().pending?.phase).toBe('accumulating')
  })

  it('pausar en cada fase y reanudar no altera la muestra ni duplica la incorporación', () => {
    for (const offset of [100, PHASE_MS.sampling + 50, PHASE_MS.sampling + PHASE_MS.settling + 50, REPLICA_MS - 50]) {
      const { c, clock, calls } = setup()
      c.step()
      clock.advance(offset)
      c.pause()
      const pendingBefore = c.getState().pending
      const phaseBefore = c.getFrame()
      clock.advance(5000) // el tiempo no avanza en pausa
      expect(c.getState().pending).toBe(pendingBefore)
      expect(c.getFrame()).toEqual(phaseBefore)
      expect(c.getState().estimates).toHaveLength(0) // B no aumenta antes de confirmar
      c.step() // completa la réplica pausada y se detiene
      clock.advance(REPLICA_MS)
      expect(c.getState().estimates).toHaveLength(1)
      expect(c.getState().lastCompleted?.observations).toBe(pendingBefore?.observations)
      expect(c.getState().mode).toBe('idle')
      expect(calls()).toBe(20)
      c.play()
      c.pause()
      c.play()
      c.pause()
      clock.advance(REPLICA_MS * 3)
      expect(c.getState().estimates).toHaveLength(1)
    }
  })

  it('Play encadena réplicas; Pausa y reanudación conservan resultados', () => {
    const { c, clock } = setup()
    c.play()
    clock.advance(REPLICA_MS * 5 + 100)
    const b = c.getState().estimates.length
    expect(b).toBeGreaterThanOrEqual(5)
    c.togglePlay()
    expect(isRunning(c.getState())).toBe(false)
    clock.advance(10_000)
    expect(c.getState().estimates).toHaveLength(b)
    c.togglePlay()
    clock.advance(REPLICA_MS * 2 + 50)
    expect(c.getState().estimates.length).toBeGreaterThan(b)
  })

  it('la velocidad modifica la duración, no los datos', () => {
    const fast = setup({ seed: 9 })
    const slow = setup({ seed: 9 })
    fast.c.setSpeed(2)
    slow.c.setSpeed(0.5)
    fast.c.step()
    slow.c.step()
    fast.clock.advance(REPLICA_MS / 2 + 30)
    expect(fast.c.getState().estimates).toHaveLength(1)
    slow.clock.advance(REPLICA_MS / 2 + 30)
    expect(slow.c.getState().estimates).toHaveLength(0)
    slow.clock.advance(REPLICA_MS * 2)
    expect(slow.c.getState().estimates).toEqual(fast.c.getState().estimates)
  })
})

describe('reinicio y cambios de configuración', () => {
  it('Reiniciar durante la animación cancela todo: B = 0 y no reaparecen datos', () => {
    const { c, clock } = setup()
    c.step()
    clock.advance(REPLICA_MS + 20)
    c.play()
    clock.advance(300)
    const runId = c.getState().runId
    c.reset()
    const s = c.getState()
    expect(s.estimates).toHaveLength(0)
    expect(s.pending).toBeNull()
    expect(s.lastCompleted).toBeNull()
    expect(s.mode).toBe('idle')
    expect(s.runId).toBeGreaterThan(runId)
    expect(c.getFrame()).toBeNull()
    clock.advance(REPLICA_MS * 3)
    expect(c.getState().estimates).toHaveLength(0)
    // Conserva configuración, velocidad y teoría.
    expect(s.config.n).toBe(10)
  })

  it('cambiar parámetros durante la animación cancela, vacía y no genera datos', () => {
    const { c, clock, calls } = setup()
    c.setShowTheory(true)
    c.step()
    clock.advance(REPLICA_MS + 20)
    c.play()
    clock.advance(200)
    const before = calls()
    c.setParam('sigma', 3)
    expect(calls()).toBe(before)
    const s = c.getState()
    expect(s.estimates).toHaveLength(0)
    expect(s.pending).toBeNull()
    expect(s.config.model.params).toEqual({ mu: 0, sigma: 3 })
    expect(s.showTheory).toBe(true) // se conserva al cambiar sólo parámetros
    clock.advance(REPLICA_MS * 3)
    expect(c.getState().estimates).toHaveLength(0)
  })

  it('cambiar a un estimador con mínimo 2 ajusta n = 1 → 2 y lo informa; restablece la teoría', () => {
    const { c } = setup()
    c.setN(1)
    c.setShowTheory(true)
    c.setEstimator('variance-corrected')
    const s = c.getState()
    expect(s.config.n).toBe(2)
    expect(s.sampleSizeNotice).toMatch(/n se ajustó a 2/)
    expect(s.showTheory).toBe(false)
    c.setN(1) // no permitido: se ajusta al mínimo
    expect(c.getState().config.n).toBe(2)
  })

  it('cambiar de distribución usa defaults y su primer estimador, conserva n válido', () => {
    const { c } = setup()
    c.setN(25)
    c.setFamily('uniform')
    expect(c.getState().config).toEqual({ model: { family: 'uniform', params: { theta: 5 } }, estimatorId: 'max', n: 25 })
    c.setFamily('exponential')
    expect(c.getState().config.estimatorId).toBe('reciprocal-mean')
  })

  it('velocidad y toggles no alteran B ni los datos', () => {
    const { c, clock } = setup()
    for (let i = 0; i < 3; i++) {
      c.step()
      clock.advance(REPLICA_MS + 20)
    }
    const estimates = c.getState().estimates
    c.setSpeed(2)
    c.setShowTheory(true)
    c.setShowApproximation(true)
    expect(c.getState().estimates).toBe(estimates)
  })

  it('reiniciar no reproduce una serie previa', () => {
    const { c, clock } = setup()
    c.step()
    clock.advance(REPLICA_MS + 20)
    const first = c.getState().estimates[0]
    c.reset()
    c.step()
    clock.advance(REPLICA_MS + 20)
    expect(c.getState().estimates[0]).not.toBe(first)
  })
})

describe('límite de B', () => {
  it('al alcanzar el límite se detiene sin perder resultados', () => {
    const { c, clock } = setup({ maxEstimates: 3 })
    c.play()
    clock.advance(REPLICA_MS * 10)
    const s = c.getState()
    expect(s.estimates).toHaveLength(3)
    expect(s.limitReached).toBe(true)
    expect(s.mode).toBe('idle')
    c.step()
    c.play()
    clock.advance(REPLICA_MS * 2)
    expect(c.getState().estimates).toHaveLength(3)
    c.reset()
    expect(c.getState().limitReached).toBe(false)
  })
})

describe('Bernoulli: clave de retícula por réplica', () => {
  it('acumula k entero alineado con cada estimación', () => {
    const { c, clock } = setup()
    c.setFamily('bernoulli')
    for (let i = 0; i < 5; i++) {
      c.step()
      clock.advance(REPLICA_MS + 20)
    }
    const s = c.getState()
    expect(s.keys).toHaveLength(5)
    s.keys.forEach((k, i) => expect(k / s.config.n).toBeCloseTo(s.estimates[i] as number, 14))
  })
})

describe('toggles de teoría (§5)', () => {
  it('se conservan al cambiar parámetros o n y se restablecen al cambiar distribución o estimador', () => {
    const { c } = setup()
    c.setFamily('bernoulli')
    c.setShowTheory(true)
    c.setShowApproximation(true)
    c.setParam('p', 0.6)
    c.setN(50)
    expect(c.getState().showTheory).toBe(true)
    expect(c.getState().showApproximation).toBe(true)
    c.setFamily('normal')
    expect(c.getState().showTheory).toBe(false)
    expect(c.getState().showApproximation).toBe(false)
    c.setShowTheory(true)
    c.setEstimator('median')
    expect(c.getState().showTheory).toBe(false)
  })

  it('cambiar de objetivo (μ → σ²) recompone el eje del estimador', () => {
    const { c } = setup()
    expect(c.getState().axes.estimatorOwn).toBeNull()
    c.setEstimator('variance-mle')
    expect(c.getState().axes.estimatorOwn?.[0]).toBe(0)
    c.setEstimator('mean')
    expect(c.getState().axes.estimatorOwn).toBeNull()
  })
})

describe('lotes +100 / +1000 (§6, §9.2)', () => {
  /** Completa `k` réplicas individuales con el reloj manual. */
  function stepTimes(c: SamplingController, clock: ReturnType<typeof createManualClock>, k: number) {
    for (let i = 0; i < k; i++) {
      c.step()
      clock.advance(REPLICA_MS + 16)
    }
  }

  it('+100 sobre B = 20 da B = 120 sin perder datos; +1000 agrega 1000', () => {
    const { c, clock, scheduler } = setup()
    stepTimes(c, clock, 20)
    const before = [...c.getState().estimates]
    expect(before).toHaveLength(20)
    c.addBatch(100)
    expect(c.getState().mode).toBe('batch')
    expect(scheduler.flush()).toBeGreaterThan(1) // en varios bloques
    const s = c.getState()
    expect(s.estimates).toHaveLength(120)
    expect(s.estimates.slice(0, 20)).toEqual(before)
    expect(s.mode).toBe('idle')
    expect(s.batch).toBeNull()
    c.addBatch(1000)
    scheduler.flush()
    expect(c.getState().estimates).toHaveLength(1120)
  })

  it('actualiza por bloques y muestra la última muestra completada', () => {
    const { c, scheduler } = setup()
    c.addBatch(100)
    scheduler.runNext()
    const s = c.getState()
    expect(s.estimates.length).toBeGreaterThan(0)
    expect(s.estimates.length).toBeLessThan(100)
    expect(s.batch?.done).toBe(s.estimates.length)
    expect(s.lastCompleted?.observations).toHaveLength(10)
    expect(displayedEstimate(s)?.value).toBe(s.estimates.at(-1))
  })

  it('pausa entre bloques conservando lo completado; reanudar termina el lote y se detiene', () => {
    const { c, scheduler } = setup()
    c.addBatch(100)
    scheduler.runNext()
    const partial = c.getState().estimates.length
    c.pause()
    expect(c.getState().paused).toBe(true)
    expect(scheduler.flush()).toBe(0) // nada corre en pausa
    expect(c.getState().estimates).toHaveLength(partial)
    expect(canStep(c.getState())).toBe(false) // «Una muestra» deshabilitado también en pausa
    expect(canStartBatch(c.getState())).toBe(false)
    c.togglePlay()
    scheduler.flush()
    const s = c.getState()
    expect(s.estimates).toHaveLength(100)
    expect(s.mode).toBe('idle')
    expect(isRunning(s)).toBe(false)
  })

  it('no se inicia un lote con una réplica o un lote activo o pausado', () => {
    const { c, clock, scheduler } = setup()
    c.play()
    advanceInto(clock, 100)
    c.addBatch(100)
    expect(c.getState().batch).toBeNull()
    c.pause()
    c.addBatch(100)
    expect(c.getState().batch).toBeNull()
    c.reset()
    c.addBatch(100)
    c.addBatch(1000)
    expect(c.getState().batch?.requested).toBe(100)
    scheduler.flush()
    expect(c.getState().estimates).toHaveLength(100)
  })

  it('reiniciar o cambiar parámetros durante un lote cancela y deja B = 0, sin datos tardíos', () => {
    const { c, scheduler } = setup()
    c.addBatch(1000)
    scheduler.runNext()
    c.reset()
    scheduler.flush()
    expect(c.getState().estimates).toHaveLength(0)
    c.addBatch(1000)
    scheduler.runNext()
    c.pause()
    c.setParam('sigma', 3)
    c.play() // ya no hay lote: Play arranca ciclos animados, no reanuda el lote viejo
    scheduler.flush()
    expect(c.getState().estimates).toHaveLength(0)
    expect(c.getState().batch).toBeNull()
  })

  it('individual y en lote consumen la fuente igual y producen las mismas estimaciones', () => {
    const a = setup({ seed: 7 })
    stepTimes(a.c, a.clock, 30)
    const b = setup({ seed: 7 })
    b.c.addBatch(100)
    // Se compara sólo lo común: 30 réplicas (el lote hace 100).
    b.scheduler.flush()
    expect(b.c.getState().estimates.slice(0, 30)).toEqual(a.c.getState().estimates)
    expect(a.calls()).toBe(30 * 20)
    expect(b.calls()).toBe(100 * 20)
  })

  it('en retícula (p̂) guarda una clave por estimación', () => {
    const { c, scheduler } = setup()
    c.setFamily('bernoulli')
    c.addBatch(100)
    scheduler.flush()
    const s = c.getState()
    expect(s.keys).toHaveLength(100)
    s.keys.forEach((k, i) => expect(k / s.config.n).toBeCloseTo(s.estimates[i] as number, 12))
  })

  it('la velocidad no afecta los lotes', () => {
    const a = setup({ seed: 3 })
    a.c.addBatch(100)
    a.scheduler.flush()
    const b = setup({ seed: 3 })
    b.c.setSpeed(0.5)
    b.c.addBatch(100)
    b.scheduler.flush()
    expect(b.c.getState().estimates).toEqual(a.c.getState().estimates)
  })

  it('si el lote supera el límite completa sólo las restantes, informa y detiene', () => {
    const { c, scheduler } = setup({ maxEstimates: 150 })
    c.addBatch(100)
    scheduler.flush()
    c.addBatch(100)
    scheduler.flush()
    const s = c.getState()
    expect(s.estimates).toHaveLength(150)
    expect(s.limitReached).toBe(true)
    expect(s.limitNotice).toMatch(/50 de 100/)
    expect(canStartBatch(s)).toBe(false)
    expect(canStep(s)).toBe(false)
    c.reset()
    expect(c.getState().limitReached).toBe(false)
    expect(c.getState().limitNotice).toBeNull()
  })
})

describe('valor verdadero', () => {
  it('visible por defecto; se puede ocultar y se conserva al cambiar configuración', () => {
    const { c } = setup()
    expect(c.getState().showTrueValue).toBe(true)
    c.setShowTrueValue(false)
    c.setN(50)
    c.setFamily('uniform')
    c.reset()
    expect(c.getState().showTrueValue).toBe(false)
  })
})

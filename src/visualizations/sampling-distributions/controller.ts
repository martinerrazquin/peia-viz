/**
 * Controlador de VIS-01: dueño de la semántica estadística del ciclo
 * población → muestra → estimación → acumulación.
 *
 * Vive fuera de React (se suscribe con useSyncExternalStore): los renders y el
 * doble montaje de Strict Mode nunca generan muestras. El azar proviene de una
 * fuente inyectada y sólo se consume al iniciar una réplica.
 */
import type { Family } from '../../core/distributions/registry'
import { estimatorsFor, findEstimator, type EstimatorDefinition } from '../../core/estimators/catalog'
import { browserRandom, type RandomSource } from '../../core/random/random'
import { sampleIID } from '../../core/sampling/sample'
import { type AnimationClock, createRafClock } from '../../components/animation/clock'
import { createBrowserScheduler, type TaskScheduler } from '../../components/animation/scheduler'
import { formatInteger } from '../../core/format/number'
import {
  adjustSampleSize,
  BATCH_BLOCK_BUDGET_MS,
  MAX_ESTIMATES,
  type Phase,
  PHASE_MS,
  PHASES,
  REDUCED_MOTION_PHASE_MS,
  type Speed,
} from './config'
import {
  axesFor,
  type Config,
  createInitialState,
  defaultModel,
  type FrameState,
  type Replica,
  type SamplingState,
} from './state'

export interface ControllerOptions {
  rng?: RandomSource
  clock?: AnimationClock
  scheduler?: TaskScheduler
  reducedMotion?: boolean
  maxEstimates?: number
}

/** Ticks largos (pestaña en segundo plano) no hacen saltar la animación. */
const MAX_TICK_MS = 100

export class SamplingController {
  private state: SamplingState
  private frame: FrameState | null = null
  private elapsed = 0
  private readonly listeners = new Set<() => void>()
  private readonly frameListeners = new Set<() => void>()
  private readonly rng: RandomSource
  private readonly clock: AnimationClock
  private readonly scheduler: TaskScheduler
  private readonly maxEstimates: number

  constructor(options: ControllerOptions = {}) {
    this.rng = options.rng ?? browserRandom
    this.clock = options.clock ?? createRafClock()
    this.scheduler = options.scheduler ?? createBrowserScheduler()
    this.maxEstimates = options.maxEstimates ?? MAX_ESTIMATES
    this.state = createInitialState(options.reducedMotion ?? false)
  }

  // ---------- Suscripción ----------

  getState = (): SamplingState => this.state
  getFrame = (): FrameState | null => this.frame

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  subscribeFrame = (listener: () => void): (() => void) => {
    this.frameListeners.add(listener)
    return () => this.frameListeners.delete(listener)
  }

  /** Libera el reloj (al desmontar la vista). */
  dispose(): void {
    this.clock.stop()
    this.scheduler.cancel()
  }

  // ---------- Ejecución ----------

  /** «Una muestra»: completa una réplica y se detiene. */
  step = (): void => {
    const s = this.state
    if (s.limitReached || (s.mode === 'play' && !s.paused)) return
    if (s.pending) {
      // Réplica pausada: se completa (sin descartarla ni generar otra) y se detiene.
      this.update({ mode: 'step', paused: false })
      this.startClock()
      return
    }
    if (s.mode !== 'idle') return
    this.update({ mode: 'step', paused: false })
    this.startReplica()
  }

  /** Play: inicia o reanuda ciclos continuos; si hay un lote pausado, lo termina y se detiene. */
  play = (): void => {
    const s = this.state
    if (s.mode === 'batch') {
      if (!s.paused) return
      this.update({ paused: false })
      this.scheduleBlock()
      return
    }
    if (s.limitReached || (s.mode === 'play' && !s.paused)) return
    this.update({ mode: 'play', paused: false })
    if (s.pending) this.startClock()
    else this.startReplica()
  }

  /** Pausa: congela la fase y el tiempo de animación. */
  pause = (): void => {
    const s = this.state
    if (s.mode === 'idle' || s.paused) return
    this.clock.stop()
    // En un lote, se detiene entre bloques: lo ya incorporado se conserva.
    this.scheduler.cancel()
    this.update({ paused: true })
  }

  togglePlay = (): void => {
    const s = this.state
    if (s.mode !== 'idle' && !s.paused) this.pause()
    else this.play()
  }

  /** Reiniciar: borra resultados (B = 0) y recompone ejes; conserva la configuración. */
  reset = (): void => {
    this.cancel()
    const s = this.state
    this.update({
      ...this.emptyResults(),
      axes: axesFor(null, s.config, true),
    })
  }

  /**
   * +100 / +1000: agrega réplicas sin animación individual, en bloques que
   * ceden el control al navegador. Sólo desde reposo. No depende de la velocidad.
   */
  addBatch = (count: number): void => {
    const s = this.state
    if (s.mode !== 'idle' || s.pending || s.batch || s.limitReached || count <= 0) return
    const total = Math.min(count, this.maxEstimates - s.estimates.length)
    this.update({ mode: 'batch', paused: false, batch: { requested: count, total, done: 0 }, limitNotice: null })
    this.scheduleBlock()
  }

  // ---------- Configuración ----------

  setSpeed = (speed: Speed): void => {
    this.update({ speed })
  }

  setShowTheory = (show: boolean): void => {
    this.update({ showTheory: show })
  }

  setShowApproximation = (show: boolean): void => {
    this.update({ showApproximation: show })
  }

  setShowTrueValue = (show: boolean): void => {
    this.update({ showTrueValue: show })
  }

  setReducedMotion = (reducedMotion: boolean): void => {
    this.update({ reducedMotion })
  }

  setParam = (id: string, value: number): void => {
    const { model } = this.state.config
    if (!(id in model.params)) return
    const params = { ...model.params, [id]: value }
    this.applyConfig({ ...this.state.config, model: { ...model, params } as typeof model }, false, null)
  }

  setN = (n: number): void => {
    const estimator = this.estimator()
    const valid = adjustSampleSize(n, estimator.minN)
    this.applyConfig({ ...this.state.config, n: valid }, false, null)
  }

  setEstimator = (estimatorId: string): void => {
    const { config } = this.state
    if (estimatorId === config.estimatorId) return
    const estimator = findEstimator(config.model.family, estimatorId)
    const { n, notice } = this.adjustN(config.n, estimator)
    this.applyConfig({ ...config, estimatorId, n }, true, notice)
  }

  setFamily = (family: Family): void => {
    const { config } = this.state
    if (family === config.model.family) return
    const estimator = estimatorsFor(family)[0] as EstimatorDefinition
    const { n, notice } = this.adjustN(config.n, estimator)
    this.applyConfig({ model: defaultModel(family), estimatorId: estimator.id, n }, true, notice)
  }

  // ---------- Interno ----------

  private estimator(): EstimatorDefinition {
    const { config } = this.state
    return findEstimator(config.model.family, config.estimatorId)
  }

  private adjustN(n: number, estimator: EstimatorDefinition): { n: number; notice: string | null } {
    if (n >= estimator.minN) return { n, notice: null }
    const adjusted = adjustSampleSize(n, estimator.minN)
    return {
      n: adjusted,
      notice: `n se ajustó a ${adjusted}: este estimador requiere al menos ${estimator.minN} observaciones.`,
    }
  }

  /** Cambia la configuración: cancela la ejecución y vacía todo resultado (sin generar muestras). */
  private applyConfig(config: Config, resetToggles: boolean, notice: string | null): void {
    this.cancel()
    const s = this.state
    this.update({
      ...this.emptyResults(),
      config,
      axes: axesFor(s.axes, config),
      showTheory: resetToggles ? false : s.showTheory,
      showApproximation: resetToggles ? false : s.showApproximation,
      sampleSizeNotice: notice,
    })
  }

  private emptyResults(): Partial<SamplingState> {
    return {
      runId: this.state.runId + 1,
      estimates: [],
      keys: [],
      lastCompleted: null,
      pending: null,
      mode: 'idle',
      paused: false,
      batch: null,
      limitNotice: null,
      limitReached: false,
    }
  }

  private cancel(): void {
    this.clock.stop()
    this.scheduler.cancel()
    this.elapsed = 0
    this.setFrame(null)
  }

  /** Una réplica: exactamente n observaciones iid y UNA estimación calculada con todas. */
  private drawReplica(estimator: EstimatorDefinition): Replica {
    const { config } = this.state
    const observations = sampleIID(config.model, config.n, this.rng)
    const estimate = estimator.estimate(observations)
    const key = estimator.lattice ? estimator.lattice.key(observations) : null
    return { observations, estimate, key }
  }

  private scheduleBlock(): void {
    this.scheduler.schedule(this.runBlock)
  }

  /** Un bloque del lote: réplicas hasta agotar el presupuesto de tiempo; luego cede el control. */
  private runBlock = (): void => {
    const s = this.state
    const batch = s.batch
    if (s.mode !== 'batch' || s.paused || !batch) return
    const runId = s.runId
    const estimator = this.estimator()
    const start = this.scheduler.now()
    const newEstimates: number[] = []
    const newKeys: number[] = []
    let last: Replica | null = null
    let done = batch.done
    while (done < batch.total) {
      last = this.drawReplica(estimator)
      newEstimates.push(last.estimate)
      if (last.key !== null) newKeys.push(last.key)
      done++
      if (this.scheduler.now() - start >= BATCH_BLOCK_BUDGET_MS) break
    }
    if (this.state.runId !== runId) return // configuración cambiada: se descarta
    const estimates = s.estimates.concat(newEstimates)
    const keys = newKeys.length > 0 ? s.keys.concat(newKeys) : s.keys
    const finished = done >= batch.total
    const limitReached = estimates.length >= this.maxEstimates
    const shortfall = finished && batch.total < batch.requested
    this.update({
      estimates,
      keys,
      lastCompleted: last ?? s.lastCompleted,
      batch: finished ? null : { ...batch, done },
      mode: finished ? 'idle' : 'batch',
      limitReached,
      limitNotice: shortfall
        ? `Se agregaron ${formatInteger(batch.total)} de ${formatInteger(batch.requested)} muestras: se alcanzó el límite.`
        : null,
    })
    if (!finished) this.scheduleBlock()
  }

  private startReplica(): void {
    const { observations, estimate, key } = this.drawReplica(this.estimator())
    this.elapsed = 0
    this.update({ pending: { observations, estimate, key, phase: 'sampling' } })
    this.setFrame({ phase: 'sampling', progress: 0 })
    this.startClock()
  }

  private startClock(): void {
    this.clock.start(this.tick)
  }

  private durations(): Record<Phase, number> {
    return this.state.reducedMotion ? REDUCED_MOTION_PHASE_MS : PHASE_MS
  }

  /** Avanza la animación `dtMs` milisegundos reales (escalados por la velocidad). */
  private tick = (dtMs: number): void => {
    const s = this.state
    const pending = s.pending
    if (!pending || s.paused) {
      this.clock.stop()
      return
    }
    const durations = this.durations()
    let remaining = Math.min(dtMs, MAX_TICK_MS) * s.speed
    let phase = pending.phase
    let elapsed = this.elapsed
    for (;;) {
      const left = durations[phase] - elapsed
      if (remaining < left) {
        elapsed += remaining
        break
      }
      remaining -= left
      const next = PHASES[PHASES.indexOf(phase) + 1]
      if (!next) {
        this.commit()
        return
      }
      phase = next
      elapsed = 0
    }
    this.elapsed = elapsed
    if (phase !== pending.phase) this.update({ pending: { ...pending, phase } })
    this.setFrame({ phase, progress: elapsed / durations[phase] })
  }

  /** Incorpora la réplica en curso: exactamente una estimación, B aumenta una vez. */
  private commit(): void {
    const s = this.state
    const pending = s.pending
    if (!pending) return
    const estimates = [...s.estimates, pending.estimate]
    const keys = pending.key === null ? s.keys : [...s.keys, pending.key]
    const limitReached = estimates.length >= this.maxEstimates
    const keepPlaying = s.mode === 'play' && !limitReached
    this.elapsed = 0
    this.setFrame(null)
    this.update({
      estimates,
      keys,
      lastCompleted: { observations: pending.observations, estimate: pending.estimate, key: pending.key },
      pending: null,
      mode: keepPlaying ? 'play' : 'idle',
      limitReached,
    })
    if (keepPlaying) this.startReplica()
    else this.clock.stop()
  }

  private update(partial: Partial<SamplingState>): void {
    this.state = { ...this.state, ...partial }
    for (const l of this.listeners) l()
  }

  private setFrame(frame: FrameState | null): void {
    this.frame = frame
    for (const l of this.frameListeners) l()
  }
}

/**
 * Controlador de VIS-02: población → muestra → intervalo → pila y cobertura.
 * La ejecución (fases, pausa, lotes, límite) la resuelve el motor de réplicas
 * compartido; acá vive la semántica de los intervalos.
 *
 * Vive fuera de React (se suscribe con useSyncExternalStore). El azar sólo se
 * consume al iniciar una réplica; cambiar el nivel no consume azar.
 */
import type { AnimationClock } from '../../components/animation/clock'
import type { TaskScheduler } from '../../components/animation/scheduler'
import { adjustSampleSize } from '../../components/experiment/sampleSizes'
import { type FrameState, ReplicaRunner, type RunState, type Speed } from '../../components/experiment/runner'
import { type IntervalFamily, proceduresFor } from '../../core/intervals/catalog'
import { addToTally, EMPTY_TALLY } from '../../core/intervals/accumulation'
import { CONFIDENCE_LEVELS } from '../../core/intervals/levels'
import { browserRandom, type RandomSource } from '../../core/random/random'
import { sampleIID } from '../../core/sampling/sample'
import { MAX_INTERVALS, OFFERED_PROCEDURES, PARAMETER_LIMITS } from './config'
import {
  type Config,
  createInitialState,
  defaultModel,
  type IntervalsState,
  parameterOf,
  ownIntervalDomainFor,
  populationDomainFor,
  prepare,
  procedureOf,
  type Replica,
} from './state'

export interface ControllerOptions {
  rng?: RandomSource
  clock?: AnimationClock
  scheduler?: TaskScheduler
  reducedMotion?: boolean
  maxIntervals?: number
}

export class IntervalsController {
  private state: IntervalsState
  private readonly listeners = new Set<() => void>()
  private readonly rng: RandomSource
  private readonly runner: ReplicaRunner<Replica>

  constructor(options: ControllerOptions = {}) {
    this.rng = options.rng ?? browserRandom
    this.runner = new ReplicaRunner<Replica>(
      {
        draw: () => this.drawReplica(),
        completedCount: () => this.state.summaries.length,
        apply: (run, completed) => this.applyRun(run, completed),
      },
      {
        clock: options.clock,
        scheduler: options.scheduler,
        maxResults: options.maxIntervals ?? MAX_INTERVALS,
        reducedMotion: options.reducedMotion,
      },
    )
    this.state = createInitialState(this.runner.state)
  }

  // ---------- Suscripción ----------

  getState = (): IntervalsState => this.state
  getFrame = (): FrameState | null => this.runner.getFrame()

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  subscribeFrame = (listener: () => void): (() => void) => this.runner.subscribeFrame(listener)

  dispose(): void {
    this.runner.dispose()
  }

  // ---------- Ejecución (motor compartido) ----------

  step = (): void => this.runner.step()
  play = (): void => this.runner.play()
  pause = (): void => this.runner.pause()
  togglePlay = (): void => this.runner.togglePlay()
  addBatch = (count: number): void => this.runner.addBatch(count)
  setSpeed = (speed: Speed): void => this.runner.setSpeed(speed)
  setReducedMotion = (reducedMotion: boolean): void => this.runner.setReducedMotion(reducedMotion)

  /** Reiniciar: B = 0 y ejes recompuestos; conserva configuración y nivel. */
  reset = (): void => {
    const run = this.runner.cancel()
    const { config } = this.state
    this.update({
      ...run,
      ...emptyResults(),
      populationDomain: populationDomainFor(config.model, null),
      ownIntervalDomain: ownIntervalDomainFor(config),
    })
  }

  // ---------- Nivel (recalcula, no reinicia) ----------

  /**
   * Cambia 1 − α: recalcula todos los intervalos sobre las mismas muestras.
   * No cancela la ejecución en curso: la réplica pendiente guarda sólo sus
   * estadísticos y su intervalo se calcula con el nivel vigente.
   */
  setLevel = (index: number): void => {
    if (index === this.state.levelIndex || !CONFIDENCE_LEVELS[index]) return
    const { config, summaries } = this.state
    const prepared = prepare(config, index)
    const tally = addToTally(EMPTY_TALLY, prepared.compute, summaries, parameterOf(config))
    this.update({ levelIndex: index, prepared, tally })
  }

  setShowTrueValue = (show: boolean): void => {
    this.update({ showTrueValue: show })
  }

  setShowExactLevel = (show: boolean): void => {
    this.update({ showExactLevel: show })
  }

  // ---------- Configuración (reinicia) ----------

  setParam = (id: string, value: number): void => {
    const { model } = this.state.config
    if (!(id in model.params)) return
    const limits = PARAMETER_LIMITS[id]
    const clamped = limits ? Math.min(limits.max, Math.max(limits.min, value)) : value
    const params = { ...model.params, [id]: clamped }
    this.applyConfig({ ...this.state.config, model: { ...model, params } as typeof model }, null)
  }

  setN = (n: number): void => {
    const valid = adjustSampleSize(n, procedureOf(this.state.config).minN)
    this.applyConfig({ ...this.state.config, n: valid }, null)
  }

  setProcedure = (procedureId: string): void => {
    const { config } = this.state
    if (procedureId === config.procedureId) return
    this.applyAdjusted({ ...config, procedureId }, false)
  }

  /** Otra familia: su modelo por defecto y su primer procedimiento; apaga el nivel exacto. */
  setFamily = (family: IntervalFamily): void => {
    const { config } = this.state
    if (family === config.model.family) return
    const procedure = proceduresFor(family).find((p) => OFFERED_PROCEDURES.has(p.id))
    if (!procedure) return
    this.applyAdjusted({ model: defaultModel(family), procedureId: procedure.id, n: config.n }, true)
  }

  // ---------- Interno ----------

  /** Una réplica: n observaciones iid y sus estadísticos suficientes. */
  private drawReplica(): Replica {
    const { config } = this.state
    const procedure = procedureOf(config)
    const observations = sampleIID(config.model, config.n, this.rng)
    const stats = procedure.summarize(observations)
    return { observations, stats, estimate: procedure.estimate(stats) }
  }

  private applyRun(run: RunState<Replica>, completed: readonly Replica[]): void {
    const last = completed.at(-1)
    if (!last) {
      this.update(run)
      return
    }
    const s = this.state
    const added = completed.map((r) => r.stats)
    this.update({
      ...run,
      summaries: s.summaries.concat(added),
      tally: addToTally(s.tally, s.prepared.compute, added, parameterOf(s.config)),
      lastCompleted: last,
    })
  }

  /** Aplica una configuración ajustando n al mínimo del procedimiento, con aviso si cambió. */
  private applyAdjusted(next: Config, resetToggles: boolean): void {
    const { minN } = procedureOf(next)
    if (next.n >= minN) {
      this.applyConfig(next, null, resetToggles)
      return
    }
    const n = adjustSampleSize(next.n, minN)
    this.applyConfig(
      { ...next, n },
      `n se ajustó a ${n}: este procedimiento requiere al menos ${minN} observaciones.`,
      resetToggles,
    )
  }

  /** Cambia la configuración: cancela la ejecución y vacía los resultados (sin generar muestras). */
  private applyConfig(config: Config, notice: string | null, resetToggles = false): void {
    const run = this.runner.cancel()
    const s = this.state
    const sameFamily = s.config.model.family === config.model.family
    this.update({
      ...run,
      ...emptyResults(),
      config,
      prepared: prepare(config, s.levelIndex),
      populationDomain: populationDomainFor(config.model, sameFamily ? s.populationDomain : null),
      ownIntervalDomain: ownIntervalDomainFor(config),
      sampleSizeNotice: notice,
      showExactLevel: resetToggles ? false : s.showExactLevel,
    })
  }

  private update(partial: Partial<IntervalsState>): void {
    this.state = { ...this.state, ...partial }
    for (const l of this.listeners) l()
  }
}

function emptyResults(): Pick<IntervalsState, 'summaries' | 'tally' | 'lastCompleted'> {
  return { summaries: [], tally: EMPTY_TALLY, lastCompleted: null }
}

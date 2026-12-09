/**
 * Controlador de VIS-03: dos poblaciones → dos muestras → intervalo para la
 * diferencia → pila y cobertura. Misma mecánica que VIS-02: el motor de
 * réplicas resuelve la ejecución; cambiar el nivel recalcula sin consumir azar.
 */
import type { AnimationClock } from '../../components/animation/clock'
import type { TaskScheduler } from '../../components/animation/scheduler'
import { type FrameState, ReplicaRunner, type RunState, type Speed } from '../../components/experiment/runner'
import { adjustSampleSize } from '../../components/experiment/sampleSizes'
import type { PopulationModel } from '../../core/distributions/registry'
import { addToTally, EMPTY_TALLY } from '../../core/intervals/accumulation'
import { CONFIDENCE_LEVELS } from '../../core/intervals/levels'
import type { TwoSampleFamily } from '../../core/intervals/twoSampleProcedures'
import { browserRandom, type RandomSource } from '../../core/random/random'
import { sampleIID } from '../../core/sampling/sample'
import { MAX_INTERVALS, PARAMETER_LIMITS } from './config'
import {
  type Config,
  createInitialState,
  defaultConfig,
  differenceDomainFor,
  differenceOf,
  type PopulationIndex,
  populationDomainFor,
  prepare,
  procedureOf,
  type Replica,
  type TwoSampleState,
} from './state'

export interface ControllerOptions {
  rng?: RandomSource
  clock?: AnimationClock
  scheduler?: TaskScheduler
  reducedMotion?: boolean
  maxIntervals?: number
}

export class TwoSampleController {
  private state: TwoSampleState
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

  getState = (): TwoSampleState => this.state
  getFrame = (): FrameState | null => this.runner.getFrame()

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  subscribeFrame = (listener: () => void): (() => void) => this.runner.subscribeFrame(listener)

  dispose(): void {
    this.runner.dispose()
  }

  // ---------- Ejecución ----------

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
      populationDomain: populationDomainFor(config, null),
      differenceDomain: differenceDomainFor(config),
    })
  }

  // ---------- Nivel y vista (no reinician) ----------

  setLevel = (index: number): void => {
    if (index === this.state.levelIndex || !CONFIDENCE_LEVELS[index]) return
    const { config, summaries } = this.state
    const prepared = prepare(config, index)
    const tally = addToTally(EMPTY_TALLY, prepared.compute, summaries, differenceOf(config))
    this.update({ levelIndex: index, prepared, tally })
  }

  setShowTrueValue = (show: boolean): void => this.update({ showTrueValue: show })
  setShowExactLevel = (show: boolean): void => this.update({ showExactLevel: show })

  // ---------- Configuración (reinicia) ----------

  setParam = (population: PopulationIndex, id: string, value: number): void => {
    const { config } = this.state
    const model = config.models[population]
    if (!(id in model.params)) return
    const limits = PARAMETER_LIMITS[id]
    const clamped = limits ? Math.min(limits.max, Math.max(limits.min, value)) : value
    const next = { ...model, params: { ...model.params, [id]: clamped } } as PopulationModel
    const models: Config['models'] = population === 0 ? [next, config.models[1]] : [config.models[0], next]
    this.applyConfig({ ...config, models }, null)
  }

  setN = (population: PopulationIndex, n: number): void => {
    const { config } = this.state
    const valid = adjustSampleSize(n, procedureOf(config).minN)
    const sizes: Config['sizes'] = population === 0 ? [valid, config.sizes[1]] : [config.sizes[0], valid]
    this.applyConfig({ ...config, sizes }, null)
  }

  setProcedure = (procedureId: string): void => {
    const { config } = this.state
    if (procedureId === config.procedureId) return
    this.applyAdjusted({ ...config, procedureId }, false)
  }

  /** Otra familia: sus modelos por defecto y su primer procedimiento; conserva los n y apaga el nivel exacto. */
  setFamily = (family: TwoSampleFamily): void => {
    const { config } = this.state
    if (family === config.family) return
    this.applyAdjusted({ ...defaultConfig(family), sizes: config.sizes }, true)
  }

  // ---------- Interno ----------

  private drawReplica(): Replica {
    const { config } = this.state
    const procedure = procedureOf(config)
    const sample1 = sampleIID(config.models[0], config.sizes[0], this.rng)
    const sample2 = sampleIID(config.models[1], config.sizes[1], this.rng)
    const stats = procedure.summarize(sample1, sample2)
    return { observations: [sample1, sample2], stats, estimate: procedure.estimate(stats) }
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
      tally: addToTally(s.tally, s.prepared.compute, added, differenceOf(s.config)),
      lastCompleted: last,
    })
  }

  /** Ajusta n₁ y n₂ al mínimo del procedimiento, con aviso si alguno cambió. */
  private applyAdjusted(next: Config, resetToggles: boolean): void {
    const { minN } = procedureOf(next)
    const sizes: Config['sizes'] = [adjustSampleSize(next.sizes[0], minN), adjustSampleSize(next.sizes[1], minN)]
    const changed = sizes[0] !== next.sizes[0] || sizes[1] !== next.sizes[1]
    this.applyConfig(
      { ...next, sizes },
      changed ? `Los tamaños se ajustaron: este procedimiento requiere al menos ${minN} observaciones por muestra.` : null,
      resetToggles,
    )
  }

  private applyConfig(config: Config, notice: string | null, resetToggles = false): void {
    const run = this.runner.cancel()
    const s = this.state
    const sameFamily = s.config.family === config.family
    this.update({
      ...run,
      ...emptyResults(),
      config,
      prepared: prepare(config, s.levelIndex),
      populationDomain: populationDomainFor(config, sameFamily ? s.populationDomain : null),
      differenceDomain: differenceDomainFor(config),
      sampleSizeNotice: notice,
      showExactLevel: resetToggles ? false : s.showExactLevel,
    })
  }

  private update(partial: Partial<TwoSampleState>): void {
    this.state = { ...this.state, ...partial }
    for (const l of this.listeners) l()
  }
}

function emptyResults(): Pick<TwoSampleState, 'summaries' | 'tally' | 'lastCompleted'> {
  return { summaries: [], tally: EMPTY_TALLY, lastCompleted: null }
}

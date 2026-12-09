/**
 * Controlador de VIS-05: dos poblaciones → dos muestras → estadístico →
 * histograma y barra de rechazos. El motor de réplicas resuelve la
 * ejecución; cambiar α, H₁ o Δ₀ recalcula sin consumir azar.
 */
import type { AnimationClock } from '../../components/animation/clock'
import type { TaskScheduler } from '../../components/animation/scheduler'
import { type FrameState, ReplicaRunner, type RunState, type Speed } from '../../components/experiment/runner'
import { adjustSampleSize } from '../../components/experiment/sampleSizes'
import type { PopulationModel } from '../../core/distributions/registry'
import type { TwoSampleTestFamily } from '../../core/hypothesis/twoSampleTests'
import type { Alternative } from '../../core/hypothesis/types'
import { CONFIDENCE_LEVELS } from '../../core/intervals/levels'
import { browserRandom, type RandomSource } from '../../core/random/random'
import { sampleIID } from '../../core/sampling/sample'
import { MAX_TESTS, NULL_DIFFERENCE, OFFERED_FAMILIES, PARAMETER_LIMITS } from './config'
import {
  type Config,
  createInitialState,
  defaultConfig,
  defaultSettings,
  emptyResults,
  evaluate,
  type PopulationIndex,
  populationDomainFor,
  prepare,
  type Replica,
  type Settings,
  statisticDomainFor,
  testOf,
  type TwoSampleTestsState,
} from './state'

export interface ControllerOptions {
  rng?: RandomSource
  clock?: AnimationClock
  scheduler?: TaskScheduler
  reducedMotion?: boolean
  maxTests?: number
}

export class TwoSampleTestsController {
  private state: TwoSampleTestsState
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
        maxResults: options.maxTests ?? MAX_TESTS,
        reducedMotion: options.reducedMotion,
      },
    )
    this.state = createInitialState(this.runner.state)
  }

  getState = (): TwoSampleTestsState => this.state
  getFrame = (): FrameState | null => this.runner.getFrame()

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  subscribeFrame = (listener: () => void): (() => void) => this.runner.subscribeFrame(listener)

  dispose(): void {
    this.runner.dispose()
  }

  step = (): void => this.runner.step()
  play = (): void => this.runner.play()
  pause = (): void => this.runner.pause()
  togglePlay = (): void => this.runner.togglePlay()
  addBatch = (count: number): void => this.runner.addBatch(count)
  setSpeed = (speed: Speed): void => this.runner.setSpeed(speed)
  setReducedMotion = (reducedMotion: boolean): void => this.runner.setReducedMotion(reducedMotion)

  reset = (): void => {
    const run = this.runner.cancel()
    const { config, settings } = this.state
    this.update({
      ...run,
      ...emptyResults(),
      populationDomain: populationDomainFor(config, null),
      statisticDomain: statisticDomainFor(config, settings),
    })
  }

  // ---------- Ajustes del test (recalculan, no reinician) ----------

  setAlpha = (index: number): void => {
    if (index === this.state.settings.alphaIndex || !CONFIDENCE_LEVELS[index]) return
    this.applySettings({ ...this.state.settings, alphaIndex: index })
  }

  setAlternative = (alternative: Alternative): void => {
    if (alternative === this.state.settings.alternative) return
    this.applySettings({ ...this.state.settings, alternative })
  }

  /** Δ₀ (sólo Welch). */
  setNullValue = (value: number): void => {
    if (!testOf(this.state.config).hasNullValue) return
    const clamped = Math.min(NULL_DIFFERENCE.max, Math.max(NULL_DIFFERENCE.min, value))
    if (clamped === this.state.settings.nullValue) return
    this.applySettings({ ...this.state.settings, nullValue: clamped })
  }

  setShowExactProbability = (show: boolean): void => this.update({ showExactProbability: show })

  // ---------- Configuración (reinicia) ----------

  setParam = (population: PopulationIndex, id: string, value: number): void => {
    const { config } = this.state
    const model = config.models[population]
    if (!(id in model.params)) return
    const limits = PARAMETER_LIMITS[id]
    const clamped = limits ? Math.min(limits.max, Math.max(limits.min, value)) : value
    const next = { ...model, params: { ...model.params, [id]: clamped } } as PopulationModel
    const models: Config['models'] = population === 0 ? [next, config.models[1]] : [config.models[0], next]
    this.applyConfig({ ...config, models }, this.state.settings, null)
  }

  setN = (population: PopulationIndex, n: number): void => {
    const { config } = this.state
    const valid = adjustSampleSize(n, testOf(config).minN)
    const sizes: Config['sizes'] = population === 0 ? [valid, config.sizes[1]] : [config.sizes[0], valid]
    this.applyConfig({ ...config, sizes }, this.state.settings, null)
  }

  /** Otra familia: sus modelos por defecto; conserva n₁, n₂ (ajustados al mínimo), α y H₁; Δ₀ vuelve a 0. */
  setFamily = (family: TwoSampleTestFamily): void => {
    const { config, settings } = this.state
    if (family === config.family || !OFFERED_FAMILIES.includes(family)) return
    const next: Config = { ...defaultConfig(family), sizes: config.sizes }
    const { minN } = testOf(next)
    const sizes: Config['sizes'] = [adjustSampleSize(next.sizes[0], minN), adjustSampleSize(next.sizes[1], minN)]
    const changed = sizes[0] !== next.sizes[0] || sizes[1] !== next.sizes[1]
    this.applyConfig(
      { ...next, sizes },
      { ...defaultSettings(), alphaIndex: settings.alphaIndex, alternative: settings.alternative },
      changed ? `Los tamaños se ajustaron: este test requiere al menos ${minN} observaciones por muestra.` : null,
      true,
    )
  }

  // ---------- Interno ----------

  private drawReplica(): Replica {
    const { config } = this.state
    const sample1 = sampleIID(config.models[0], config.sizes[0], this.rng)
    const sample2 = sampleIID(config.models[1], config.sizes[1], this.rng)
    return { observations: [sample1, sample2], stats: testOf(config).summarize(sample1, sample2) }
  }

  private applyRun(run: RunState<Replica>, completed: readonly Replica[]): void {
    const last = completed.at(-1)
    if (!last) {
      this.update(run)
      return
    }
    const s = this.state
    const added = completed.map((r) => r.stats)
    const { statistics, decisions, rejected } = evaluate(s.prepared, added)
    this.update({
      ...run,
      summaries: s.summaries.concat(added),
      statistics: s.statistics.concat(statistics),
      decisions: s.decisions.concat(decisions),
      rejected: s.rejected + rejected,
      lastCompleted: last,
    })
  }

  private applySettings(settings: Settings): void {
    const { config, summaries } = this.state
    const prepared = prepare(config, settings)
    this.update({ settings, prepared, ...evaluate(prepared, summaries), statisticDomain: statisticDomainFor(config, settings) })
  }

  private applyConfig(config: Config, settings: Settings, notice: string | null, resetToggles = false): void {
    const run = this.runner.cancel()
    const s = this.state
    const sameFamily = s.config.family === config.family
    this.update({
      ...run,
      ...emptyResults(),
      config,
      settings,
      prepared: prepare(config, settings),
      populationDomain: populationDomainFor(config, sameFamily ? s.populationDomain : null),
      statisticDomain: statisticDomainFor(config, settings),
      sampleSizeNotice: notice,
      showExactProbability: resetToggles ? false : s.showExactProbability,
    })
  }

  private update(partial: Partial<TwoSampleTestsState>): void {
    this.state = { ...this.state, ...partial }
    for (const l of this.listeners) l()
  }
}

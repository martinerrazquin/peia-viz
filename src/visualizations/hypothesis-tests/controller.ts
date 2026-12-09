/**
 * Controlador de VIS-04: población → muestra → estadístico → histograma y
 * barra de rechazos. La ejecución la resuelve el motor de réplicas; cambiar
 * α, H₁ o θ₀ recalcula sin consumir azar.
 */
import type { AnimationClock } from '../../components/animation/clock'
import type { TaskScheduler } from '../../components/animation/scheduler'
import { type FrameState, ReplicaRunner, type RunState, type Speed } from '../../components/experiment/runner'
import { adjustSampleSize } from '../../components/experiment/sampleSizes'
import { type TestFamily, testsFor } from '../../core/hypothesis/catalog'
import type { Alternative } from '../../core/hypothesis/types'
import { CONFIDENCE_LEVELS } from '../../core/intervals/levels'
import { browserRandom, type RandomSource } from '../../core/random/random'
import { sampleIID } from '../../core/sampling/sample'
import { MAX_TESTS, OFFERED_TESTS, PARAMETER_LIMITS } from './config'
import {
  type Config,
  createInitialState,
  defaultModel,
  defaultSettings,
  evaluate,
  nullValueSpecOf,
  populationDomainFor,
  prepare,
  type Replica,
  type Settings,
  statisticDomainFor,
  type TestsState,
  testOf,
} from './state'

export interface ControllerOptions {
  rng?: RandomSource
  clock?: AnimationClock
  scheduler?: TaskScheduler
  reducedMotion?: boolean
  maxTests?: number
}

export class TestsController {
  private state: TestsState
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

  getState = (): TestsState => this.state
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
      populationDomain: populationDomainFor(config.model, null),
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

  setNullValue = (value: number): void => {
    const spec = nullValueSpecOf(this.state.config)
    const clamped = Math.min(spec.max, Math.max(spec.min, value))
    if (clamped === this.state.settings.nullValue) return
    this.applySettings({ ...this.state.settings, nullValue: clamped })
  }

  setShowExactProbability = (show: boolean): void => this.update({ showExactProbability: show })

  // ---------- Configuración (reinicia) ----------

  setParam = (id: string, value: number): void => {
    const { model } = this.state.config
    if (!(id in model.params)) return
    const limits = PARAMETER_LIMITS[id]
    const clamped = limits ? Math.min(limits.max, Math.max(limits.min, value)) : value
    const params = { ...model.params, [id]: clamped }
    this.applyConfig({ ...this.state.config, model: { ...model, params } as typeof model }, this.state.settings, null)
  }

  setN = (n: number): void => {
    const valid = adjustSampleSize(n, testOf(this.state.config).minN)
    this.applyConfig({ ...this.state.config, n: valid }, this.state.settings, null)
  }

  /** Otro test: si cambia el parámetro (μ, σ², p), H₀ vuelve a su valor por defecto. */
  setTest = (testId: string): void => {
    const { config, settings } = this.state
    if (testId === config.testId) return
    const next = { ...config, testId }
    const sameTarget = testOf(next).target === testOf(config).target
    this.applyAdjusted(next, sameTarget ? settings : { ...settings, nullValue: nullValueSpecOf(next).default }, false)
  }

  setFamily = (family: TestFamily): void => {
    const { config, settings } = this.state
    if (family === config.model.family) return
    const test = testsFor(family).find((t) => OFFERED_TESTS.has(t.id))
    if (!test) return
    const next: Config = { model: defaultModel(family), testId: test.id, n: config.n }
    const kept = { alphaIndex: settings.alphaIndex, alternative: settings.alternative }
    this.applyAdjusted(next, { ...defaultSettings(next), ...kept }, true)
  }

  // ---------- Interno ----------

  private drawReplica(): Replica {
    const { config } = this.state
    const observations = sampleIID(config.model, config.n, this.rng)
    return { observations, stats: testOf(config).summarize(observations) }
  }

  private applyRun(run: RunState<Replica>, completed: readonly Replica[]): void {
    const last = completed.at(-1)
    if (!last) {
      this.update(run)
      return
    }
    const s = this.state
    const added = completed.map((r) => r.stats)
    const { statistics, rejected } = evaluate(s.prepared, added)
    this.update({
      ...run,
      summaries: s.summaries.concat(added),
      statistics: s.statistics.concat(statistics),
      rejected: s.rejected + rejected,
      lastCompleted: last,
    })
  }

  /** Recalcula estadísticos y decisiones con otros ajustes, sobre las mismas muestras. */
  private applySettings(settings: Settings): void {
    const { config, summaries } = this.state
    const prepared = prepare(config, settings)
    const { statistics, rejected } = evaluate(prepared, summaries)
    this.update({ settings, prepared, statistics, rejected, statisticDomain: statisticDomainFor(config, settings) })
  }

  private applyAdjusted(next: Config, settings: Settings, resetToggles: boolean): void {
    const { minN } = testOf(next)
    if (next.n >= minN) {
      this.applyConfig(next, settings, null, resetToggles)
      return
    }
    const n = adjustSampleSize(next.n, minN)
    this.applyConfig(
      { ...next, n },
      settings,
      `n se ajustó a ${n}: este test requiere al menos ${minN} observaciones.`,
      resetToggles,
    )
  }

  private applyConfig(config: Config, settings: Settings, notice: string | null, resetToggles = false): void {
    const run = this.runner.cancel()
    const s = this.state
    const sameFamily = s.config.model.family === config.model.family
    this.update({
      ...run,
      ...emptyResults(),
      config,
      settings,
      prepared: prepare(config, settings),
      populationDomain: populationDomainFor(config.model, sameFamily ? s.populationDomain : null),
      statisticDomain: statisticDomainFor(config, settings),
      sampleSizeNotice: notice,
      showExactProbability: resetToggles ? false : s.showExactProbability,
    })
  }

  private update(partial: Partial<TestsState>): void {
    this.state = { ...this.state, ...partial }
    for (const l of this.listeners) l()
  }
}

function emptyResults(): Pick<TestsState, 'summaries' | 'statistics' | 'rejected' | 'lastCompleted'> {
  return { summaries: [], statistics: [], rejected: 0, lastCompleted: null }
}

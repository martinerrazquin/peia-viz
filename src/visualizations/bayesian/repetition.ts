/**
 * Modo repetición de VIS-06: muchas muestras de tamaño n con la misma
 * población y la misma prior. Cada una da su posterior y su intervalo de
 * credibilidad, que va a la pila y a la barra «Contienen al parámetro».
 *
 * Usa el motor de réplicas compartido (fases, pausa, lotes, límite). Por
 * réplica se guardan sólo (n, Σx): cambiar el nivel recalcula todos los
 * intervalos sin generar datos nuevos. La población, la prior y el nivel
 * vienen de la vista (son los mismos que en el modo actualización).
 */
import type { AnimationClock } from '../../components/animation/clock'
import type { TaskScheduler } from '../../components/animation/scheduler'
import { adjustSampleSize } from '../../components/experiment/sampleSizes'
import {
  type FrameState,
  initialRunState,
  MAX_RESULTS,
  ReplicaRunner,
  type RunState,
  type Speed,
} from '../../components/experiment/runner'
import { latestStacked, MAX_STACK_ROWS, type StackedInterval } from '../../components/intervals/stackLayout'
import {
  type ConjugateModel,
  posteriorOf,
  type PreparedCredible,
  prepareCredible,
  type SampleSummary,
  summarize,
} from '../../core/bayes/conjugate'
import { meanOf } from '../../core/bayes/distribution'
import type { PopulationModel } from '../../core/distributions/registry'
import { addToTally, EMPTY_TALLY, type IntervalTally, meanWidthOf } from '../../core/intervals/accumulation'
import { DEFAULT_LEVEL_INDEX } from '../../core/intervals/levels'
import { browserRandom, type RandomSource } from '../../core/random/random'
import { sampleIID } from '../../core/sampling/sample'
import { levelOf, trueParameter } from './state'

export const DEFAULT_REPETITION_N = 10
export const MAX_REPLICAS = MAX_RESULTS
export const STACK_ROWS = MAX_STACK_ROWS

/** Una réplica: la muestra (para mostrarla y animarla), sus estadísticos y la media a posteriori. */
export interface Replica {
  observations: readonly number[]
  stats: SampleSummary
  /** Media a posteriori: de ahí nace el intervalo en la animación. */
  estimate: number
}

export interface RepetitionConfig {
  model: ConjugateModel
  population: PopulationModel
  n: number
}

export interface RepetitionState extends RunState<Replica> {
  config: RepetitionConfig
  levelIndex: number
  prepared: PreparedCredible
  /** (n, Σx) de cada réplica completada: B = summaries.length. */
  summaries: readonly SampleSummary[]
  tally: IntervalTally
  lastCompleted: Replica | null
  showTrueValue: boolean
  showExactCoverage: boolean
}

export interface RepetitionOptions {
  rng?: RandomSource
  clock?: AnimationClock
  scheduler?: TaskScheduler
  reducedMotion?: boolean
  maxReplicas?: number
}

export class RepetitionController {
  private state: RepetitionState
  private readonly listeners = new Set<() => void>()
  private readonly rng: RandomSource
  private readonly runner: ReplicaRunner<Replica>

  constructor(model: ConjugateModel, population: PopulationModel, levelIndex = DEFAULT_LEVEL_INDEX, options: RepetitionOptions = {}) {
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
        maxResults: options.maxReplicas ?? MAX_REPLICAS,
        reducedMotion: options.reducedMotion,
      },
    )
    const config: RepetitionConfig = { model, population, n: DEFAULT_REPETITION_N }
    this.state = {
      ...initialRunState<Replica>(options.reducedMotion ?? false),
      config,
      levelIndex,
      prepared: prepareCredible(model, config.n, levelOf(levelIndex).alpha),
      ...emptyResults(),
      showTrueValue: true,
      showExactCoverage: false,
    }
  }

  // ---------- Suscripción ----------

  getState = (): RepetitionState => this.state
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

  /** Reiniciar: B = 0; conserva configuración, nivel y toggles. */
  reset = (): void => {
    const run = this.runner.cancel()
    this.update({ ...run, ...emptyResults() })
  }

  // ---------- Nivel y toggles (no reinician) ----------

  /** Cambia el nivel de credibilidad: recalcula todos los intervalos sobre las mismas muestras. */
  setLevel = (index: number): void => {
    if (index === this.state.levelIndex) return
    const { config, summaries } = this.state
    const prepared = prepareCredible(config.model, config.n, levelOf(index).alpha)
    const tally = addToTally(EMPTY_TALLY, prepared.compute, summaries, trueParameter(config.population))
    this.update({ levelIndex: index, prepared, tally })
  }

  setShowTrueValue = (show: boolean): void => this.update({ showTrueValue: show })
  setShowExactCoverage = (show: boolean): void => this.update({ showExactCoverage: show })

  // ---------- Configuración (reinicia) ----------

  /** Otra prior o población (incluye cambiar de modelo). No hace nada si no cambió. */
  setModel = (model: ConjugateModel, population: PopulationModel): void => {
    const { config } = this.state
    if (sameJson(model, config.model) && sameJson(population, config.population)) return
    const familyChanged = model.family !== config.model.family
    this.applyConfig({ ...config, model, population }, familyChanged)
  }

  setN = (n: number): void => {
    const valid = adjustSampleSize(n, 1)
    if (valid === this.state.config.n) return
    this.applyConfig({ ...this.state.config, n: valid }, false)
  }

  // ---------- Interno ----------

  private drawReplica(): Replica {
    const { config } = this.state
    const observations = sampleIID(config.population, config.n, this.rng)
    const stats = summarize(observations)
    return { observations, stats, estimate: meanOf(posteriorOf(config.model, stats)) }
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
      tally: addToTally(s.tally, s.prepared.compute, added, trueParameter(s.config.population)),
      lastCompleted: last,
    })
  }

  /** Cambia la configuración: cancela la ejecución y vacía los resultados (sin generar muestras). */
  private applyConfig(config: RepetitionConfig, resetExact: boolean): void {
    const run = this.runner.cancel()
    this.update({
      ...run,
      ...emptyResults(),
      config,
      prepared: prepareCredible(config.model, config.n, levelOf(this.state.levelIndex).alpha),
      showExactCoverage: resetExact ? false : this.state.showExactCoverage,
    })
  }

  private update(partial: Partial<RepetitionState>): void {
    this.state = { ...this.state, ...partial }
    for (const l of this.listeners) l()
  }
}

function emptyResults(): Pick<RepetitionState, 'summaries' | 'tally' | 'lastCompleted'> {
  return { summaries: [], tally: EMPTY_TALLY, lastCompleted: null }
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

// ---------- Selectores ----------

export { canStartBatch, canStep, isRunning } from '../../components/experiment/runner'

/** Últimos intervalos para la pila, del más viejo al más nuevo. */
export function stackIntervals(s: RepetitionState): StackedInterval[] {
  const { model, population } = s.config
  return latestStacked(
    s.summaries,
    s.prepared.compute,
    (stats) => meanOf(posteriorOf(model, stats)),
    trueParameter(population),
    STACK_ROWS,
  )
}

/** Muestra visible: la réplica en curso desde que se asienta, o la última completada. */
export function displayedSample(s: RepetitionState): readonly number[] {
  if (s.pending) return s.pending.phase === 'sampling' ? [] : s.pending.observations
  return s.lastCompleted?.observations ?? []
}

/** Réplica cuyo intervalo se muestra con números: la provisional desde el cálculo, o la última completada. */
export function displayedReplica(s: RepetitionState): { replica: Replica; provisional: boolean } | null {
  if (s.pending) {
    return s.pending.phase === 'computing' || s.pending.phase === 'accumulating'
      ? { replica: s.pending, provisional: true }
      : null
  }
  return s.lastCompleted ? { replica: s.lastCompleted, provisional: false } : null
}

/** Cobertura frecuentista exacta del intervalo de credibilidad con el valor verdadero. */
export function exactCoverage(s: RepetitionState): number {
  return s.prepared.coverage(trueParameter(s.config.population))
}

export function meanWidth(s: RepetitionState): number | null {
  return meanWidthOf(s.tally, s.summaries.length)
}

/**
 * Controlador de VIS-01: dueño de la semántica estadística del ciclo
 * población → muestra → estimación → acumulación. La ejecución (fases,
 * pausa, lotes, límite) la resuelve el motor de réplicas compartido.
 *
 * Vive fuera de React (se suscribe con useSyncExternalStore): los renders y el
 * doble montaje de Strict Mode nunca generan muestras. El azar proviene de una
 * fuente inyectada y sólo se consume al iniciar una réplica.
 */
import type { AnimationClock } from '../../components/animation/clock'
import type { TaskScheduler } from '../../components/animation/scheduler'
import { type FrameState, ReplicaRunner, type RunState, type Speed } from '../../components/experiment/runner'
import type { Family } from '../../core/distributions/registry'
import { estimatorsFor, findEstimator, type EstimatorDefinition } from '../../core/estimators/catalog'
import { browserRandom, type RandomSource } from '../../core/random/random'
import { sampleIID } from '../../core/sampling/sample'
import { adjustSampleSize, MAX_ESTIMATES } from './config'
import { axesFor, type Config, createInitialState, defaultModel, type Replica, type SamplingState } from './state'

export interface ControllerOptions {
  rng?: RandomSource
  clock?: AnimationClock
  scheduler?: TaskScheduler
  reducedMotion?: boolean
  maxEstimates?: number
}

export class SamplingController {
  private state: SamplingState
  private readonly listeners = new Set<() => void>()
  private readonly rng: RandomSource
  private readonly runner: ReplicaRunner<Replica>

  constructor(options: ControllerOptions = {}) {
    this.rng = options.rng ?? browserRandom
    this.runner = new ReplicaRunner<Replica>(
      {
        draw: () => this.drawReplica(),
        completedCount: () => this.state.estimates.length,
        apply: (run, completed) => this.applyRun(run, completed),
      },
      {
        clock: options.clock,
        scheduler: options.scheduler,
        maxResults: options.maxEstimates ?? MAX_ESTIMATES,
        reducedMotion: options.reducedMotion,
      },
    )
    this.state = createInitialState(this.runner.state)
  }

  // ---------- Suscripción ----------

  getState = (): SamplingState => this.state
  getFrame = (): FrameState | null => this.runner.getFrame()

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  subscribeFrame = (listener: () => void): (() => void) => this.runner.subscribeFrame(listener)

  /** Libera el reloj y el planificador (al desmontar la vista). */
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

  /** Reiniciar: borra resultados (B = 0) y recompone ejes; conserva la configuración. */
  reset = (): void => {
    const run = this.runner.cancel()
    this.update({ ...run, ...emptyResults(), axes: axesFor(null, this.state.config, true) })
  }

  // ---------- Configuración ----------

  setShowTheory = (show: boolean): void => {
    this.update({ showTheory: show })
  }

  setShowApproximation = (show: boolean): void => {
    this.update({ showApproximation: show })
  }

  setShowTrueValue = (show: boolean): void => {
    this.update({ showTrueValue: show })
  }

  setParam = (id: string, value: number): void => {
    const { model } = this.state.config
    if (!(id in model.params)) return
    const params = { ...model.params, [id]: value }
    this.applyConfig({ ...this.state.config, model: { ...model, params } as typeof model }, false, null)
  }

  setN = (n: number): void => {
    const valid = adjustSampleSize(n, this.estimator().minN)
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

  /** Una réplica: exactamente n observaciones iid y UNA estimación calculada con todas. */
  private drawReplica(): Replica {
    const { config } = this.state
    const estimator = this.estimator()
    const observations = sampleIID(config.model, config.n, this.rng)
    const estimate = estimator.estimate(observations)
    const key = estimator.lattice ? estimator.lattice.key(observations) : null
    return { observations, estimate, key }
  }

  /** Estado de ejecución del motor + réplicas completadas, en una sola actualización. */
  private applyRun(run: RunState<Replica>, completed: readonly Replica[]): void {
    const last = completed.at(-1)
    if (!last) {
      this.update(run)
      return
    }
    const s = this.state
    const newKeys = completed.flatMap((r) => (r.key === null ? [] : [r.key]))
    this.update({
      ...run,
      estimates: s.estimates.concat(completed.map((r) => r.estimate)),
      keys: newKeys.length > 0 ? s.keys.concat(newKeys) : s.keys,
      lastCompleted: last,
    })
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
    const run = this.runner.cancel()
    const s = this.state
    this.update({
      ...run,
      ...emptyResults(),
      config,
      axes: axesFor(s.axes, config),
      showTheory: resetToggles ? false : s.showTheory,
      showApproximation: resetToggles ? false : s.showApproximation,
      sampleSizeNotice: notice,
    })
  }

  private update(partial: Partial<SamplingState>): void {
    this.state = { ...this.state, ...partial }
    for (const l of this.listeners) l()
  }
}

function emptyResults(): Pick<SamplingState, 'estimates' | 'keys' | 'lastCompleted'> {
  return { estimates: [], keys: [], lastCompleted: null }
}

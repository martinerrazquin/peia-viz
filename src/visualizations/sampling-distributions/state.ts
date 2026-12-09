/**
 * Estado de VIS-01 y selectores puros. El estado cambia sólo en eventos
 * discretos (acciones, cambios de fase, réplicas completadas); el progreso
 * dentro de una fase lo publica el motor aparte (ver `FrameState` en runner.ts) para no re-renderizar
 * toda la vista en cada cuadro.
 */
import { defaultParams } from '../../core/distributions/types'
import { distributions, type Family, type PopulationModel } from '../../core/distributions/registry'
import { type EstimatorDefinition, estimatorsFor, findEstimator, targets } from '../../core/estimators/catalog'
import { type AxesState, computeAxes } from '../../core/plotting/domains'
import type { RunState } from '../../components/experiment/runner'
import { DEFAULT_N } from './config'
import { approximateReference, exactReference } from './theory/references'

export interface Config {
  model: PopulationModel
  estimatorId: string
  n: number
}

/** Una réplica: n observaciones y la estimación calculada con TODAS ellas. */
export interface Replica {
  observations: readonly number[]
  estimate: number
  /** Clave entera de la retícula (p̂ = k/n) o null. */
  key: number | null
}

/**
 * Estado de VIS-01: configuración, resultados y preferencias de vista, más el
 * estado de ejecución del motor de réplicas (aplanado).
 */
export interface SamplingState extends RunState<Replica> {
  config: Config
  /** Estimaciones completadas (B = estimates.length), en orden de llegada. */
  estimates: readonly number[]
  /** Claves de retícula alineadas con `estimates` (sólo estimadores en retícula). */
  keys: readonly number[]
  /** Última réplica completada (muestra y estimación confirmadas). */
  lastCompleted: Replica | null
  showTheory: boolean
  showApproximation: boolean
  /** Línea del parámetro verdadero (preferencia de vista: se conserva en todos los cambios). */
  showTrueValue: boolean
  axes: AxesState
  /** Aviso junto al control de n (p. ej. ajuste por mínimo del estimador). */
  sampleSizeNotice: string | null
}

export function estimatorOf(config: Config): EstimatorDefinition {
  return findEstimator(config.model.family, config.estimatorId)
}

export function axesFor(previous: AxesState | null, config: Config, recompose = false): AxesState {
  const estimator = estimatorOf(config)
  const exact = exactReference(config.model, estimator, config.n)
  return computeAxes(previous, { model: config.model, estimator, relevantUpper: exact?.relevantRange[1] ?? null }, recompose)
}

export function defaultModel(family: Family): PopulationModel {
  switch (family) {
    case 'normal':
      return { family, params: defaultParams(distributions.normal) }
    case 'bernoulli':
      return { family, params: defaultParams(distributions.bernoulli) }
    case 'uniform':
      return { family, params: defaultParams(distributions.uniform) }
    case 'exponential':
      return { family, params: defaultParams(distributions.exponential) }
  }
}

export function initialConfig(): Config {
  const model = defaultModel('normal')
  return { model, estimatorId: (estimatorsFor('normal')[0] as EstimatorDefinition).id, n: DEFAULT_N }
}

export function createInitialState(run: RunState<Replica>): SamplingState {
  const config = initialConfig()
  return {
    ...run,
    config,
    estimates: [],
    keys: [],
    lastCompleted: null,
    showTheory: false,
    showApproximation: false,
    showTrueValue: true,
    axes: axesFor(null, config),
    sampleSizeNotice: null,
  }
}

// ---------- Selectores ----------

export { canStartBatch, canStep, isRunning } from '../../components/experiment/runner'

export function references(s: SamplingState) {
  const estimator = estimatorOf(s.config)
  return {
    exact: exactReference(s.config.model, estimator, s.config.n),
    approximation: approximateReference(s.config.model, estimator, s.config.n),
  }
}

/** ¿Existe aproximación TCL para el estimador (aunque esté deshabilitada por p ∈ {0, 1})? */
export function hasApproximationToggle(s: SamplingState): boolean {
  return s.config.model.family === 'bernoulli' && s.config.estimatorId === 'mean'
}

/** Muestra visible en el gráfico de muestra (la réplica en curso desde que se asienta). */
export function displayedSample(s: SamplingState): readonly number[] {
  if (s.pending) return s.pending.phase === 'sampling' ? [] : s.pending.observations
  return s.lastCompleted?.observations ?? []
}

/** Estimación visible junto a la fórmula: provisional desde el cálculo, o la última completada. */
export function displayedEstimate(s: SamplingState): { value: number; provisional: boolean } | null {
  if (s.pending) {
    return s.pending.phase === 'computing' || s.pending.phase === 'accumulating'
      ? { value: s.pending.estimate, provisional: true }
      : null
  }
  return s.lastCompleted ? { value: s.lastCompleted.estimate, provisional: false } : null
}

export function sameUnitsAsX(s: SamplingState): boolean {
  return targets[estimatorOf(s.config).target].sameUnitsAsX
}

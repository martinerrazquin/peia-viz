/**
 * Estado de VIS-01 y selectores puros. El estado cambia sólo en eventos
 * discretos (acciones, cambios de fase, réplicas completadas); el progreso
 * dentro de una fase vive aparte (ver `FrameState`) para no re-renderizar
 * toda la vista en cada cuadro.
 */
import { defaultParams } from '../../core/distributions/types'
import { distributions, type Family, type PopulationModel } from '../../core/distributions/registry'
import { type EstimatorDefinition, estimatorsFor, findEstimator, targets } from '../../core/estimators/catalog'
import { type AxesState, computeAxes } from '../../core/plotting/domains'
import { DEFAULT_N, type Phase, type Speed } from './config'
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

export interface PendingReplica extends Replica {
  phase: Phase
}

/** idle: en reposo; step: completar una réplica y detenerse; play: ciclos continuos; batch: lote sin animación. */
export type RunMode = 'idle' | 'step' | 'play' | 'batch'

/** Lote en curso o pausado. */
export interface BatchProgress {
  /** Réplicas pedidas (+100 / +1000). */
  requested: number
  /** Réplicas que se harán (puede ser menor si se alcanza el límite de B). */
  total: number
  /** Réplicas ya incorporadas. */
  done: number
}

export interface SamplingState {
  config: Config
  /** Cambia con cada reinicio o cambio de configuración: invalida trabajo pendiente. */
  runId: number
  /** Estimaciones completadas (B = estimates.length), en orden de llegada. */
  estimates: readonly number[]
  /** Claves de retícula alineadas con `estimates` (sólo estimadores en retícula). */
  keys: readonly number[]
  /** Última réplica completada (muestra y estimación confirmadas). */
  lastCompleted: Replica | null
  /** Réplica en curso (resultado provisional, todavía no incorporado). */
  pending: PendingReplica | null
  mode: RunMode
  paused: boolean
  /** Lote activo (también si está pausado). */
  batch: BatchProgress | null
  /** Aviso cuando un lote se recortó por el límite de B. */
  limitNotice: string | null
  speed: Speed
  showTheory: boolean
  showApproximation: boolean
  /** Línea del parámetro verdadero (preferencia de vista: se conserva en todos los cambios). */
  showTrueValue: boolean
  axes: AxesState
  limitReached: boolean
  /** Aviso junto al control de n (p. ej. ajuste por mínimo del estimador). */
  sampleSizeNotice: string | null
  reducedMotion: boolean
}

/** Progreso de la fase actual (cambia en cada cuadro). */
export interface FrameState {
  phase: Phase
  /** 0–1 dentro de la fase. */
  progress: number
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

export function createInitialState(reducedMotion = false): SamplingState {
  const config = initialConfig()
  return {
    config,
    runId: 0,
    estimates: [],
    keys: [],
    lastCompleted: null,
    pending: null,
    mode: 'idle',
    paused: false,
    batch: null,
    limitNotice: null,
    speed: 1,
    showTheory: false,
    showApproximation: false,
    showTrueValue: true,
    axes: axesFor(null, config),
    limitReached: false,
    sampleSizeNotice: null,
    reducedMotion,
  }
}

// ---------- Selectores ----------

/** ¿Hay ejecución avanzando (no pausada)? */
export function isRunning(s: SamplingState): boolean {
  return s.mode !== 'idle' && !s.paused
}

export function references(s: SamplingState) {
  const estimator = estimatorOf(s.config)
  return {
    exact: exactReference(s.config.model, estimator, s.config.n),
    approximation: approximateReference(s.config.model, estimator, s.config.n),
  }
}

/** ¿Se puede iniciar un lote? Sólo desde reposo, sin réplica ni lote pendiente. */
export function canStartBatch(s: SamplingState): boolean {
  return s.mode === 'idle' && s.pending === null && s.batch === null && !s.limitReached
}

/** ¿Se puede pedir «Una muestra»? No durante Play continuo ni durante un lote (aunque esté pausado). */
export function canStep(s: SamplingState): boolean {
  if (s.limitReached || s.batch !== null) return false
  return !(s.mode !== 'idle' && !s.paused)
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

/**
 * Estado de VIS-02 y selectores puros.
 *
 * Por réplica se guardan sólo los estadísticos suficientes (x̄, s²): cambiar
 * el nivel recalcula todos los intervalos con un único cálculo de cuantiles,
 * sin generar datos nuevos. La cobertura y el ancho medio se llevan como
 * sumas acumuladas y se rehacen al cambiar el nivel.
 */
import type { RunState } from '../../components/experiment/runner'
import { latestStacked, type StackedInterval } from '../../components/intervals/stackLayout'
import { defaultParams } from '../../core/distributions/types'
import { distributions, type PopulationModel } from '../../core/distributions/registry'
import { targets, trueValue } from '../../core/estimators/catalog'
import { type AnyIntervalProcedure, findProcedure, type IntervalFamily, prepareFor } from '../../core/intervals/catalog'
import { EMPTY_TALLY, type IntervalTally, meanWidthOf } from '../../core/intervals/accumulation'
import { CONFIDENCE_LEVELS, type ConfidenceLevel, DEFAULT_LEVEL_INDEX } from '../../core/intervals/levels'
import type { PreparedInterval } from '../../core/intervals/types'
import { containsDomain, type Domain, padDomain, populationSpan, unionDomain } from '../../core/plotting/domains'
import { chiSquareQuantile } from '../../core/statistics/chiSquare'
import { DEFAULT_N, DEFAULT_PROCEDURE, STACK_ROWS } from './config'

export interface Config {
  model: PopulationModel
  procedureId: string
  n: number
}

/** Una réplica: la muestra (para mostrarla y animarla) y sus estadísticos suficientes. */
export interface Replica {
  observations: readonly number[]
  stats: unknown
  estimate: number
}

export interface IntervalsState extends RunState<Replica> {
  config: Config
  /** Índice en CONFIDENCE_LEVELS. No forma parte de la configuración: cambiarlo no reinicia. */
  levelIndex: number
  /** Procedimiento preparado para (población, n, α): valores críticos ya calculados. */
  prepared: PreparedInterval<unknown>
  /** Estadísticos de cada réplica completada (B = summaries.length), en orden. */
  summaries: readonly unknown[]
  tally: IntervalTally
  /** Última réplica completada. */
  lastCompleted: Replica | null
  /** Línea del parámetro verdadero (preferencia de vista: se conserva en todos los cambios). */
  showTrueValue: boolean
  /** Marca del nivel exacto en la barra (sólo procedimientos de nivel asintótico; se apaga al cambiar de familia). */
  showExactLevel: boolean
  /** Eje de población y muestra: sólo se expande dentro de una familia; «Reiniciar» lo recompone. */
  populationDomain: Domain
  /**
   * Eje propio de los intervalos cuando el parámetro no tiene las unidades de X
   * (σ²); null si comparten el de la población. Se recompone en cada cambio de
   * configuración (ver ownIntervalDomainFor).
   */
  ownIntervalDomain: Domain | null
  sampleSizeNotice: string | null
}

// ---------- Configuración ----------

export function procedureOf(config: Config): AnyIntervalProcedure {
  return findProcedure(config.model.family as IntervalFamily, config.procedureId) as AnyIntervalProcedure
}

export function levelOf(index: number): ConfidenceLevel {
  return CONFIDENCE_LEVELS[index] ?? (CONFIDENCE_LEVELS[DEFAULT_LEVEL_INDEX] as ConfidenceLevel)
}

export function prepare(config: Config, levelIndex: number): PreparedInterval<unknown> {
  return prepareFor(procedureOf(config), config.model, config.n, levelOf(levelIndex).alpha)
}

/** Valor verdadero del parámetro que cubre el procedimiento. */
export function parameterOf(config: Config): number {
  return trueValue(config.model, procedureOf(config).target)
}

export function defaultModel(family: IntervalFamily = 'normal'): PopulationModel {
  switch (family) {
    case 'normal':
      return { family, params: defaultParams(distributions.normal) }
    case 'bernoulli':
      return { family, params: defaultParams(distributions.bernoulli) }
  }
}

/** Margen del eje poblacional; la Bernoulli lleva más para que las masas en 0 y 1 no queden en el borde. */
const POPULATION_PAD = 0.04
const DISCRETE_PAD = 0.12

/** Dominio de población y muestra para el modelo; expande el anterior si lo hay. */
export function populationDomainFor(model: PopulationModel, previous: Domain | null): Domain {
  const pad = distributions[model.family].measure === 'pmf' ? DISCRETE_PAD : POPULATION_PAD
  const needed = padDomain(populationSpan(model), pad)
  if (!previous) return needed
  return containsDomain(previous, needed) ? previous : unionDomain(previous, needed)
}

/** Eje de los intervalos: el de la población cuando el parámetro tiene las unidades de X. */
export function intervalDomain(state: IntervalsState): Domain {
  return state.ownIntervalDomain ?? state.populationDomain
}

/** Límites del eje de σ², en múltiplos de σ². */
const VARIANCE_AXIS_MIN = 2
const VARIANCE_AXIS_MAX = 30

/**
 * Extremo derecho del eje de σ², en múltiplos de σ²: el percentil 90 del
 * extremo superior de un intervalo al 95 %, (n − 1)S²/χ²_{n−1; 0,025}, que vale
 * σ²·χ²_{n−1; 0,9}/χ²_{n−1; 0,025}. Se acota a [2, 30]: con n ≤ 3 los
 * extremos superiores son enormes y esos intervalos se recortan con flecha.
 * No depende del nivel elegido, así que el eje no cambia al moverlo.
 */
export function varianceAxisFactor(n: number): number {
  const df = n - 1
  const factor = chiSquareQuantile(0.9, df) / chiSquareQuantile(0.025, df)
  return Math.min(VARIANCE_AXIS_MAX, Math.max(VARIANCE_AXIS_MIN, factor))
}

const OWN_AXIS_PAD = 0.04

/**
 * Eje propio para la configuración (null si el parámetro tiene las unidades de X).
 * Se recompone en cada cambio de configuración: como el cambio vacía la pila, no
 * hay intervalos que conservar, y con el rango de f(n) (de 2 a 30) un eje que
 * sólo se expandiera dejaría aplastados los intervalos de n grande tras pasar por n chico.
 */
export function ownIntervalDomainFor(config: Config): Domain | null {
  if (sameUnitsAsX(config)) return null
  const upper = parameterOf(config) * varianceAxisFactor(config.n)
  return [0, upper * (1 + OWN_AXIS_PAD)]
}

export function createInitialState(run: RunState<Replica>): IntervalsState {
  const config: Config = { model: defaultModel(), procedureId: DEFAULT_PROCEDURE, n: DEFAULT_N }
  return {
    ...run,
    config,
    levelIndex: DEFAULT_LEVEL_INDEX,
    prepared: prepare(config, DEFAULT_LEVEL_INDEX),
    summaries: [],
    tally: EMPTY_TALLY,
    lastCompleted: null,
    showTrueValue: true,
    showExactLevel: false,
    populationDomain: populationDomainFor(config.model, null),
    ownIntervalDomain: ownIntervalDomainFor(config),
    sampleSizeNotice: null,
  }
}

// ---------- Selectores ----------

export { canStartBatch, canStep, isRunning } from '../../components/experiment/runner'

/** Últimos intervalos para la pila, del más viejo al más nuevo, con su número de réplica. */
export function stackIntervals(state: IntervalsState): StackedInterval[] {
  const procedure = procedureOf(state.config)
  return latestStacked(state.summaries, state.prepared.compute, procedure.estimate, parameterOf(state.config), STACK_ROWS)
}

/** Muestra visible: la réplica en curso desde que se asienta, o la última completada. */
export function displayedSample(s: IntervalsState): readonly number[] {
  if (s.pending) return s.pending.phase === 'sampling' ? [] : s.pending.observations
  return s.lastCompleted?.observations ?? []
}

/** Réplica cuyo intervalo se muestra con números: la provisional desde el cálculo, o la última completada. */
export function displayedReplica(s: IntervalsState): { replica: Replica; provisional: boolean } | null {
  if (s.pending) {
    return s.pending.phase === 'computing' || s.pending.phase === 'accumulating'
      ? { replica: s.pending, provisional: true }
      : null
  }
  return s.lastCompleted ? { replica: s.lastCompleted, provisional: false } : null
}

/** Nivel exacto (probabilidad de cobertura real) del procedimiento vigente; null si es exacto por construcción. */
export function exactLevel(s: IntervalsState): number | null {
  return s.prepared.coverageProbability?.(parameterOf(s.config)) ?? null
}

export function meanWidth(s: IntervalsState): number | null {
  return meanWidthOf(s.tally, s.summaries.length)
}

export function sameUnitsAsX(config: Config): boolean {
  return targets[procedureOf(config).target].sameUnitsAsX
}

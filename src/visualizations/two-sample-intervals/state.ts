/**
 * Estado de VIS-03 y selectores puros. Igual que VIS-02, cada réplica guarda
 * sólo sus estadísticos suficientes (x̄₁, s₁², x̄₂, s₂² o k₁, k₂): cambiar el
 * nivel recalcula todos los intervalos sin generar datos nuevos.
 */
import type { RunState } from '../../components/experiment/runner'
import { latestStacked, type StackedInterval } from '../../components/intervals/stackLayout'
import { distributions, type PopulationModel } from '../../core/distributions/registry'
import { EMPTY_TALLY, type IntervalTally, meanWidthOf } from '../../core/intervals/accumulation'
import { CONFIDENCE_LEVELS, type ConfidenceLevel, DEFAULT_LEVEL_INDEX } from '../../core/intervals/levels'
import {
  type AnyTwoSampleProcedure,
  findTwoSampleProcedure,
  type TwoSampleFamily,
  twoSampleProceduresFor,
} from '../../core/intervals/twoSampleProcedures'
import type { PreparedTwoSample } from '../../core/intervals/types'
import { containsDomain, type Domain, padDomain, populationSpan, unionDomain } from '../../core/plotting/domains'
import { DEFAULT_N, STACK_ROWS } from './config'

/** Índice de población: 0 → población 1, 1 → población 2. */
export type PopulationIndex = 0 | 1

export interface Config {
  family: TwoSampleFamily
  models: readonly [PopulationModel, PopulationModel]
  sizes: readonly [number, number]
  procedureId: string
}

/** Una réplica: las dos muestras (para mostrarlas y animarlas) y sus estadísticos suficientes. */
export interface Replica {
  observations: readonly [readonly number[], readonly number[]]
  stats: unknown
  estimate: number
}

export interface TwoSampleState extends RunState<Replica> {
  config: Config
  levelIndex: number
  prepared: PreparedTwoSample<unknown>
  summaries: readonly unknown[]
  tally: IntervalTally
  lastCompleted: Replica | null
  showTrueValue: boolean
  showExactLevel: boolean
  /** Eje común de las dos poblaciones y muestras: sólo se expande dentro de una familia. */
  populationDomain: Domain
  /** Eje de la diferencia: depende de los parámetros, no de n; se recompone en cada cambio. */
  differenceDomain: Domain
  sampleSizeNotice: string | null
}

// ---------- Configuración ----------

export function procedureOf(config: Config): AnyTwoSampleProcedure {
  return findTwoSampleProcedure(config.family, config.procedureId) as AnyTwoSampleProcedure
}

export function levelOf(index: number): ConfidenceLevel {
  return CONFIDENCE_LEVELS[index] ?? (CONFIDENCE_LEVELS[DEFAULT_LEVEL_INDEX] as ConfidenceLevel)
}

type AnyParams = Parameters<AnyTwoSampleProcedure['prepare']>[0]

function paramsOf(model: PopulationModel): AnyParams {
  return model.params as AnyParams
}

export function prepare(config: Config, levelIndex: number): PreparedTwoSample<unknown> {
  const [m1, m2] = config.models
  return procedureOf(config).prepare(paramsOf(m1), paramsOf(m2), config.sizes[0], config.sizes[1], levelOf(levelIndex).alpha)
}

/** Valor verdadero de la diferencia (μ₁ − μ₂ o p₁ − p₂). */
export function differenceOf(config: Config): number {
  return procedureOf(config).trueDifference(paramsOf(config.models[0]), paramsOf(config.models[1]))
}

/** Modelos por defecto: dos normales con varianzas distintas, o dos Bernoulli. */
export function defaultModels(family: TwoSampleFamily): readonly [PopulationModel, PopulationModel] {
  switch (family) {
    case 'normal':
      return [
        { family, params: { mu: 1, sigma: 2 } },
        { family, params: { mu: 0, sigma: 1 } },
      ]
    case 'bernoulli':
      return [
        { family, params: { p: 0.3 } },
        { family, params: { p: 0.5 } },
      ]
  }
}

export function defaultConfig(family: TwoSampleFamily = 'normal'): Config {
  const procedure = twoSampleProceduresFor(family)[0]
  if (!procedure) throw new Error(`Sin procedimientos para ${family}`)
  return { family, models: defaultModels(family), sizes: [DEFAULT_N, DEFAULT_N], procedureId: procedure.id }
}

const POPULATION_PAD = 0.04
const DISCRETE_PAD = 0.12

/** Eje común de las dos poblaciones; expande el anterior si lo hay. */
export function populationDomainFor(config: Config, previous: Domain | null): Domain {
  const pad = distributions[config.family].measure === 'pmf' ? DISCRETE_PAD : POPULATION_PAD
  const [m1, m2] = config.models
  const needed = padDomain(unionDomain(populationSpan(m1), populationSpan(m2)), pad)
  if (!previous) return needed
  return containsDomain(previous, needed) ? previous : unionDomain(previous, needed)
}

/** Semiancho del eje de la diferencia en desvíos de X₁ − X₂. */
const DIFFERENCE_HALF_WIDTH = 4
const DIFFERENCE_PAD = 0.04

/**
 * Eje de la diferencia. No depende de n, para que se vea cómo se angostan los
 * intervalos al crecer las muestras:
 * - normales: Δ ± 4·√(σ₁² + σ₂²), el rango de X₁ − X₂;
 * - Bernoulli: [−1, 1], todo el rango de p₁ − p₂.
 */
export function differenceDomainFor(config: Config): Domain {
  if (config.family === 'bernoulli') return padDomain([-1, 1], DIFFERENCE_PAD)
  const [m1, m2] = config.models
  const s1 = (m1.params as { sigma: number }).sigma
  const s2 = (m2.params as { sigma: number }).sigma
  const delta = differenceOf(config)
  const half = DIFFERENCE_HALF_WIDTH * Math.sqrt(s1 * s1 + s2 * s2)
  return [delta - half, delta + half]
}

export function createInitialState(run: RunState<Replica>): TwoSampleState {
  const config = defaultConfig()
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
    populationDomain: populationDomainFor(config, null),
    differenceDomain: differenceDomainFor(config),
    sampleSizeNotice: null,
  }
}

// ---------- Selectores ----------

export { canStartBatch, canStep, isRunning } from '../../components/experiment/runner'

export function stackIntervals(state: TwoSampleState): StackedInterval[] {
  const procedure = procedureOf(state.config)
  return latestStacked(state.summaries, state.prepared.compute, procedure.estimate, differenceOf(state.config), STACK_ROWS)
}

/** Muestras visibles: las de la réplica en curso desde que se asientan, o las de la última completada. */
export function displayedSamples(s: TwoSampleState): readonly [readonly number[], readonly number[]] {
  if (s.pending) return s.pending.phase === 'sampling' ? [[], []] : s.pending.observations
  return s.lastCompleted?.observations ?? [[], []]
}

/** Réplica cuyo intervalo se muestra con números: la provisional desde el cálculo, o la última completada. */
export function displayedReplica(s: TwoSampleState): { replica: Replica; provisional: boolean } | null {
  if (s.pending) {
    return s.pending.phase === 'computing' || s.pending.phase === 'accumulating'
      ? { replica: s.pending, provisional: true }
      : null
  }
  return s.lastCompleted ? { replica: s.lastCompleted, provisional: false } : null
}

/** Nivel exacto del procedimiento con la configuración vigente (null si no lo ofrece). */
export function exactLevel(s: TwoSampleState): number | null {
  return s.prepared.exactLevel?.() ?? null
}

export function meanWidth(s: TwoSampleState): number | null {
  return meanWidthOf(s.tally, s.summaries.length)
}

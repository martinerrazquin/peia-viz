/**
 * Estado de VIS-05 y selectores puros. Cada réplica guarda sólo sus
 * estadísticos suficientes; cambiar α, H₁ o Δ₀ recalcula estadísticos y
 * decisiones sobre las mismas muestras.
 */
import type { RunState } from '../../components/experiment/runner'
import { distributions, type PopulationModel } from '../../core/distributions/registry'
import {
  type AnyTwoSampleTest,
  type PreparedTwoSampleTest,
  type TwoSampleTestFamily,
  twoSampleTestFor,
} from '../../core/hypothesis/twoSampleTests'
import type { Alternative } from '../../core/hypothesis/types'
import { CONFIDENCE_LEVELS, DEFAULT_LEVEL_INDEX } from '../../core/intervals/levels'
import { satterthwaiteDegrees } from '../../core/intervals/twoSampleProcedures'
import { containsDomain, type Domain, padDomain, populationSpan, unionDomain } from '../../core/plotting/domains'
import { standardNormalUpperQuantile } from '../../core/statistics/normalDistribution'
import { studentTUpperQuantile } from '../../core/statistics/studentT'
import { DEFAULT_N, NULL_DIFFERENCE } from './config'

export type PopulationIndex = 0 | 1

/** Familia, poblaciones y tamaños: cambiarlos reinicia. */
export interface Config {
  family: TwoSampleTestFamily
  models: readonly [PopulationModel, PopulationModel]
  sizes: readonly [number, number]
}

/** α, H₁ y Δ₀: cambiarlos recalcula sobre las mismas muestras. */
export interface Settings {
  alphaIndex: number
  alternative: Alternative
  nullValue: number
}

export interface Replica {
  observations: readonly [readonly number[], readonly number[]]
  stats: unknown
}

export interface TwoSampleTestsState extends RunState<Replica> {
  config: Config
  settings: Settings
  prepared: PreparedTwoSampleTest<unknown>
  summaries: readonly unknown[]
  /** Estadístico y decisión de cada réplica con los ajustes vigentes (alineados con `summaries`). */
  statistics: readonly number[]
  decisions: readonly boolean[]
  rejected: number
  lastCompleted: Replica | null
  showExactProbability: boolean
  /** Eje común de las dos poblaciones: sólo se expande dentro de una familia. */
  populationDomain: Domain
  /** Eje del estadístico: cubre su distribución bajo H₀ y la verdadera; se recompone con cada cambio. */
  statisticDomain: Domain
  sampleSizeNotice: string | null
}

// ---------- Configuración ----------

export function testOf(config: Config): AnyTwoSampleTest {
  return twoSampleTestFor(config.family)
}

export function alphaOf(settings: Settings): number {
  return (CONFIDENCE_LEVELS[settings.alphaIndex] ?? CONFIDENCE_LEVELS[DEFAULT_LEVEL_INDEX])?.alpha as number
}

type AnyParams = Parameters<AnyTwoSampleTest['prepare']>[0]

function paramsOf(model: PopulationModel): AnyParams {
  return model.params as AnyParams
}

export function prepare(config: Config, settings: Settings): PreparedTwoSampleTest<unknown> {
  const [m1, m2] = config.models
  return (testOf(config) as { prepare: (...args: unknown[]) => PreparedTwoSampleTest<unknown> }).prepare(
    paramsOf(m1),
    paramsOf(m2),
    config.sizes[0],
    config.sizes[1],
    alphaOf(settings),
    settings.alternative,
    settings.nullValue,
  )
}

/** Diferencia verdadera (μ₁ − μ₂ o p₁ − p₂). */
export function differenceOf(config: Config): number {
  const [m1, m2] = config.models
  return (testOf(config).trueDifference as (a: AnyParams, b: AnyParams) => number)(paramsOf(m1), paramsOf(m2))
}

/** ¿Δ = Δ₀? (borde de H₀: ahí la probabilidad de rechazar es el tamaño real). */
export function atNullBoundary(config: Config, settings: Settings): boolean {
  return Math.abs(differenceOf(config) - settings.nullValue) <= 1e-9 * Math.max(1, Math.abs(settings.nullValue))
}

/** ¿H₀ es verdadera? En los unilaterales H₀ es compuesta (incluye todo el lado opuesto a H₁). */
export function nullIsTrue(config: Config, settings: Settings): boolean {
  if (atNullBoundary(config, settings)) return true
  const delta = differenceOf(config)
  switch (settings.alternative) {
    case 'two-sided':
      return false
    case 'greater':
      return delta < settings.nullValue
    case 'less':
      return delta > settings.nullValue
  }
}

/** Potencia con H₀ falsa; nivel exacto en el borde; P(rechazar) dentro de una H₀ compuesta. */
export function exactProbabilityLabel(config: Config, settings: Settings): string {
  if (!nullIsTrue(config, settings)) return 'potencia'
  return atNullBoundary(config, settings) ? 'nivel exacto' : 'P(rechazar)'
}

export function defaultModels(family: TwoSampleTestFamily): readonly [PopulationModel, PopulationModel] {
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

export function defaultConfig(family: TwoSampleTestFamily = 'normal'): Config {
  return { family, models: defaultModels(family), sizes: [DEFAULT_N, DEFAULT_N] }
}

export function defaultSettings(): Settings {
  return { alphaIndex: DEFAULT_LEVEL_INDEX, alternative: 'two-sided', nullValue: NULL_DIFFERENCE.default }
}

const POPULATION_PAD = 0.04
const DISCRETE_PAD = 0.12

export function populationDomainFor(config: Config, previous: Domain | null): Domain {
  const pad = distributions[config.family].measure === 'pmf' ? DISCRETE_PAD : POPULATION_PAD
  const [m1, m2] = config.models
  const needed = padDomain(unionDomain(populationSpan(m1), populationSpan(m2)), pad)
  if (!previous) return needed
  return containsDomain(previous, needed) ? previous : unionDomain(previous, needed)
}

const SYMMETRIC_CAP = 15
const NULL_QUANTILE_CAP = 6
const STATISTIC_PAD = 0.04

/**
 * Eje del estadístico: entre los cuantiles 0,0005 y 0,9995 de su distribución
 * bajo H₀ y, si H₀ es falsa, de la verdadera (aproximada: corrida en δ y, en
 * el combinado, reescalada por el cociente de errores estándar). Con tope.
 */
export function statisticDomainFor(config: Config, settings: Settings): Domain {
  const [n1, n2] = config.sizes
  const delta0 = settings.nullValue
  let half: number
  let shift: number
  let ratio = 1
  if (config.family === 'normal') {
    const [s1, s2] = config.models.map((m) => (m.params as { sigma: number }).sigma) as [number, number]
    const nu = satterthwaiteDegrees(s1 * s1, n1, s2 * s2, n2)
    half = Math.min(NULL_QUANTILE_CAP, studentTUpperQuantile(0.0005, nu))
    shift = (differenceOf(config) - delta0) / Math.sqrt((s1 * s1) / n1 + (s2 * s2) / n2)
  } else {
    const [p1, p2] = config.models.map((m) => (m.params as { p: number }).p) as [number, number]
    const pooled = (n1 * p1 + n2 * p2) / (n1 + n2)
    const pooledSe = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2))
    half = standardNormalUpperQuantile(0.0005)
    shift = (p1 - p2) / pooledSe
    ratio = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2) / pooledSe
  }
  const lower = Math.max(-SYMMETRIC_CAP, Math.min(-half, shift - half * ratio))
  const upper = Math.min(SYMMETRIC_CAP, Math.max(half, shift + half * ratio))
  return padDomain([lower, upper], STATISTIC_PAD)
}

/**
 * Ancho mínimo de bin del z combinado: el salto de Z cuando p̂₁ − p̂₂ cambia en
 * 1/máx(n₁, n₂). Z es discreto y, con bins más finos que ese salto, el
 * histograma alterna barras vacías y llenas. Welch: sin mínimo (0).
 */
export function minBinWidthOf(config: Config): number {
  if (config.family !== 'bernoulli') return 0
  const [n1, n2] = config.sizes
  const [p1, p2] = config.models.map((m) => (m.params as { p: number }).p) as [number, number]
  const pooled = (n1 * p1 + n2 * p2) / (n1 + n2)
  return 1 / Math.max(n1, n2) / Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2))
}

export function createInitialState(run: RunState<Replica>): TwoSampleTestsState {
  const config = defaultConfig()
  const settings = defaultSettings()
  return {
    ...run,
    config,
    settings,
    prepared: prepare(config, settings),
    ...emptyResults(),
    showExactProbability: false,
    populationDomain: populationDomainFor(config, null),
    statisticDomain: statisticDomainFor(config, settings),
    sampleSizeNotice: null,
  }
}

export function emptyResults(): Pick<TwoSampleTestsState, 'summaries' | 'statistics' | 'decisions' | 'rejected' | 'lastCompleted'> {
  return { summaries: [], statistics: [], decisions: [], rejected: 0, lastCompleted: null }
}

/** Estadísticos, decisiones y rechazos de nuevas réplicas. */
export function evaluate(
  prepared: PreparedTwoSampleTest<unknown>,
  summaries: readonly unknown[],
): { statistics: number[]; decisions: boolean[]; rejected: number } {
  const statistics: number[] = []
  const decisions: boolean[] = []
  let rejected = 0
  for (const stats of summaries) {
    statistics.push(prepared.statistic(stats))
    const rejects = prepared.rejects(stats)
    decisions.push(rejects)
    if (rejects) rejected += 1
  }
  return { statistics, decisions, rejected }
}

// ---------- Selectores ----------

export { canStartBatch, canStep, isRunning } from '../../components/experiment/runner'

export function displayedSamples(s: TwoSampleTestsState): readonly [readonly number[], readonly number[]] {
  if (s.pending) return s.pending.phase === 'sampling' ? [[], []] : s.pending.observations
  return s.lastCompleted?.observations ?? [[], []]
}

export function displayedReplica(s: TwoSampleTestsState): { replica: Replica; provisional: boolean } | null {
  if (s.pending) {
    return s.pending.phase === 'computing' || s.pending.phase === 'accumulating'
      ? { replica: s.pending, provisional: true }
      : null
  }
  return s.lastCompleted ? { replica: s.lastCompleted, provisional: false } : null
}

export function exactRejectionProbability(s: TwoSampleTestsState): number {
  const [m1, m2] = s.config.models
  return s.prepared.rejectionProbability(m1.params, m2.params)
}

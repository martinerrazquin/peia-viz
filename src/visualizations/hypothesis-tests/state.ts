/**
 * Estado de VIS-04 y selectores puros. Cada réplica guarda sólo sus
 * estadísticos suficientes; cambiar α, H₁ o el valor de H₀ recalcula todos
 * los estadísticos y decisiones sobre las mismas muestras.
 */
import type { RunState } from '../../components/experiment/runner'
import { defaultParams } from '../../core/distributions/types'
import { distributions, type PopulationModel } from '../../core/distributions/registry'
import { targets, trueValue } from '../../core/estimators/catalog'
import { type AnyTestProcedure, findTest, type TestFamily } from '../../core/hypothesis/catalog'
import { scoreLatticeBins } from '../../core/hypothesis/statisticBins'
import type { BinSpec } from '../../core/plotting/binning'
import type { Alternative, PreparedTest } from '../../core/hypothesis/types'
import { CONFIDENCE_LEVELS, DEFAULT_LEVEL_INDEX } from '../../core/intervals/levels'
import { containsDomain, type Domain, padDomain, populationSpan, unionDomain } from '../../core/plotting/domains'
import { chiSquareQuantile } from '../../core/statistics/chiSquare'
import { standardNormalUpperQuantile } from '../../core/statistics/normalDistribution'
import { studentTUpperQuantile } from '../../core/statistics/studentT'
import { DEFAULT_N, DEFAULT_TEST, NULL_VALUE_SPECS, type NullValueSpec } from './config'

/** Población, n y test: cambiarlos reinicia. */
export interface Config {
  model: PopulationModel
  testId: string
  n: number
}

/** α, H₁ y θ₀: cambiarlos recalcula sobre las mismas muestras. */
export interface Settings {
  /** Índice en CONFIDENCE_LEVELS (α = 10, 5, 2,5 o 1 %). */
  alphaIndex: number
  alternative: Alternative
  nullValue: number
}

export interface Replica {
  observations: readonly number[]
  stats: unknown
}

export interface TestsState extends RunState<Replica> {
  config: Config
  settings: Settings
  prepared: PreparedTest<unknown>
  summaries: readonly unknown[]
  /** Estadístico de cada réplica con los ajustes vigentes (alineado con `summaries`). */
  statistics: readonly number[]
  rejected: number
  lastCompleted: Replica | null
  /** Marca de probabilidad exacta de rechazar en la barra (toggle). */
  showExactProbability: boolean
  /** Eje de población y muestra: sólo se expande dentro de una familia. */
  populationDomain: Domain
  /** Eje del estadístico: cubre su distribución bajo H₀ y la verdadera; se recompone con cada cambio. */
  statisticDomain: Domain
  sampleSizeNotice: string | null
}

// ---------- Configuración ----------

export function testOf(config: Config): AnyTestProcedure {
  return findTest(config.model.family as TestFamily, config.testId) as AnyTestProcedure
}

export function alphaOf(settings: Settings): number {
  return (CONFIDENCE_LEVELS[settings.alphaIndex] ?? CONFIDENCE_LEVELS[DEFAULT_LEVEL_INDEX])?.alpha as number
}

export function nullValueSpecOf(config: Config): NullValueSpec {
  const spec = NULL_VALUE_SPECS[testOf(config).target]
  if (!spec) throw new Error(`Sin valor de H₀ para ${testOf(config).target}`)
  return spec
}

export function prepare(config: Config, settings: Settings): PreparedTest<unknown> {
  const params = config.model.params as Parameters<AnyTestProcedure['prepare']>[0]
  return testOf(config).prepare(params, config.n, alphaOf(settings), settings.alternative, settings.nullValue)
}

/** Valor verdadero del parámetro del test (μ, σ² o p). */
export function parameterOf(config: Config): number {
  return trueValue(config.model, testOf(config).target)
}

/**
 * ¿H₀ es verdadera? En los unilaterales H₀ es compuesta (H₀: θ ≤ θ₀ frente a
 * H₁: θ > θ₀, y al revés), así que también lo es con θ del lado opuesto a H₁.
 */
export function nullIsTrue(config: Config, settings: Settings): boolean {
  const theta = parameterOf(config)
  const theta0 = settings.nullValue
  const eps = 1e-9 * Math.max(1, Math.abs(theta0))
  switch (settings.alternative) {
    case 'two-sided':
      return Math.abs(theta - theta0) <= eps
    case 'greater':
      return theta <= theta0 + eps
    case 'less':
      return theta >= theta0 - eps
  }
}

export function defaultModel(family: TestFamily = 'normal'): PopulationModel {
  switch (family) {
    case 'normal':
      return { family, params: { mu: 1, sigma: 2 } }
    case 'bernoulli':
      return { family, params: defaultParams(distributions.bernoulli) }
  }
}

const POPULATION_PAD = 0.04
const DISCRETE_PAD = 0.12

export function populationDomainFor(model: PopulationModel, previous: Domain | null): Domain {
  const pad = distributions[model.family].measure === 'pmf' ? DISCRETE_PAD : POPULATION_PAD
  const needed = padDomain(populationSpan(model), pad)
  if (!previous) return needed
  return containsDomain(previous, needed) ? previous : unionDomain(previous, needed)
}

/** Tope del eje del estadístico (en unidades del estadístico simétrico) y del cuantil nulo con colas pesadas. */
const SYMMETRIC_CAP = 15
const NULL_QUANTILE_CAP = 6
const STATISTIC_PAD = 0.04

/**
 * Eje del estadístico: entre los cuantiles 0,0005 y 0,9995 de su distribución
 * bajo H₀ y, si H₀ es falsa, también los de la distribución verdadera
 * (aproximada corriendo la nula en δ, o reescalando la χ²). Con tope: lo que
 * queda afuera se cuenta en el borde.
 */
export function statisticDomainFor(config: Config, settings: Settings): Domain {
  const test = testOf(config)
  const n = config.n
  const theta = parameterOf(config)
  const theta0 = settings.nullValue
  if (test.target === 'sigma2') {
    const df = n - 1
    const q = chiSquareQuantile(0.9995, df)
    const upper = Math.min(4 * q, Math.max(q, (q * theta) / theta0))
    return [0, upper * (1 + STATISTIC_PAD)]
  }
  const half =
    test.id === 't-test'
      ? Math.min(NULL_QUANTILE_CAP, studentTUpperQuantile(0.0005, n - 1))
      : standardNormalUpperQuantile(0.0005)
// Distribución verdadera del estadístico: aproximadamente normal con centro δ y escala «ratio».
  let delta: number
  let ratio = 1
  if (test.target === 'p') {
    const se0 = Math.sqrt((theta0 * (1 - theta0)) / n)
    delta = (theta - theta0) / se0
    ratio = Math.sqrt(theta * (1 - theta)) / Math.sqrt(theta0 * (1 - theta0))
  } else {
    delta = (theta - theta0) / ((config.model.params as { sigma: number }).sigma / Math.sqrt(n))
  }
  const lower = Math.max(-SYMMETRIC_CAP, Math.min(-half, delta - half * ratio))
  const upper = Math.min(SYMMETRIC_CAP, Math.max(half, delta + half * ratio))
  return padDomain([lower, upper], STATISTIC_PAD)
}

export function defaultSettings(config: Config): Settings {
  return { alphaIndex: DEFAULT_LEVEL_INDEX, alternative: 'two-sided', nullValue: nullValueSpecOf(config).default }
}

export function createInitialState(run: RunState<Replica>): TestsState {
  const config: Config = { model: defaultModel(), testId: DEFAULT_TEST, n: DEFAULT_N }
  const settings = defaultSettings(config)
  return {
    ...run,
    config,
    settings,
    prepared: prepare(config, settings),
    summaries: [],
    statistics: [],
    rejected: 0,
    lastCompleted: null,
    showExactProbability: false,
    populationDomain: populationDomainFor(config.model, null),
    statisticDomain: statisticDomainFor(config, settings),
    sampleSizeNotice: null,
  }
}

/** Estadísticos y cantidad de rechazos de nuevas réplicas. */
export function evaluate(prepared: PreparedTest<unknown>, summaries: readonly unknown[]): { statistics: number[]; rejected: number } {
  const statistics: number[] = []
  let rejected = 0
  for (const stats of summaries) {
    statistics.push(prepared.statistic(stats))
    if (prepared.rejects(stats)) rejected += 1
  }
  return { statistics, rejected }
}

// ---------- Selectores ----------

export { canStartBatch, canStep, isRunning } from '../../components/experiment/runner'

export function displayedSample(s: TestsState): readonly number[] {
  if (s.pending) return s.pending.phase === 'sampling' ? [] : s.pending.observations
  return s.lastCompleted?.observations ?? []
}

export function displayedReplica(s: TestsState): { replica: Replica; provisional: boolean } | null {
  if (s.pending) {
    return s.pending.phase === 'computing' || s.pending.phase === 'accumulating'
      ? { replica: s.pending, provisional: true }
      : null
  }
  return s.lastCompleted ? { replica: s.lastCompleted, provisional: false } : null
}

/** Probabilidad exacta de rechazar con los parámetros verdaderos. */
export function exactRejectionProbability(s: TestsState): number {
  return s.prepared.rejectionProbability(s.config.model.params)
}

/** ¿θ = θ₀? (el borde de H₀, donde la probabilidad de rechazar es el tamaño del test). */
export function atNullBoundary(config: Config, settings: Settings): boolean {
  return Math.abs(parameterOf(config) - settings.nullValue) <= 1e-9 * Math.max(1, Math.abs(settings.nullValue))
}

/** ¿Tiene sentido el toggle? Sí salvo con θ = θ₀ en un test exacto, donde la probabilidad vale α. */
export function offersExactProbability(s: TestsState): boolean {
  return !(atNullBoundary(s.config, s.settings) && testOf(s.config).levelKind === 'exact')
}

/**
 * Rótulo de la probabilidad exacta: potencia con H₀ falsa; tamaño real
 * («nivel exacto») en θ = θ₀ de un test asintótico; si no, P(rechazar),
 * que dentro de H₀ compuesta queda por debajo del tamaño.
 */
export function exactProbabilityLabel(config: Config, settings: Settings): string {
  if (!nullIsTrue(config, settings)) return 'potencia'
  return atNullBoundary(config, settings) ? 'nivel exacto' : 'P(rechazar)'
}

/** Bins impuestos: uno por valor posible del estadístico score; los demás tests los eligen y alinean. */
export function statisticBinsOf(config: Config, settings: Settings): BinSpec | undefined {
  return testOf(config).id === 'score-test' ? scoreLatticeBins(config.n, settings.nullValue) : undefined
}

export function sameUnitsAsX(config: Config): boolean {
  return targets[testOf(config).target].sameUnitsAsX
}

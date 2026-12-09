/**
 * Estado del modo actualización de VIS-06: población, prior, la muestra que
 * crece de a una observación y qué se muestra. Reductor puro: las
 * observaciones se generan afuera (con la fuente aleatoria) y llegan como datos.
 *
 * Una tanda nueva queda «pendiente» mientras cae de la población a la muestra;
 * al confirmarla se suma a la muestra y el posterior se actualiza.
 */
import {
  addObservation,
  type BayesFamily,
  type ConjugateModel,
  EMPTY_SUMMARY,
  type SampleSummary,
} from '../../core/bayes/conjugate'
import { scaleLinear } from 'd3-scale'
import { betaDistribution, gammaDistribution, normalDistribution, quantileOf } from '../../core/bayes/distribution'
import { distributions, type PopulationModel } from '../../core/distributions/registry'
import { CONFIDENCE_LEVELS, DEFAULT_LEVEL_INDEX } from '../../core/intervals/levels'
import { padDomain, populationSpan, type Domain } from '../../core/plotting/domains'
import {
  DEFAULT_DISPLAY,
  defaultPopulation,
  type DisplayToggle,
  MAX_OBSERVATIONS,
  PRIOR_SPECS,
} from './config'

import type { Speed } from '../../components/experiment/runner'

export type Hyperparameters = Readonly<Record<string, number>>

export interface PendingDraw {
  readonly id: number
  readonly values: readonly number[]
}

export interface UpdateState {
  readonly family: BayesFamily
  readonly population: PopulationModel
  readonly hyper: Hyperparameters
  readonly observations: readonly number[]
  /** (n, Σx) de las observaciones confirmadas. */
  readonly data: SampleSummary
  readonly pending: PendingDraw | null
  readonly levelIndex: number
  readonly display: Readonly<Record<DisplayToggle, boolean>>
  readonly nextId: number
  /** Reproducción continua: agrega observaciones de a una hasta pausar o llenar la muestra. */
  readonly playing: boolean
  readonly speed: Speed
}

export type UpdateAction =
  | { type: 'family'; family: BayesFamily }
  | { type: 'param'; id: string; value: number }
  | { type: 'hyper'; id: string; value: number }
  | { type: 'preset'; values: Hyperparameters }
  | { type: 'draw'; values: readonly number[] }
  | { type: 'commit'; id: number }
  | { type: 'clear' }
  | { type: 'level'; index: number }
  | { type: 'display'; key: DisplayToggle; value: boolean }
  | { type: 'play'; playing: boolean }
  | { type: 'speed'; speed: Speed }

function defaultHyper(family: BayesFamily): Hyperparameters {
  const spec = PRIOR_SPECS[family]
  return spec.presets.find((p) => p.id === spec.defaultPreset)?.values ?? {}
}

export function initialUpdateState(family: BayesFamily = 'bernoulli'): UpdateState {
  return {
    family,
    population: defaultPopulation(family),
    hyper: defaultHyper(family),
    observations: [],
    data: EMPTY_SUMMARY,
    pending: null,
    levelIndex: DEFAULT_LEVEL_INDEX,
    display: DEFAULT_DISPLAY,
    nextId: 1,
    playing: false,
    speed: 1,
  }
}

// Vaciar la muestra también detiene la reproducción.
const emptySample = { observations: [], data: EMPTY_SUMMARY, pending: null, playing: false } as const

/** Confirma la tanda pendiente (si la hay): sus observaciones pasan a la muestra. */
function commitPending(state: UpdateState): UpdateState {
  if (!state.pending) return state
  let data = state.data
  for (const x of state.pending.values) data = addObservation(data, x)
  const observations = [...state.observations, ...state.pending.values]
  // Con la muestra llena, la reproducción se detiene sola.
  const playing = state.playing && observations.length < MAX_OBSERVATIONS
  return { ...state, observations, data, pending: null, playing }
}

/** Lugar que queda en la muestra, contando la tanda pendiente. */
export function remainingObservations(state: UpdateState): number {
  return MAX_OBSERVATIONS - state.observations.length - (state.pending?.values.length ?? 0)
}

export function updateReducer(state: UpdateState, action: UpdateAction): UpdateState {
  switch (action.type) {
    case 'family':
      if (action.family === state.family) return state
      return {
        ...initialUpdateState(action.family),
        display: state.display,
        levelIndex: state.levelIndex,
        nextId: state.nextId,
        speed: state.speed,
      }
    case 'param': {
      // Otra población: la muestra anterior ya no corresponde.
      const params = { ...state.population.params, [action.id]: action.value }
      return { ...state, ...emptySample, population: { family: state.population.family, params } as PopulationModel }
    }
    case 'hyper':
      // La prior cambia, los datos son los mismos: el posterior se recalcula al instante.
      return { ...state, hyper: { ...state.hyper, [action.id]: action.value } }
    case 'preset':
      return { ...state, hyper: action.values }
    case 'draw': {
      const base = commitPending(state)
      const room = MAX_OBSERVATIONS - base.observations.length
      const values = action.values.slice(0, Math.max(0, room))
      if (values.length === 0) return base
      return { ...base, pending: { id: base.nextId, values }, nextId: base.nextId + 1 }
    }
    case 'commit':
      return state.pending?.id === action.id ? commitPending(state) : state
    case 'clear':
      return { ...state, ...emptySample }
    case 'level':
      return CONFIDENCE_LEVELS[action.index] ? { ...state, levelIndex: action.index } : state
    case 'display':
      return { ...state, display: { ...state.display, [action.key]: action.value } }
    case 'play':
      if (action.playing === state.playing) return state
      return { ...state, playing: action.playing && remainingObservations(state) > 0 }
    case 'speed':
      return { ...state, speed: action.speed }
  }
}

// ---------- Derivados ----------

export function conjugateModelOf(state: Pick<UpdateState, 'family' | 'hyper' | 'population'>): ConjugateModel {
  const get = (id: string) => state.hyper[id] as number
  switch (state.family) {
    case 'bernoulli':
      return { family: 'bernoulli', prior: betaDistribution(get('a'), get('b')) }
    case 'normal': {
      const sigma = state.population.family === 'normal' ? state.population.params.sigma : Number.NaN
      return { family: 'normal', prior: normalDistribution(get('m0'), get('s0')), sigma }
    }
    case 'exponential':
      return { family: 'exponential', prior: gammaDistribution(get('alpha'), get('beta')) }
  }
}

/** Valor verdadero del parámetro (p, μ o λ). */
export function trueParameter(population: PopulationModel): number {
  switch (population.family) {
    case 'bernoulli':
      return population.params.p
    case 'normal':
      return population.params.mu
    case 'exponential':
      return population.params.lambda
    default:
      return Number.NaN
  }
}

export function levelOf(index: number) {
  return CONFIDENCE_LEVELS[index] ?? (CONFIDENCE_LEVELS[DEFAULT_LEVEL_INDEX] as (typeof CONFIDENCE_LEVELS)[number])
}

/** Preset vigente, si los hiperparámetros coinciden con alguno. */
export function activePreset(family: BayesFamily, hyper: Hyperparameters): string | null {
  const preset = PRIOR_SPECS[family].presets.find((p) =>
    Object.entries(p.values).every(([id, v]) => hyper[id] === v),
  )
  return preset?.id ?? null
}

const DISCRETE_PAD = 0.12
const POPULATION_PAD = 0.04

/** Eje de la población y la muestra (fijo por modelo y parámetros). */
export function populationDomainOf(population: PopulationModel): Domain {
  const pad = distributions[population.family].measure === 'pmf' ? DISCRETE_PAD : POPULATION_PAD
  return padDomain(populationSpan(population), pad)
}

/**
 * Eje del parámetro, fijo por configuración (no depende de n, para que se vea
 * cómo se angosta el posterior):
 * - p: [0, 1];
 * - μ: μ ± 3σ (ahí cae la verosimilitud de cualquier muestra razonable) unido
 *   al 99 % central de la prior, recortado a m₀ ± 3σ si la prior es muy vaga;
 * - λ: desde 0 hasta el mayor entre 4λ y el cuantil 0,95 de la prior.
 */
export function parameterDomainOf(state: Pick<UpdateState, 'family' | 'hyper' | 'population'>): Domain {
  const model = conjugateModelOf(state)
  switch (model.family) {
    case 'bernoulli':
      return [0, 1]
    case 'normal': {
      const mu = trueParameter(state.population)
      const { sigma } = model
      // El 99 % central de la prior, pero a lo sumo ±3σ alrededor de su media: una prior vaga es casi
      // plana y no hace falta verla entera.
      const half = Math.min((quantileOf(model.prior, 0.995) - quantileOf(model.prior, 0.005)) / 2, 3 * sigma)
      const m0 = model.prior.mean
      return niceDomain([Math.min(mu - 3 * sigma, m0 - half), Math.max(mu + 3 * sigma, m0 + half)])
    }
    case 'exponential': {
      const lambda = trueParameter(state.population)
      return niceDomain([0, Math.max(4 * lambda, quantileOf(model.prior, 0.95))])
    }
  }
}

function niceDomain(domain: Domain): Domain {
  const [a, b] = scaleLinear().domain(domain).nice(8).domain() as [number, number]
  return [a, b]
}

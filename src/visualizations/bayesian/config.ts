/** Constantes de VIS-06 (estadística bayesiana). */
import type { BayesFamily } from '../../core/bayes/conjugate'
import type { PopulationModel } from '../../core/distributions/registry'
import { CONFIDENCE_LEVELS } from '../../core/intervals/levels'

/** Niveles de credibilidad ofrecidos (los mismos pasos que los niveles de confianza). */
export const LEVELS = CONFIDENCE_LEVELS.map((l) => l.level)

/** Tope de observaciones en el modo actualización. */
export const MAX_OBSERVATIONS = 1000
/** Tamaño del lote del botón «+10». */
export const BATCH_OBSERVATIONS = 10

/** Familias ofrecidas. */
export const OFFERED_FAMILIES: readonly BayesFamily[] = ['bernoulli', 'normal', 'exponential']

/** Población por defecto de cada modelo. */
export function defaultPopulation(family: BayesFamily): PopulationModel {
  switch (family) {
    case 'bernoulli':
      return { family, params: { p: 0.3 } }
    case 'normal':
      return { family, params: { mu: 1, sigma: 2 } }
    case 'exponential':
      return { family, params: { lambda: 1 } }
  }
}

/** p se limita a [0,01; 0,99], igual que en los IC y los tests. */
export const PARAMETER_LIMITS: Readonly<Record<string, { min: number; max: number }>> = {
  p: { min: 0.01, max: 0.99 },
}

/** Hiperparámetro de la prior: slider y nombre. */
export interface HyperparameterSpec {
  readonly id: string
  readonly symbolTex: string
  readonly label: string
  readonly min: number
  readonly max: number
  readonly step: number
}

export interface PriorPreset {
  readonly id: string
  readonly label: string
  readonly values: Readonly<Record<string, number>>
}

export interface PriorSpec {
  readonly hyperparameters: readonly HyperparameterSpec[]
  readonly presets: readonly PriorPreset[]
  /** Preset por defecto. */
  readonly defaultPreset: string
}

export const PRIOR_SPECS: Readonly<Record<BayesFamily, PriorSpec>> = {
  bernoulli: {
    hyperparameters: [
      { id: 'a', symbolTex: 'a', label: 'Parámetro a de la prior Beta', min: 0.5, max: 50, step: 0.5 },
      { id: 'b', symbolTex: 'b', label: 'Parámetro b de la prior Beta', min: 0.5, max: 50, step: 0.5 },
    ],
    presets: [
      { id: 'uniform', label: 'Uniforme', values: { a: 1, b: 1 } },
      { id: 'jeffreys', label: 'Jeffreys', values: { a: 0.5, b: 0.5 } },
      { id: 'weak', label: 'Débil, centrada en ½', values: { a: 2, b: 2 } },
      { id: 'strong', label: 'Fuerte, centrada en ½', values: { a: 20, b: 20 } },
    ],
    defaultPreset: 'weak',
  },
  normal: {
    hyperparameters: [
      { id: 'm0', symbolTex: 'm_0', label: 'Media de la prior m₀', min: -10, max: 10, step: 0.1 },
      { id: 's0', symbolTex: 's_0', label: 'Desvío de la prior s₀', min: 0.1, max: 10, step: 0.1 },
    ],
    presets: [
      { id: 'vague', label: 'Vaga', values: { m0: 0, s0: 10 } },
      { id: 'weak', label: 'Débil, centrada en 0', values: { m0: 0, s0: 2 } },
      { id: 'moderate', label: 'Moderada, centrada en 0', values: { m0: 0, s0: 1 } },
      { id: 'strong', label: 'Fuerte, centrada en 0', values: { m0: 0, s0: 0.5 } },
    ],
    defaultPreset: 'moderate',
  },
  exponential: {
    hyperparameters: [
      { id: 'alpha', symbolTex: '\\alpha', label: 'Forma α de la prior Gamma', min: 0.5, max: 50, step: 0.5 },
      { id: 'beta', symbolTex: '\\beta', label: 'Tasa β de la prior Gamma', min: 0.5, max: 50, step: 0.5 },
    ],
    presets: [
      { id: 'vague', label: 'Vaga, media 1', values: { alpha: 0.5, beta: 0.5 } },
      { id: 'weak', label: 'Débil, media 1', values: { alpha: 2, beta: 2 } },
      { id: 'strong', label: 'Fuerte, media 1', values: { alpha: 20, beta: 20 } },
    ],
    defaultPreset: 'weak',
  },
}

/** Resúmenes y curvas que se pueden mostrar u ocultar. */
export type DisplayToggle = 'prior' | 'likelihood' | 'mean' | 'interval' | 'map' | 'mle' | 'truth'

export const DEFAULT_DISPLAY: Readonly<Record<DisplayToggle, boolean>> = {
  prior: true,
  likelihood: true,
  mean: true,
  interval: true,
  map: false,
  mle: true,
  truth: true,
}

/** Duraciones de la animación (ms): caída de las observaciones y transformación del posterior. */
export const FALL_MS = 550
export const FALL_STAGGER_MS = 45
/** Reproducción continua a 1×: pausa entre la llegada de una observación y la caída de la siguiente. */
export const PLAY_PAUSE_MS = 150
/** Ritmo a 1× sin animación (movimiento reducido): lo mismo que dura un ciclo animado. */
export const PLAY_STEP_MS = FALL_MS + PLAY_PAUSE_MS
export const MORPH_MS = 450

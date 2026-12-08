import type { RandomSource } from '../random/random'

/** Parámetros de una familia: nombres → valores numéricos. */
export type ParamRecord = { [key: string]: number }

/** Metadatos de un parámetro poblacional. */
export interface ParameterSpec<K extends string = string> {
  id: K
  /** Etiqueta en español para controles accesibles. */
  label: string
  /** Símbolo LaTeX (p. ej. `\mu`). */
  symbolTex: string
  default: number
  /** Límites de exploración del slider (no el dominio matemático). */
  min: number
  max: number
  step: number
  /** Dominio matemático: ¿es válido este valor? */
  isValid: (value: number) => boolean
}

/** Soporte matemático de una distribución. */
export type Support =
  | { type: 'interval'; lower: number; upper: number } // puede incluir ±Infinity
  | { type: 'points'; points: readonly number[] }

export type Measure = 'pdf' | 'pmf'

export interface DistributionDefinition<P extends ParamRecord> {
  id: string
  /** Nombre en español. */
  name: string
  /** Continua (PDF) o discreta (PMF). */
  measure: Measure
  parameters: readonly ParameterSpec<Extract<keyof P, string>>[]
  support: (params: P) => Support
  /** PDF (continuas) o PMF (discretas) en x. */
  density: (params: P, x: number) => number
  /** Genera una observación. */
  sampleOne: (params: P, rng: RandomSource) => number
  /** `X \sim ...` con los símbolos de los parámetros. */
  texSymbolic: string
  /** `X \sim ...` con los valores actuales. */
  texWithValues: (params: P) => string
  /**
   * Sugerencia de intervalo visible para la población (no conoce el SVG).
   * Para soportes infinitos es una ventana finita; no trunca la distribución.
   */
  suggestedRange: (params: P) => [number, number]
}

export function defaultParams<P extends ParamRecord>(def: DistributionDefinition<P>): P {
  const out: ParamRecord = {}
  for (const spec of def.parameters) out[spec.id] = spec.default
  return out as P
}

export function areParamsValid<P extends ParamRecord>(
  def: DistributionDefinition<P>,
  params: P,
): boolean {
  return def.parameters.every((spec) => {
    const v = params[spec.id]
    return typeof v === 'number' && Number.isFinite(v) && spec.isValid(v)
  })
}

import { type PopulationModel, withModel } from '../distributions/registry'
import type { RandomSource } from '../random/random'

/** Una observación del modelo. */
export function sampleOne(model: PopulationModel, rng: RandomSource): number {
  return withModel(model, (def, params) => def.sampleOne(params, rng))
}

/** n observaciones iid del modelo, generadas por el motor estadístico. */
export function sampleIID(model: PopulationModel, n: number, rng: RandomSource): number[] {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`El tamaño muestral debe ser un entero ≥ 1: ${n}`)
  return withModel(model, (def, params) => {
    const out = new Array<number>(n)
    for (let i = 0; i < n; i++) out[i] = def.sampleOne(params, rng)
    return out
  })
}
